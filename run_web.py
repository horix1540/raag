"""Runner script to launch Confidence-Aware RAG Full-Stack Studio.

Starts both the FastAPI backend (port 8000) and the Next.js frontend (port 3000).
Usage:
    python run_web.py
"""

from __future__ import annotations

import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB_DIR = ROOT / "web"


def main():
    print("=" * 72)
    print("  CONFIDENCE-AWARE RAG STUDIO · ENTERPRISE FULL-STACK LAUNCHER")
    print("=" * 72)
    print("  Backend:  FastAPI Service on http://127.0.0.1:8000")
    print("  API Docs: OpenAPI Documentation on http://127.0.0.1:8000/docs")
    print("  Frontend: Next.js Studio on http://localhost:3000")
    print("  Legacy:   Streamlit App available via 'streamlit run app_legacy.py'")
    print("=" * 72)

    venv_python = ROOT / ".venv" / "Scripts" / "python.exe"
    py_exec = str(venv_python) if venv_python.exists() else sys.executable

    # 1. Start FastAPI backend
    print("[1/2] Starting FastAPI backend service on port 8000...")
    backend_proc = subprocess.Popen(
        [py_exec, "-m", "uvicorn", "api.main:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=str(ROOT),
    )

    time.sleep(1.5)

    # 2. Start Next.js frontend
    print("[2/2] Starting Next.js frontend on port 3000...")
    frontend_proc = subprocess.Popen(
        ["pnpm", "run", "dev"],
        cwd=str(WEB_DIR),
        shell=True,
    )

    print("\n[OK] Both services running. Press Ctrl+C to terminate.")

    try:
        backend_proc.wait()
    except KeyboardInterrupt:
        print("\nStopping services...")
        backend_proc.terminate()
        frontend_proc.terminate()


if __name__ == "__main__":
    main()
