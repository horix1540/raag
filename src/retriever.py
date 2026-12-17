"""Hybrid retrieval (dense bi-encoder + BM25 + RRF + cross-encoder reranking).

Dense embeddings alone (all-MiniLM-L6-v2) can miss exact names, abbreviations
("no."), and alphanumeric IDs ("0103AL21376") when domain keywords dominate.
We retrieve top-10 dense and top-10 BM25 candidates, merge via Reciprocal Rank
Fusion (RRF), rerank with ms-marco-MiniLM, and return the top-k chunks while
preserving cosine similarity in [0, 1] and per-chunk rerank scores.
"""

from __future__ import annotations

import logging
import math
import re
from collections import Counter
from dataclasses import dataclass, field

from src.config import CHROMA_DIR, settings
from src.embeddings import get_embeddings

log = logging.getLogger(__name__)

_NO_DOT_RE = re.compile(r"\bno\.(?=\s|$|[0-9:])", re.IGNORECASE)
_NO_BEFORE_NUM_RE = re.compile(r"\bno\b(?=\s+[0-9:])", re.IGNORECASE)
_QUERY_NORM_RULES: tuple[tuple[re.Pattern[str], str], ...] = (
    (_NO_DOT_RE, "number"),
    (_NO_BEFORE_NUM_RE, "number"),
    (re.compile(r"\benrolments?\b", re.IGNORECASE), lambda m: "enrollments" if m.group(0).lower().endswith("s") else "enrollment"),  # type: ignore[arg-type]
    (re.compile(r"\bdept\.", re.IGNORECASE), "department"),
    (re.compile(r"\buniv\.", re.IGNORECASE), "university"),
    (re.compile(r"\binfo\.", re.IGNORECASE), "information"),
)


@dataclass
class RetrievedChunk:
    text: str
    source: str
    similarity: float  # dense cosine similarity in [0, 1], higher is better
    metadata: dict = field(default_factory=dict)
    rerank_score: float | None = None


@dataclass
class RetrievalResult:
    query: str
    chunks: list[RetrievedChunk]

    @property
    def contexts(self) -> list[str]:
        return [c.text for c in self.chunks]

    @property
    def top_similarity(self) -> float:
        return self.chunks[0].similarity if self.chunks else 0.0

    @property
    def mean_similarity(self) -> float:
        if not self.chunks:
            return 0.0
        return sum(c.similarity for c in self.chunks) / len(self.chunks)

    @property
    def similarity_margin(self) -> float:
        """Gap between the best and second-best hit."""
        if len(self.chunks) < 2:
            return 0.0
        return self.chunks[0].similarity - self.chunks[1].similarity


def _distance_to_similarity(distance: float, space: str) -> float:
    """Map a Chroma distance onto [0, 1] similarity."""
    if space == "cosine":
        sim = 1.0 - distance
    elif space in {"l2", "euclidean"}:
        sim = 1.0 - distance / 2.0
    elif space == "ip":
        sim = 1.0 - distance
    else:  # pragma: no cover - defensive
        log.warning("Unknown distance space %r; treating distance as 1 - similarity", space)
        sim = 1.0 - distance
    return max(0.0, min(1.0, sim))


def normalize_query(text: str) -> str:
    """Normalize common abbreviations and spelling variants for retrieval & Gate A."""
    out = text
    for pattern, repl in _QUERY_NORM_RULES:
        out = pattern.sub(repl, out)
    return " ".join(out.split())


def normalize_for_bm25(text: str) -> list[str]:
    """Normalize text lightly for lexical BM25 matching ('no.' -> 'number', lowercase)."""
    return re.findall(r"[a-z0-9]+", normalize_query(text).lower())


def _bm25_scores(query_tokens: list[str], doc_tokens: list[list[str]]) -> list[float]:
    """Compute Okapi BM25 scores via rank_bm25 (with a pure-Python fallback)."""
    if not query_tokens or not doc_tokens:
        return [0.0] * len(doc_tokens)

    try:
        from rank_bm25 import BM25Okapi

        bm25 = BM25Okapi(doc_tokens)
        return [float(s) for s in bm25.get_scores(query_tokens)]
    except ImportError:  # pragma: no cover - fallback when rank_bm25 is unavailable
        n_docs = len(doc_tokens)
        avgdl = sum(len(d) for d in doc_tokens) / max(n_docs, 1)
        df: Counter[str] = Counter()
        for toks in doc_tokens:
            df.update(set(toks))
        k1, b = 1.5, 0.75
        scores = [0.0] * n_docs
        for idx, toks in enumerate(doc_tokens):
            tf = Counter(toks)
            dl = len(toks)
            s = 0.0
            for qt in query_tokens:
                if qt not in tf:
                    continue
                idf = math.log((n_docs - df[qt] + 0.5) / (df[qt] + 0.5) + 1.0)
                freq = tf[qt]
                denom = freq + k1 * (1.0 - b + b * dl / max(avgdl, 1.0))
                s += idf * (freq * (k1 + 1.0)) / max(denom, 1e-9)
            scores[idx] = s
        return scores


def get_store(collection: str | None = None):
    from langchain_chroma import Chroma

    return Chroma(
        collection_name=collection or settings.retrieval.collection_name,
        embedding_function=get_embeddings(),
        persist_directory=str(CHROMA_DIR),
        collection_metadata={"hnsw:space": settings.retrieval.distance_metric},
    )


def _chunk_key(text: str, meta: dict) -> tuple[str, str, str]:
    return (
        text,
        str(meta.get("source", "unknown")),
        str(meta.get("page", "")),
    )


def retrieve(
    query: str,
    *,
    top_k: int | None = None,
    store=None,
    collection: str | None = None,
    candidate_k: int | None = None,
    rerank: bool = True,
) -> RetrievalResult:
    k = top_k or settings.retrieval.top_k
    cand_k = max(k, candidate_k or settings.retrieval.candidate_k)
    store = store or get_store(collection)
    space = settings.retrieval.distance_metric

    col = getattr(store, "_collection", None)
    total_docs = int(col.count()) if col is not None else cand_k
    if total_docs == 0:
        return RetrievalResult(query=query, chunks=[])

    # Fetch slightly more dense scores so BM25-rescued hits can still retain exact cosine similarity
    search_query = normalize_query(query) or query
    dense_fetch_k = min(total_docs, max(cand_k * 4, 40)) if col is not None else cand_k
    try:
        dense_hits = store.similarity_search_with_score(search_query, k=dense_fetch_k)
    except Exception as exc:  # noqa: BLE001 - empty/missing index must not crash the UI
        log.error("Retrieval failed: %s", exc)
        return RetrievalResult(query=query, chunks=[])

    dense_sim_map: dict[tuple[str, str, str], float] = {}
    dense_ranks: dict[tuple[str, str, str], int] = {}
    doc_payload: dict[tuple[str, str, str], tuple[str, dict]] = {}

    for rank, (doc, score) in enumerate(dense_hits, 1):
        meta = dict(doc.metadata)
        key = _chunk_key(doc.page_content, meta)
        sim = _distance_to_similarity(float(score), space)
        if key not in dense_sim_map:
            dense_sim_map[key] = sim
            doc_payload[key] = (doc.page_content, meta)
        if rank <= cand_k and key not in dense_ranks:
            dense_ranks[key] = rank

    # Lexical BM25 over collection documents
    bm25_ranks: dict[tuple[str, str, str], int] = {}
    bm25_score_map: dict[tuple[str, str, str], float] = {}
    if col is not None:
        try:
            raw = col.get(include=["documents", "metadatas"])
            all_docs: list[str] = raw.get("documents") or []
            all_metas: list[dict] = raw.get("metadatas") or [{} for _ in all_docs]
            q_tokens = normalize_for_bm25(search_query)
            if q_tokens and all_docs:
                d_tokens = [normalize_for_bm25(t) for t in all_docs]
                scores = _bm25_scores(q_tokens, d_tokens)
                ranked_bm25 = sorted(
                    ((i, s) for i, s in enumerate(scores) if s > 0.0),
                    key=lambda item: item[1],
                    reverse=True,
                )[:cand_k]
                for rank, (idx, bscore) in enumerate(ranked_bm25, 1):
                    meta = dict(all_metas[idx] or {})
                    text = all_docs[idx]
                    key = _chunk_key(text, meta)
                    bm25_ranks[key] = rank
                    bm25_score_map[key] = float(bscore)
                    doc_payload.setdefault(key, (text, meta))
        except Exception as exc:  # noqa: BLE001
            log.warning("BM25 leg failed; falling back to dense only: %s", exc)

    # Reciprocal Rank Fusion (k=60)
    all_keys = set(dense_ranks) | set(bm25_ranks)
    rrf_scores: dict[tuple[str, str, str], float] = {}
    for key in all_keys:
        score = 0.0
        if key in dense_ranks:
            score += 1.0 / (60.0 + dense_ranks[key])
        if key in bm25_ranks:
            score += 1.0 / (60.0 + bm25_ranks[key])
        rrf_scores[key] = score

    merged_keys = sorted(
        all_keys,
        key=lambda key: (rrf_scores[key], dense_sim_map.get(key, 0.0)),
        reverse=True,
    )[:cand_k]

    candidates: list[RetrievedChunk] = []
    for key in merged_keys:
        text, meta = doc_payload[key]
        meta = dict(meta)
        meta["rrf_score"] = round(rrf_scores[key], 6)
        if key in dense_ranks:
            meta["dense_rank"] = dense_ranks[key]
        if key in bm25_ranks:
            meta["bm25_rank"] = bm25_ranks[key]
            meta["bm25_score"] = round(bm25_score_map[key], 4)
        candidates.append(
            RetrievedChunk(
                text=text,
                source=str(meta.get("source", "unknown")),
                similarity=dense_sim_map.get(key, 0.0),
                metadata=meta,
            )
        )

    # Cross-encoder rerank over top candidates, then keep top k
    if rerank and candidates:
        try:
            from src.scorers import get_rerank_scorer

            rel_scores = get_rerank_scorer().relevance(search_query, [c.text for c in candidates])
            for c, rscore in zip(candidates, rel_scores, strict=True):
                c.rerank_score = float(rscore)
                c.metadata["rerank_score"] = round(float(rscore), 4)
            candidates.sort(
                key=lambda c: (
                    c.rerank_score if c.rerank_score is not None else -1.0,
                    float(c.metadata.get("rrf_score", 0.0)),
                    c.similarity,
                ),
                reverse=True,
            )
        except Exception as exc:  # noqa: BLE001
            log.warning("Cross-encoder reranking skipped (%s); using RRF order", exc)

    return RetrievalResult(query=query, chunks=candidates[:k])
