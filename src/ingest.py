"""Document ingestion: load -> chunk -> embed -> persist to Chroma.

Design note: every chunk carries ``source``, ``page`` (for PDFs), and
``chunk_index`` metadata, and embeds a lightweight ``Source: <file> | Page: <n>``
header so queries referencing a filename or document type match cleanly.
"""

from __future__ import annotations

import hashlib
import logging
import re
from dataclasses import dataclass, field
from pathlib import Path

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

from src.config import CHROMA_DIR, RAW_DIR, settings
from src.embeddings import get_embeddings

log = logging.getLogger(__name__)

SUPPORTED = {".pdf", ".txt", ".md", ".docx"}

_CID_RE = re.compile(r"\(cid:\d+\)")


@dataclass
class IngestFileReport:
    filename: str
    pages_extracted: int = 0
    chunks: int = 0
    error: str = ""


@dataclass
class IngestReport:
    files: list[IngestFileReport] = field(default_factory=list)
    total_pages: int = 0
    total_chunks: int = 0
    collection_count: int = 0

    @property
    def errors(self) -> list[str]:
        return [f"{f.filename}: {f.error}" for f in self.files if f.error]


def _is_garbled_or_empty(text: str) -> bool:
    """Detect blank pages or broken font-encoded PDF extractions."""
    stripped = text.strip()
    if not stripped:
        return True
    if "\ufffd" in stripped and stripped.count("\ufffd") / max(len(stripped), 1) > 0.05:
        return True
    if len(_CID_RE.findall(stripped)) >= 3:
        return True
    alnum = sum(ch.isalnum() for ch in stripped)
    return alnum < 12


def _extract_pdf_fallback_pages(path: Path) -> list[str] | None:
    """Extract per-page PDF text using PyMuPDF (fitz) or pdfplumber."""
    try:
        import fitz  # type: ignore[import-not-found]

        with fitz.open(str(path)) as doc:
            return [(page.get_text("text") or "").strip() for page in doc]
    except ImportError:
        pass
    except Exception as exc:  # noqa: BLE001
        log.warning("PyMuPDF fallback failed for %s: %s", path.name, exc)

    try:
        import pdfplumber

        with pdfplumber.open(str(path)) as pdf:
            return [(page.extract_text() or "").strip() for page in pdf.pages]
    except ImportError:
        return None
    except Exception as exc:  # noqa: BLE001
        log.warning("pdfplumber fallback failed for %s: %s", path.name, exc)
        return None


def _load_pdf(path: Path) -> list[Document]:
    """Read a PDF page by page with pypdf and fall back to fitz/pdfplumber if needed."""
    pypdf_texts: list[str] = []
    try:
        from pypdf import PdfReader

        reader = PdfReader(str(path))
        pypdf_texts = [(page.extract_text() or "").strip() for page in reader.pages]
    except Exception as exc:  # noqa: BLE001
        log.warning("pypdf failed for %s (%s); trying fallback extractor", path.name, exc)

    needs_fallback = not pypdf_texts or any(_is_garbled_or_empty(t) for t in pypdf_texts)
    fallback_texts: list[str] | None = None
    if needs_fallback:
        fallback_texts = _extract_pdf_fallback_pages(path)

    page_texts = pypdf_texts if pypdf_texts else (fallback_texts or [])
    docs: list[Document] = []
    for idx, text in enumerate(page_texts):
        chosen = text
        if _is_garbled_or_empty(chosen) and fallback_texts and idx < len(fallback_texts):
            alt = fallback_texts[idx]
            if not _is_garbled_or_empty(alt) or len(alt) > len(chosen):
                chosen = alt
        if chosen.strip():
            docs.append(Document(page_content=chosen.strip(), metadata={"page": idx + 1}))
    return docs


def _load_one(path: Path) -> list[Document]:
    """Read a file into per-page (PDF) or single (text/docx) Documents."""
    suffix = path.suffix.lower()

    if suffix == ".pdf":
        docs = _load_pdf(path)
    elif suffix == ".docx":
        import docx

        text = "\n".join(p.text for p in docx.Document(str(path)).paragraphs if p.text.strip())
        docs = [Document(page_content=text)] if text.strip() else []
    elif suffix in {".txt", ".md"}:
        text = path.read_text(encoding="utf-8", errors="replace")
        docs = [Document(page_content=text)] if text.strip() else []
    else:
        raise ValueError(f"Unsupported file type: {path.suffix}")

    for d in docs:
        d.metadata["source"] = path.name
    return docs


def load_documents(directory: Path | str = RAW_DIR) -> list[Document]:
    directory = Path(directory)
    docs: list[Document] = []
    for path in sorted(directory.rglob("*")):
        if path.is_file() and path.suffix.lower() in SUPPORTED:
            try:
                loaded = _load_one(path)
                docs.extend(loaded)
                log.info("Loaded %s (%d page/section objects)", path.name, len(loaded))
            except Exception as exc:  # noqa: BLE001 - one bad file must not stop ingest
                log.error("Failed to load %s: %s", path.name, exc)
    return docs


def _split_markdown_sections(text: str) -> list[Document]:
    """Split a markdown document on its headings before chunking."""
    from langchain_text_splitters import MarkdownHeaderTextSplitter

    splitter = MarkdownHeaderTextSplitter(
        headers_to_split_on=[("#", "h1"), ("##", "h2"), ("###", "h3")],
        strip_headers=False,
    )
    return splitter.split_text(text)


def _format_chunk_header(source: str, page: int | str | None) -> str:
    if page is not None:
        return f"Source: {source} | Page: {page}"
    return f"Source: {source}"


def chunk_documents(docs: list[Document]) -> list[Document]:
    """Split on paragraph/heading boundaries and prepend source/page metadata."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.retrieval.chunk_size,
        chunk_overlap=settings.retrieval.chunk_overlap,
        separators=["\n\n", "\n", ". ", " ", ""],
        length_function=len,
    )

    pieces: list[Document] = []
    for doc in docs:
        if doc.metadata.get("source", "").lower().endswith(".md"):
            split_pieces = _split_markdown_sections(doc.page_content)
            for p in split_pieces:
                p.metadata = {**doc.metadata, **p.metadata}
            pieces.extend(split_pieces)
        else:
            pieces.append(doc)

    chunks = splitter.split_documents(pieces)
    for i, c in enumerate(chunks):
        c.metadata["chunk_index"] = i
        src = str(c.metadata.setdefault("source", "unknown"))
        page = c.metadata.get("page")
        header = _format_chunk_header(src, page)
        if not c.page_content.startswith("Source: "):
            c.page_content = f"{header}\n{c.page_content}"
    log.info("Produced %d chunks from %d documents", len(chunks), len(docs))
    return chunks


def _chunk_id(chunk: Document) -> str:
    """Stable content-addressed id so re-ingesting a file cannot duplicate it."""
    key = f"{chunk.metadata.get('source')}::{chunk.metadata.get('page', '')}::{chunk.page_content}"
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:32]


def build_index_with_report(
    directory: Path | str = RAW_DIR,
    *,
    reset: bool = False,
    collection: str | None = None,
):
    """Ingest a directory into Chroma and return ``(store, IngestReport)``."""
    from langchain_chroma import Chroma

    name = collection or settings.retrieval.collection_name
    store = Chroma(
        collection_name=name,
        embedding_function=get_embeddings(),
        persist_directory=str(CHROMA_DIR),
        collection_metadata={"hnsw:space": settings.retrieval.distance_metric},
    )

    if reset:
        log.warning("Resetting collection %r", name)
        store.delete_collection()
        store = Chroma(
            collection_name=name,
            embedding_function=get_embeddings(),
            persist_directory=str(CHROMA_DIR),
            collection_metadata={"hnsw:space": settings.retrieval.distance_metric},
        )

    directory = Path(directory)
    report = IngestReport()
    all_chunks: list[Document] = []

    for path in sorted(directory.rglob("*")):
        if not (path.is_file() and path.suffix.lower() in SUPPORTED):
            continue
        f_rep = IngestFileReport(filename=path.name)
        try:
            loaded = _load_one(path)
            f_rep.pages_extracted = len(loaded)
            if not loaded:
                f_rep.error = "0 text extracted (possibly a scanned/image-only PDF)"
                log.warning("No extractable text in %s", path.name)
            else:
                file_chunks = chunk_documents(loaded)
                f_rep.chunks = len(file_chunks)
                all_chunks.extend(file_chunks)
        except Exception as exc:  # noqa: BLE001
            f_rep.error = f"{type(exc).__name__}: {exc}"
            log.error("Failed to ingest %s: %s", path.name, exc)
        report.files.append(f_rep)

    for idx, c in enumerate(all_chunks):
        c.metadata["chunk_index"] = idx

    if all_chunks:
        store.add_documents(all_chunks, ids=[_chunk_id(c) for c in all_chunks])
    else:
        log.warning("No chunks produced from %s", directory)

    report.total_pages = sum(f.pages_extracted for f in report.files)
    report.total_chunks = len(all_chunks)
    report.collection_count = int(store._collection.count())
    log.info("Index %r now holds %d vectors", name, report.collection_count)
    return store, report


def build_index(
    directory: Path | str = RAW_DIR,
    *,
    reset: bool = False,
    collection: str | None = None,
):
    """Ingest a directory into Chroma and return the vector store."""
    store, _ = build_index_with_report(directory, reset=reset, collection=collection)
    return store


def index_texts(texts: list[str], *, collection: str, source: str = "inline"):
    """Build a throwaway collection from raw strings."""
    from langchain_chroma import Chroma

    docs = [
        Document(page_content=t, metadata={"source": source, "chunk_index": i})
        for i, t in enumerate(texts)
    ]
    return Chroma.from_documents(
        docs,
        embedding=get_embeddings(),
        collection_name=collection,
        collection_metadata={"hnsw:space": settings.retrieval.distance_metric},
    )
