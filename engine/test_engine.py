import json
import unittest
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient
from main import app, retrieve
import httpx

class Contracts(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        files = {
            "src/pay.tsx": "export function Pay() { return fetch('/api/orders/2') }",
            "server.js": "const router = require('./orders'); app.use('/api', router)",
            "orders.ts": """import { save } from './model'
router.get('/orders/:id', save)""",
            "model.ts": "export const save = (req: Request) => req.body",
            "core/__init__.py": "",
            "core/web.py": "from .util import total\n@app.get('/items')\ndef items(): return total()",
            "core/util.py": "def total(): return 1",
        }
        response = self.client.post("/analyze", json={"files":[dict(path=p, content=c) for p,c in files.items()]})
        self.assertEqual(response.status_code, 200)
        self.repo = response.json()

    def test_graph(self):
        es = {(e["source"], e["target"]) for e in self.repo["edges"]}
        self.assertIn(("src/pay.tsx", "orders.ts"), es)
        self.assertIn(("orders.ts", "model.ts"), es)
        self.assertIn(("core/web.py", "core/util.py"), es)
        self.assertIn({"method":"GET","path":"/api/orders/:id","file":"orders.ts","line":2}, self.repo["routes"])
        self.assertEqual(self.repo["files"][5]["symbols"][0]["line"], 3)

    @patch.dict("os.environ", {"GEMINI_API_KEY":""})
    def test_selected_file_review_context(self):
        file = next(f for f in self.repo["files"] if f["path"] == "core/util.py")
        file["content"] = "def total():\n" + "    # detail\n" * 50 + "    return 1"
        _, _, snippets = retrieve(self.repo, "Review this code", file["path"])
        self.assertIn("52     return 1", snippets[0])
        file["content"] += "\n" + "a" * 50000
        _, _, snippets = retrieve(self.repo, "Review this code", file["path"])
        self.assertIn("[Partial file]", snippets[0])
        self.assertLess(len(snippets[0]), 32100)

    @patch.dict("os.environ", {"GEMINI_API_KEY":""})
    def test_file_focus(self):
        for question in ("Explain Pay", "What depends on this file?"):
            _, refs, _ = retrieve(self.repo, question, "core/util.py")
            self.assertEqual(refs[0]["path"], "core/util.py")
        self.assertIn("core/web.py", [r["path"] for r in refs])

    @patch.dict("os.environ", {"GEMINI_API_KEY":""})
    @patch("main.httpx.stream")
    def test_gemini_only(self, post):
        body = dict(repo=self.repo, question="What does changing model.ts impact?")
        self.assertEqual(self.client.post("/ask", json=body).status_code, 409)
        post.assert_not_called()
        headers = {"x-session-key": "test"}
        stream = post.return_value.__enter__.return_value
        stream.status_code = 200
        stream.iter_lines.return_value = [
            ": keep-alive", "",
            'data: {"candidates":[{"content":{"parts":[{"thought":true,"text":"hidden"},{"text":"Ex"}]}}]}',
            'data: {"candidates":[{"content":{"parts":[{"text":"ample"}]}}]}',
            'data: {"candidates":[{"finishReason":"STOP"}]}',
        ]
        data = self.client.post("/ask", json=body, headers=headers).json()
        self.assertIn(":streamGenerateContent", post.call_args.args[1])
        self.assertEqual(post.call_args.kwargs["params"], {"alt": "sse"})
        self.assertGreater(post.call_args.kwargs["timeout"].read, 75)
        self.assertEqual(data["mode"], "gemini")
        self.assertEqual(data["answer"], "Example")
        self.assertIn("src/pay.tsx", [ref["path"] for ref in data["refs"]])
        stream.status_code = 429
        self.assertEqual(self.client.post("/ask", json=body, headers=headers).status_code, 429)
        stream.status_code = 200
        body.update(question="How is this working? Write 4-5 lines about the code in the file.",
                    filePath="core/util.py")
        for payload, expected in [({"candidates": []}, 502),
                                  ({"promptFeedback": {"blockReason": "SAFETY"}}, 422),
                                  ({"candidates": [{"finishReason": "SAFETY"}]}, 422)]:
            stream.iter_lines.return_value = ["data: " + json.dumps(payload)]
            response = self.client.post("/ask", json=body, headers=headers)
            self.assertEqual(response.status_code, expected)
            self.assertTrue(response.json()["detail"])
        stream.iter_lines.return_value = ['data: {"candidates":[{"content":{"parts":[{"text":"partial"}]}}]}']
        interrupted = self.client.post("/ask", json=body, headers=headers)
        self.assertEqual(interrupted.status_code, 502)
        self.assertNotIn("answer", interrupted.json())
        post.side_effect = httpx.ReadTimeout("offline")
        self.assertEqual(self.client.post("/ask", json=body, headers=headers).status_code, 504)
        post.side_effect = httpx.ConnectError("offline")
        response = self.client.post("/ask", json=body, headers=headers)
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("answer", response.json())

    @patch.dict("os.environ", {"GEMINI_API_KEY": ""})
    @patch("main.time.sleep")
    @patch("main.httpx.stream")
    def test_temporary_failure(self, stream, sleep):
        def response(code, events=(), headers=None):
            ctx = MagicMock()
            result = ctx.__enter__.return_value
            result.status_code = code
            result.headers = headers or {}
            result.iter_lines.return_value = ["data: " + json.dumps(event) for event in events]
            return ctx

        def send():
            return self.client.post("/ask", json=dict(repo=self.repo, question="Explain Pay"),
                                    headers={"x-session-key": "test"})

        def text(value, finish=None):
            return {"candidates": [{"content": {"parts": [{"text": value}]}, "finishReason": finish}]}

        stream.side_effect = [
            response(503, headers={"retry-after": "4"}),
            response(200, [text("partial"), {"error": {"code": 503}}]),
            response(200, [text("complete", "STOP")]),
        ]
        result = send().json()
        self.assertEqual(result["answer"], "complete")
        self.assertEqual(result["mode"], "gemini")
        self.assertEqual(sleep.call_count, 2)
        self.assertEqual(sleep.call_args_list[0].args[0], 4)

        stream.side_effect = [response(502), response(500), response(504)]
        self.assertEqual(send().status_code, 503)
        self.assertEqual(stream.call_count, 6)
        self.assertEqual(sleep.call_count, 4)

        stream.side_effect = [response(503, headers={"retry-after": "90"}), response(403), response(429)]
        for status in (503, 403, 429):
            self.assertEqual(send().status_code, status)
        self.assertEqual(sleep.call_count, 4)


if __name__ == "__main__":
    unittest.main()
