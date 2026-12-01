"""Confidence-Aware RAG FastAPI application entrypoint.

Exposes REST and SSE streaming endpoints wrapping the confidence-aware RAG pipeline.
"""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.routes import router
from src.store import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifecycle startup and shutdown handler."""
    init_db()
    yield


app = FastAPI(
    title="Confidence-Aware RAG API",
    description="Enterprise API wrapping the two-gate selective prediction RAG pipeline with real-time SSE streaming.",
    version="2.0.0",
    lifespan=lifespan,
)

# Enable CORS for Next.js frontend running on localhost:3000 or any origin
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/", tags=["system"])
async def root():
    return {
        "service": "Confidence-Aware RAG API",
        "version": "2.0.0",
        "docs_url": "/docs",
        "openapi_url": "/openapi.json",
        "health_url": "/api/health",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("api.main:app", host="127.0.0.1", port=8000, reload=True)
