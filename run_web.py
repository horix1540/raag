"""Runner script to launch Confidence-Aware RAG Full-Stack Studio.

Starts both the FastAPI backend (port 8000) and the Next.js frontend (port 3000).
Usage:
    python run_web.py
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB_DIR = ROOT / "web"


def _wait_for_backend(url: str = "http://127.0.0.1:8000/api/config", timeout: float = 20.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.3)
    return False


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

    # 1. Start FastAPI backend with auto-reload scoped to api/
    print("[1/2] Starting FastAPI backend service on port 8000...")
    backend_proc = subprocess.Popen(
        [
            py_exec,
            "-m",
            "uvicorn",
            "api.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8000",
            "--reload",
            "--reload-dir",
            "api",
        ],
        cwd=str(ROOT),
    )

    # Wait until FastAPI backend is actually accepting requests so Next.js never hits ECONNREFUSED on page load
    _wait_for_backend()

    # 2. Start Next.js frontend
    # Disable Node 25+ experimental webstorage in SSR when supported so Next.js does not see a stub global localStorage
    frontend_env = os.environ.copy()
    try:
        probe = subprocess.run(
            ["node", "--no-experimental-webstorage", "-e", ""],
            capture_output=True,
            check=False,
        )
        if probe.returncode == 0:
            existing = frontend_env.get("NODE_OPTIONS", "")
            if "--no-experimental-webstorage" not in existing:
                frontend_env["NODE_OPTIONS"] = f"{existing} --no-experimental-webstorage".strip()
    except OSError:
        pass

    print("[2/2] Starting Next.js frontend on port 3000...")
    next_bin = WEB_DIR / "node_modules" / "next" / "dist" / "bin" / "next"
    if next_bin.exists():
        frontend_proc = subprocess.Popen(
            ["node", str(next_bin), "dev", "--port", "3000"],
            cwd=str(WEB_DIR),
            env=frontend_env,
        )
    else:
        frontend_proc = subprocess.Popen(
            ["pnpm", "run", "dev"],
            cwd=str(WEB_DIR),
            env=frontend_env,
            shell=True,
        )

    print("\n[OK] Both services running. Press Ctrl+C to terminate.")

    try:
        backend_proc.wait()
    except KeyboardInterrupt:
        print("\nStopping services...")
    finally:
        for proc in (backend_proc, frontend_proc):
            if proc.poll() is None:
                if os.name == "nt":
                    subprocess.run(
                        ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                        capture_output=True,
                        check=False,
                    )
                else:
                    proc.terminate()


if __name__ == "__main__":
    main()
