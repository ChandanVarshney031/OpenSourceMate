#!/usr/bin/env python3
"""Deterministic, offline Mock GitHub REST API server for local load testing.

Serves realistic GitHub user profiles, repository lists, language breakdowns,
repository metadata, and open issues with configurable latency so the real
OpenSourceMate FastAPI backend can be load-tested without real GitHub requests
or personal access tokens.
"""

from __future__ import annotations

import argparse
import base64
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse


class MockGitHubStats:
    """Thread-safe counter tracking upstream calls received by the mock server."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.total_requests = 0
        self.not_modified_304 = 0
        self.by_endpoint: dict[str, int] = {}

    def record(self, bucket: str, *, not_modified: bool = False) -> None:
        with self._lock:
            self.total_requests += 1
            if not_modified:
                self.not_modified_304 += 1
            self.by_endpoint[bucket] = self.by_endpoint.get(bucket, 0) + 1

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {
                "total_requests": self.total_requests,
                "not_modified_304": self.not_modified_304,
                "by_endpoint": dict(self.by_endpoint),
            }

    def reset(self) -> None:
        with self._lock:
            self.total_requests = 0
            self.not_modified_304 = 0
            self.by_endpoint.clear()


def _user_payload(username: str) -> dict[str, Any]:
    return {
        "login": username,
        "id": abs(hash(username)) % 1_000_000 + 1,
        "name": f"Mock {username}",
        "bio": "Open-source developer profile generated for local load testing.",
        "avatar_url": f"https://avatars.githubusercontent.com/u/{abs(hash(username)) % 10000 + 1}",
        "html_url": f"https://github.com/{username}",
        "public_repos": 4,
        "public_gists": 2,
        "followers": 120,
        "following": 15,
        "location": "Local Mock",
        "company": "OpenSourceMate LoadTest",
        "blog": "https://opensourcemate.local",
        "twitter_username": None,
        "created_at": "2021-01-15T10:00:00Z",
    }


def _repos_payload(username: str) -> list[dict[str, Any]]:
    templates = [
        ("core-api", "Python", ["python", "fastapi", "api"], 140, 22),
        ("web-ui", "TypeScript", ["typescript", "nextjs", "react"], 95, 14),
        ("cli-helper", "Go", ["go", "cli", "devops"], 48, 7),
        ("docs-hub", "Markdown", ["documentation", "guides"], 19, 3),
    ]
    return [
        {
            "id": abs(hash(f"{username}/{repo_name}")) % 10_000_000 + idx,
            "name": repo_name,
            "full_name": f"{username}/{repo_name}",
            "description": f"Sample {lang} repository for {username}",
            "language": lang,
            "topics": topics,
            "stargazers_count": stars,
            "forks_count": forks,
            "fork": False,
            "html_url": f"https://github.com/{username}/{repo_name}",
            "default_branch": "main",
            "open_issues_count": 4,
            "updated_at": "2026-11-20T12:00:00Z",
            "pushed_at": "2026-11-22T09:30:00Z",
        }
        for idx, (repo_name, lang, topics, stars, forks) in enumerate(templates, start=1)
    ]


def _languages_payload(repo_name: str) -> dict[str, int]:
    if "web" in repo_name:
        return {"TypeScript": 54000, "CSS": 9200, "JavaScript": 3100}
    if "cli" in repo_name:
        return {"Go": 38000, "Shell": 2400}
    if "docs" in repo_name:
        return {"Markdown": 12000}
    return {"Python": 62000, "Shell": 1800}


def _search_issues_payload(query: str) -> dict[str, Any]:
    lang = "Python"
    for candidate in ("TypeScript", "JavaScript", "Go", "Rust", "Python"):
        if candidate.lower() in query.lower():
            lang = candidate
            break

    items = [
        {
            "id": 9000 + idx,
            "title": f"[{lang}] Improve test coverage and documentation #{idx}",
            "repository_url": f"https://api.github.com/repos/opensourcemate/sample-{lang.lower()}-{idx}",
            "html_url": f"https://github.com/opensourcemate/sample-{lang.lower()}-{idx}/issues/{idx + 10}",
            "state": "open",
            "labels": [{"name": "good first issue"}, {"name": "enhancement"}],
            "comments": idx,
            "created_at": "2026-11-01T10:00:00Z",
            "updated_at": "2026-11-28T15:30:00Z",
            "user": {"login": "maintainer"},
            "body": f"Looking for help with {lang} async handlers, typing, and unit tests.",
        }
        for idx in range(1, 7)
    ]
    return {"total_count": len(items), "incomplete_results": False, "items": items}


def make_handler(stats: MockGitHubStats, delay_ms: float) -> type[BaseHTTPRequestHandler]:
    """Create a request handler bound to shared stats and artificial upstream latency."""

    class MockGitHubHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def _send_json(
            self,
            status: int,
            payload: Any,
            *,
            etag: str | None = None,
        ) -> None:
            if status == 304:
                self.send_response(304)
                self.send_header("X-RateLimit-Limit", "5000")
                self.send_header("X-RateLimit-Remaining", "4999")
                self.send_header("X-RateLimit-Reset", "1893456000")
                if etag:
                    self.send_header("ETag", etag)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-RateLimit-Limit", "5000")
            self.send_header("X-RateLimit-Remaining", "4999")
            self.send_header("X-RateLimit-Reset", "1893456000")
            if etag:
                self.send_header("ETag", etag)
            self.end_headers()
            self.wfile.write(body)

        def _maybe_sleep(self) -> None:
            if delay_ms > 0:
                time.sleep(delay_ms / 1000.0)

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            if parsed.path == "/__mock_stats/reset":
                stats.reset()
                self._send_json(200, {"reset": True})
                return
            self._send_json(404, {"message": "Not Found"})

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path
            query = parse_qs(parsed.query)

            if path == "/__mock_stats":
                self._send_json(200, stats.snapshot())
                return

            self._maybe_sleep()

            etag = f'W/"mock-{abs(hash(self.path))}"'
            if_none_match = self.headers.get("If-None-Match")
            if if_none_match and if_none_match == etag:
                stats.record("304_not_modified", not_modified=True)
                self._send_json(304, None, etag=etag)
                return

            parts = [part for part in path.split("/") if part]

            if path == "/rate_limit":
                stats.record("rate_limit")
                self._send_json(
                    200,
                    {
                        "resources": {
                            "core": {"limit": 5000, "remaining": 4999, "reset": 1893456000},
                            "search": {"limit": 30, "remaining": 29, "reset": 1893456000},
                        }
                    },
                )
                return

            if len(parts) == 2 and parts[0] == "users":
                username = parts[1]
                stats.record("users_profile")
                if username.startswith("missing_"):
                    self._send_json(404, {"message": "Not Found"})
                else:
                    self._send_json(200, _user_payload(username), etag=etag)
                return

            if len(parts) == 3 and parts[0] == "users" and parts[2] == "repos":
                username = parts[1]
                page = int(query.get("page", ["1"])[0])
                stats.record("users_repos")
                if username.startswith("missing_"):
                    self._send_json(404, {"message": "Not Found"})
                elif page > 1:
                    self._send_json(200, [], etag=etag)
                else:
                    self._send_json(200, _repos_payload(username), etag=etag)
                return

            if len(parts) == 3 and parts[0] == "users" and parts[2] == "starred":
                stats.record("users_starred")
                self._send_json(200, _repos_payload(parts[1])[:2], etag=etag)
                return

            if len(parts) == 4 and parts[0] == "repos" and parts[3] == "languages":
                stats.record("repos_languages")
                self._send_json(200, _languages_payload(parts[2]), etag=etag)
                return

            if len(parts) >= 5 and parts[0] == "repos" and parts[3] == "contents":
                filename = parts[4]
                stats.record("repos_contents")
                if filename == "requirements.txt":
                    raw = base64.b64encode(b"fastapi==0.111.0\npydantic>=2.0\n").decode("ascii")
                    self._send_json(200, {"name": filename, "encoding": "base64", "content": raw}, etag=etag)
                elif filename == "package.json":
                    raw = base64.b64encode(b'{"dependencies":{"next":"16.0.0","react":"19.0.0"}}').decode("ascii")
                    self._send_json(200, {"name": filename, "encoding": "base64", "content": raw}, etag=etag)
                else:
                    self._send_json(404, {"message": "Not Found"})
                return

            if len(parts) == 4 and parts[0] == "repos" and parts[3] == "commits":
                stats.record("repos_commits")
                self._send_json(
                    200,
                    [{"commit": {"committer": {"date": "2026-11-22T09:30:00Z"}}}],
                    etag=etag,
                )
                return

            if len(parts) == 5 and parts[0] == "repos" and parts[3] == "community" and parts[4] == "profile":
                stats.record("repos_community")
                self._send_json(
                    200,
                    {"health_percentage": 90, "files": {"contributing": {"html_url": "https://github.com/example/CONTRIBUTING.md"}}},
                    etag=etag,
                )
                return

            if len(parts) == 3 and parts[0] == "repos":
                stats.record("repos_details")
                self._send_json(
                    200,
                    {
                        "name": parts[2],
                        "full_name": f"{parts[1]}/{parts[2]}",
                        "description": "Mock repository",
                        "language": "Python",
                        "stargazers_count": 100,
                        "forks_count": 15,
                        "open_issues_count": 4,
                        "html_url": f"https://github.com/{parts[1]}/{parts[2]}",
                        "pushed_at": "2026-11-22T09:30:00Z",
                    },
                    etag=etag,
                )
                return

            if path == "/search/issues":
                stats.record("search_issues")
                q = query.get("q", [""])[0]
                self._send_json(200, _search_issues_payload(q), etag=etag)
                return

            if path == "/search/users":
                stats.record("search_users")
                self._send_json(
                    200,
                    {
                        "total_count": 2,
                        "items": [
                            {"login": "octocat", "avatar_url": "https://avatars.githubusercontent.com/u/1", "html_url": "https://github.com/octocat"},
                            {"login": "torvalds", "avatar_url": "https://avatars.githubusercontent.com/u/2", "html_url": "https://github.com/torvalds"},
                        ],
                    },
                    etag=etag,
                )
                return

            stats.record("other_404")
            self._send_json(404, {"message": f"Mock route not found: {path}"})

        def log_message(self, format: str, *args: Any) -> None:
            # Suppress per-request stderr noise during high-concurrency load tests.
            return

    return MockGitHubHandler


def start_mock_github_server(
    host: str = "127.0.0.1",
    port: int = 9001,
    delay_ms: float = 20.0,
) -> tuple[ThreadingHTTPServer, MockGitHubStats]:
    """Create and return a configured ThreadingHTTPServer plus its stats tracker."""
    stats = MockGitHubStats()
    server = ThreadingHTTPServer((host, port), make_handler(stats, delay_ms=delay_ms))
    return server, stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1", help="Bind address (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=9001, help="Bind port (default: 9001)")
    parser.add_argument(
        "--delay-ms",
        type=float,
        default=20.0,
        help="Simulated GitHub API response latency in ms (default: 20)",
    )
    args = parser.parse_args(argv)

    server, _ = start_mock_github_server(host=args.host, port=args.port, delay_ms=args.delay_ms)
    bound_host, bound_port = server.server_address[:2]
    print(f"Mock GitHub API server listening on http://{bound_host}:{bound_port} (delay={args.delay_ms}ms)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.shutdown()
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
