"""Opt-in Gemini reranking. Only vector values and content digests stay cached."""
import hashlib
import math
import os
from collections import OrderedDict
from threading import Lock

import httpx

_cache = OrderedDict()
_lock = Lock()


def rank(question, ranked, matches, lines):
    """Send question and up to 20 paths + 1500-char snippets in one HTTP request."""
    key = os.getenv("GEMINI_API_KEY")
    if not key or os.getenv("GEMINI_EMBEDDINGS", "").lower() != "true":
        return []
    model = "models/" + (os.getenv("GEMINI_EMBEDDING_MODEL") or "gemini-embedding-2")
    docs = [f"task: code retrieval | query: {question[:1500]}"]
    for p in ranked[:20]:
        start = max(0, matches[p][1] - 4)
        excerpt = "\n".join(line[:1500] for line in lines[p][start:start+50])[:1500]
        docs.append(f"title: {p} | text: {excerpt}")
    ids = [hashlib.sha256((model + "\n" + d).encode()).digest() for d in docs]
    with _lock:
        vectors = {i: _cache[i] for i in ids if i in _cache}
    pending = {i:d for i,d in zip(ids,docs) if i not in vectors}
    try:
        if pending:
            response = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/{model}:batchEmbedContents",
                headers={"x-goog-api-key":key}, timeout=12,
                json={"requests":[{"model":model,"content":{"parts":[{"text":text}]},
                                   "outputDimensionality":768} for text in pending.values()]})
            rows = response.raise_for_status().json()["embeddings"]
            for i, row in zip(pending, rows, strict=True):
                norm = math.hypot(*row["values"])
                if not norm or not math.isfinite(norm):
                    return []
                vectors[i] = tuple(v/norm for v in row["values"])
            with _lock:
                _cache.update(vectors)
                while len(_cache) > 256:
                    _cache.popitem(last=False)
        scores = [sum(a*b for a,b in zip(vectors[ids[0]], vectors[i], strict=True)) for i in ids[1:]]
        return [p for sim,p in sorted(zip(scores, ranked), reverse=True)[:3] if sim > 0.2]
    except (httpx.HTTPError, KeyError, TypeError, IndexError, ValueError, OverflowError):
        return []
