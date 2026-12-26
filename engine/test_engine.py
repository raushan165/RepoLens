import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from main import app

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
    def test_impact(self):
        data = self.client.post("/ask",json=dict(repo=self.repo,question="What does changing model.ts impact?")).json()
        self.assertIn("src/pay.tsx", [ref["path"] for ref in data["refs"]])
        self.assertEqual(data["mode"], "local")

if __name__ == "__main__":
    unittest.main()
