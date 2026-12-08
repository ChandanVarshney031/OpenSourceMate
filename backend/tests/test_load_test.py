"""Tests for offline load-test tooling, mock GitHub server, thresholds, and CI exclusion (Issue #528)."""

import ast
import importlib.util
import json
import random
import sys
import threading
import urllib.error
import urllib.request
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
LOAD_DIR = REPO_ROOT / "scripts" / "load"
CI_WORKFLOW = REPO_ROOT / ".github" / "workflows" / "ci.yml"
SECURITY_WORKFLOW = REPO_ROOT / ".github" / "workflows" / "security.yml"
LOAD_DOCS = REPO_ROOT / "docs" / "load-testing.md"


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


load_profile = _load_module("load_profile", LOAD_DIR / "load_profile.py")
mock_github_server = _load_module(
    "mock_github_server", LOAD_DIR / "mock_github_server.py"
)


class TestLoadProfileAndThresholds:
    def test_select_username_produces_hot_and_cold_mix(self):
        rng = random.Random(42)
        picks = [load_profile.select_username(rng, hot_ratio=0.70) for _ in range(200)]
        hot_picks = [u for u, is_hot in picks if is_hot]
        cold_picks = [u for u, is_hot in picks if not is_hot]

        assert len(hot_picks) > 100
        assert len(cold_picks) > 30
        assert all(u in load_profile.HOT_USERNAMES for u in hot_picks)
        assert all(u.startswith(load_profile.COLD_USERNAME_PREFIX) for u in cold_picks)

    def test_thresholds_pass_within_budget(self):
        summary = load_profile.LoadSummary(
            total_requests=300,
            failed_requests=1,
            p95_ms=120.0,
            hot_p95_ms=18.5,
            cold_p95_ms=160.0,
            rps=25.0,
        )
        config = load_profile.ThresholdConfig(
            max_p95_ms=500.0,
            max_hot_p95_ms=150.0,
            max_error_rate=0.01,
            min_rps=10.0,
        )
        passed, checks = load_profile.evaluate_thresholds(summary, config)
        report = load_profile.format_threshold_report(summary, checks, passed)
        assert passed is True
        assert "ALL THRESHOLDS PASSED" in report

    @pytest.mark.parametrize(
        ("field", "value", "expected_failed_check"),
        [
            ("p95_ms", 650.0, "Overall p95 latency"),
            ("hot_p95_ms", 210.0, "Cached [hot] p95 latency"),
            ("failed_requests", 15, "Error rate"),
            ("rps", 4.5, "Throughput (RPS)"),
        ],
    )
    def test_threshold_breach_fails_with_clear_label(
        self, field: str, value: float | int, expected_failed_check: str
    ):
        kwargs = {
            "total_requests": 200,
            "failed_requests": 0,
            "p95_ms": 110.0,
            "hot_p95_ms": 20.0,
            "cold_p95_ms": 180.0,
            "rps": 20.0,
        }
        kwargs[field] = value
        summary = load_profile.LoadSummary(**kwargs)
        passed, checks = load_profile.evaluate_thresholds(
            summary, load_profile.ThresholdConfig()
        )
        assert passed is False
        failed_names = {c.name for c in checks if not c.passed}
        assert expected_failed_check in failed_names


class TestMockGitHubServer:
    @pytest.fixture
    def mock_url(self):
        server, _stats = mock_github_server.start_mock_github_server(
            host="127.0.0.1", port=0, delay_ms=0.0
        )
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        yield f"http://127.0.0.1:{server.server_address[1]}"
        server.shutdown()
        server.server_close()

    def _get_json(self, url: str, headers: dict[str, str] | None = None):
        req = urllib.request.Request(url, headers=headers or {})
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, dict(resp.headers), json.loads(resp.read().decode("utf-8"))

    def test_mock_server_serves_github_analysis_endpoints_and_etag(self, mock_url: str):
        status, headers, user = self._get_json(f"{mock_url}/users/octocat")
        assert status == 200
        assert user["login"] == "octocat"
        assert headers.get("ETag")

        # Conditional ETag request returns 304 without external traffic
        req_304 = urllib.request.Request(
            f"{mock_url}/users/octocat",
            headers={"If-None-Match": headers["ETag"]},
        )
        with pytest.raises(urllib.error.HTTPError) as exc_info:
            urllib.request.urlopen(req_304, timeout=5)
        assert exc_info.value.code == 304

        _, _, repos = self._get_json(f"{mock_url}/users/octocat/repos?page=1")
        assert len(repos) >= 3

        _, _, page2 = self._get_json(f"{mock_url}/users/octocat/repos?page=2")
        assert page2 == []

        _, _, langs = self._get_json(f"{mock_url}/repos/octocat/core-api/languages")
        assert "Python" in langs

        _, _, issues = self._get_json(f"{mock_url}/search/issues?q=is:issue+language:Python")
        assert issues["total_count"] >= 1

        _, _, stats = self._get_json(f"{mock_url}/__mock_stats")
        assert stats["not_modified_304"] == 1
        assert stats["by_endpoint"]["users_profile"] >= 1


class TestBackendOverrideAndCIExclusion:
    def test_resolve_github_url_respects_base_url_override(self, monkeypatch):
        from app.config import get_settings
        from app.services.github_service import GITHUB_API_URL, resolve_github_url

        get_settings.cache_clear()
        try:
            assert resolve_github_url(f"{GITHUB_API_URL}/users/octocat") == (
                "https://api.github.com/users/octocat"
            )
            monkeypatch.setenv("GITHUB_API_BASE_URL", "http://127.0.0.1:9001/")
            get_settings.cache_clear()
            assert resolve_github_url(f"{GITHUB_API_URL}/users/octocat") == (
                "http://127.0.0.1:9001/users/octocat"
            )
        finally:
            monkeypatch.delenv("GITHUB_API_BASE_URL", raising=False)
            get_settings.cache_clear()

    def test_locustfile_syntax_and_endpoints_and_not_in_default_ci(self):
        locust_src = (LOAD_DIR / "locustfile.py").read_text(encoding="utf-8")
        ast.parse(locust_src)
        assert "/api/v1/github/users/" in locust_src
        assert "/skills" in locust_src
        assert "/api/v1/matching/users/" in locust_src

        assert LOAD_DOCS.exists()
        docs_text = LOAD_DOCS.read_text(encoding="utf-8")
        for expected in ["LOAD_MAX_P95_MS", "LOAD_MAX_HOT_P95_MS", "LOAD_MAX_ERROR_RATE", "GITHUB_API_BASE_URL"]:
            assert expected in docs_text

        for wf_path in (CI_WORKFLOW, SECURITY_WORKFLOW):
            wf_text = wf_path.read_text(encoding="utf-8").lower()
            assert "locust" not in wf_text
            assert "run_load_test" not in wf_text
