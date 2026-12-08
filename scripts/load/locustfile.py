"""Locust load test for the OpenSourceMate GitHub analysis and matching endpoints.

Simulates concurrent users hitting a realistic mix of repeated ("hot", cached)
and varied ("cold", uncached) usernames against a local backend configured to
call `mock_github_server.py` rather than live api.github.com.

Do NOT run in the default CI pipeline. Run locally via:
    python scripts/load/run_load_test.py
or directly against an already-running local mocked backend:
    locust -f scripts/load/locustfile.py --headless -u 15 -r 5 -t 20s --host http://127.0.0.1:8000
"""

from __future__ import annotations

import os
import random
import sys
from pathlib import Path

from locust import HttpUser, between, events, task

LOAD_DIR = Path(__file__).resolve().parent
if str(LOAD_DIR) not in sys.path:
    sys.path.insert(0, str(LOAD_DIR))

from load_profile import (  # noqa: E402
    DEFAULT_COLD_POOL_SIZE,
    DEFAULT_HOT_RATIO,
    LoadSummary,
    ThresholdConfig,
    evaluate_thresholds,
    format_threshold_report,
    select_username,
)


def _group_p95(environment, prefix: str) -> float | None:
    """Compute weighted average p95 across request names starting with prefix."""
    entries = [
        entry
        for (name, _method), entry in environment.runner.stats.entries.items()
        if str(name).startswith(prefix) and entry.num_requests > 0
    ]
    if not entries:
        return None
    total = sum(entry.num_requests for entry in entries)
    return sum(entry.get_response_time_percentile(0.95) * entry.num_requests for entry in entries) / total


class AnalysisLoadUser(HttpUser):
    """Virtual user executing profile, skills analysis, and issue recommendation traffic."""

    wait_time = between(0.05, 0.25)

    def on_start(self) -> None:
        self._rng = random.Random()
        self.hot_ratio = float(os.getenv("LOAD_HOT_RATIO", str(DEFAULT_HOT_RATIO)))
        self.cold_pool_size = int(os.getenv("LOAD_COLD_POOL_SIZE", str(DEFAULT_COLD_POOL_SIZE)))

    def _pick(self) -> tuple[str, str]:
        username, is_hot = select_username(
            self._rng,
            hot_ratio=self.hot_ratio,
            cold_pool_size=self.cold_pool_size,
        )
        tag = "[hot]" if is_hot else "[cold]"
        return username, tag

    @task(25)
    def fetch_user_profile(self) -> None:
        username, tag = self._pick()
        self.client.get(
            f"/api/v1/github/users/{username}",
            name=f"{tag} GET /api/v1/github/users/:username",
        )

    @task(45)
    def analyze_user_skills(self) -> None:
        username, tag = self._pick()
        self.client.get(
            f"/api/v1/github/users/{username}/skills",
            name=f"{tag} GET /api/v1/github/users/:username/skills",
        )

    @task(30)
    def match_recommended_issues(self) -> None:
        username, tag = self._pick()
        self.client.get(
            f"/api/v1/matching/users/{username}/issues?limit=20",
            name=f"{tag} GET /api/v1/matching/users/:username/issues",
        )


@events.quitting.add_listener
def _enforce_thresholds(environment, **kwargs) -> None:
    if environment.runner is None:
        return

    total = environment.runner.stats.total
    summary = LoadSummary(
        total_requests=total.num_requests,
        failed_requests=total.num_failures,
        p95_ms=float(total.get_response_time_percentile(0.95) or 0.0),
        hot_p95_ms=_group_p95(environment, "[hot]"),
        cold_p95_ms=_group_p95(environment, "[cold]"),
        rps=float(total.total_rps or 0.0),
    )
    config = ThresholdConfig.from_env()
    passed, checks = evaluate_thresholds(summary, config)
    print(format_threshold_report(summary, checks, passed))
    if not passed:
        environment.process_exit_code = 1
