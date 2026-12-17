"""Diagnostic script to inspect ChromaDB index contents and PDF extraction.

Prints:
- Number of indexed chunks per source file
- Total ChromaDB collection count
- Every chunk containing "Enrollment" or "0103AL" (case-insensitive)

Usage:
    python scripts/debug_index.py
"""

from __future__ import annotations

import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.config import settings  # noqa: E402
from src.retriever import get_store  # noqa: E402


def main() -> int:
    store = get_store(settings.retrieval.collection_name)
    col = store._collection
    data = col.get(include=["documents", "metadatas"])
    docs: list[str] = data.get("documents") or []
    metas: list[dict] = data.get("metadatas") or []

    print(f"Collection '{settings.retrieval.collection_name}' total chunks: {len(docs)}")

    counts = Counter((m or {}).get("source", "unknown") for m in metas)
    print("\nChunks per source file:")
    for src, cnt in sorted(counts.items()):
        print(f"  - {src}: {cnt}")

    print("\nChunks containing 'Enrollment' or '0103AL':")
    matches = 0
    for i, (doc, meta) in enumerate(zip(docs, metas, strict=True)):
        low = doc.lower()
        if "enrollment" in low or "0103al" in low:
            matches += 1
            src = (meta or {}).get("source", "unknown")
            page = (meta or {}).get("page", "?")
            print(f"\n  [{matches}] idx={i} source={src} page={page} len={len(doc)}")
            print("  " + doc.replace("\n", "\n  "))

    if matches == 0:
        print("  (none found)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
