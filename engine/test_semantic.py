import os
import unittest
from unittest.mock import patch

import httpx
import semantic


@patch.dict(os.environ, {"GEMINI_EMBEDDINGS":"true", "GEMINI_API_KEY":"test"})
class SemanticTest(unittest.TestCase):
    def setUp(self):
        semantic._cache.clear()
        paths = list("abcdefghijklmnopqrstuvwxyz")
        self.args = ("save", paths, {p:(0,1) for p in paths}, {p:["line"] for p in paths})

    @patch("semantic.httpx.post")
    def test_limit_and_cache(self, post):
        vectors = [[1,0], [0,1], [1,0]] + [[0,1]]*18
        post.return_value.raise_for_status.return_value.json.return_value = {
            "embeddings":[{"values":v} for v in vectors]}
        for _ in range(2):
            self.assertEqual(semantic.rank(*self.args), ["b"])
        self.assertEqual(post.call_count, 1)
        self.assertEqual(len(post.call_args.kwargs["json"]["requests"]), 21)

    @patch("semantic.httpx.post", side_effect=httpx.ReadTimeout("timed out"))
    def test_fallback(self, post):
        self.assertEqual(semantic.rank(*self.args), [])
