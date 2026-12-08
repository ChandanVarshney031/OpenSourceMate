#!/usr/bin/env python3
"""Run a repeatable local load test against OpenSourceMate with mocked GitHub responses.

1. Starts `mock_github_server.py` on localhost (no real GitHub requests or tokens).
2. Starts the FastAPI backend (`uvicorn app.main:app`) pointed at the mock server
   with in-memory caching enabled (`GITHUB_CACHE_TTL=300`) and local IP rate
   limiting disabled (`API_RATE_LIMIT_ENABLED=false`).
3. Runs Locust headlessly via `scripts/load/locustfile.py`.
4. Prints threshold results plus upstream mock GitHub request counts so you can
   verify repeated usernames hit the backend cache.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

LOAD_DIR = Path(__file__).resolve().parent
REPO_ROOT = LOAD_DIR.parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(LOAD_DIR) not in sys.path:
    sys.path.insert(0, str(LOAD_DIR))

from mock_github_server import start_mock_github_server  # noqa: E402


def _wait_for_health(base_url: str, timeout_s: float = 20.0) -> None:
    deadline = time.monotonic() + timeout_s
    health_url = f"{base_url.rstrip('/')}/health"
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(health_url, timeout=2.0) as resp:
                if resp.status == 200:
                    return
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            time.sleep(0.25)
    raise RuntimeError(f"Backend did not become healthy at {health_url} within {timeout_s}s")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--users", type=int, default=15, help="Concurrent virtual users (default: 15)")
    parser.add_argument("--spawn-rate", type=float, default=5.0, help="Users spawned per second (default: 5)")
    parser.add_argument("--duration", default="20s", help="Test duration such as 20s or 1m (default: 20s)")
    parser.add_argument("--delay-ms", type=float, default=20.0, help="Mock GitHub latency in ms (default: 20)")
    parser.add_argument("--backend-port", type=int, default=8010, help="Local FastAPI port (default: 8010)")
    parser.add_argument("--mock-port", type=int, default=9001, help="Mock GitHub port (default: 9001)")
    parser.add_argument("--hot-ratio", type=float, default=0.70, help="Fraction of cached/hot requests (default: 0.70)")
    args = parser.parse_args(argv)

    locust_bin = shutil.which("locust")
    if not locust_bin:
        print(
            "Error: 'locust' CLI was not found on PATH.\n"
            "Install load-testing tooling with:\n"
            "  python -m pip install -r scripts/load/requirements-load.txt",
            file=sys.stderr,
        )
        return 2

    mock_server, mock_stats = start_mock_github_server(
        host="127.0.0.1",
        port=args.mock_port,
        delay_ms=args.delay_ms,
    )
    mock_thread = threading.Thread(target=mock_server.serve_forever, daemon=True)
    mock_thread.start()
    mock_url = f"http://127.0.0.1:{mock_server.server_address[1]}"
    backend_url = f"http://127.0.0.1:{args.backend_port}"

    backend_env = os.environ.copy()
    backend_env.update(
        {
            "ENVIRONMENT": "development",
            "DEBUG": "False",
            "GITHUB_TOKEN": "",
            "GITHUB_API_BASE_URL": mock_url,
            "GITHUB_CACHE_TTL": "300",
            "API_RATE_LIMIT_ENABLED": "false",
            "LOG_LEVEL": "WARNING",
        }
    )

    backend_proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(args.backend_port),
            "--log-level",
            "warning",
        ],
        cwd=BACKEND_DIR,
        env=backend_env,
    )

    try:
        _wait_for_health(backend_url)
        locust_env = os.environ.copy()
        locust_env["LOAD_HOT_RATIO"] = str(args.hot_ratio)

        result = subprocess.run(
            [
                locust_bin,
                "-f",
                str(LOAD_DIR / "locustfile.py"),
                "--headless",
                "-u",
                str(args.users),
                "-r",
                str(args.spawn_rate),
                "-t",
                args.duration,
                "--host",
                backend_url,
                "--only-summary",
            ],
            cwd=REPO_ROOT,
            env=locust_env,
            check=False,
        )

        snapshot = mock_stats.snapshot()
        print("\n=== Mock GitHub Upstream Activity (Zero Real GitHub Calls) ===")
        print(json.dumps(snapshot, indent=2))
        return int(result.returncode)
    finally:
        backend_proc.terminate()
        try:
            backend_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            backend_proc.kill()
        mock_server.shutdown()
        mock_server.server_close()


if __name__ == "__main__":
    raise SystemExit(main())
