"""Shared workload selection and SLA threshold evaluation for analysis load tests."""

from __future__ import annotations

import os
import random
from dataclasses import dataclass


# Popular repeated usernames intended to exercise backend TTLCache cache hits.
HOT_USERNAMES: tuple[str, ...] = (
    "octocat",
    "torvalds",
    "gaearon",
    "sindresorhus",
    "tj",
)

# Pool of distinct usernames representing cache misses against mocked GitHub.
COLD_USERNAME_PREFIX = "loaduser_"
DEFAULT_COLD_POOL_SIZE = 60
DEFAULT_HOT_RATIO = 0.70


@dataclass(frozen=True)
class ThresholdConfig:
    """Performance and reliability thresholds enforced after a load test run."""

    max_p95_ms: float = 500.0
    max_hot_p95_ms: float = 150.0
    max_error_rate: float = 0.01
    min_rps: float = 10.0

    @classmethod
    def from_env(cls) -> ThresholdConfig:
        return cls(
            max_p95_ms=float(os.getenv("LOAD_MAX_P95_MS", "500")),
            max_hot_p95_ms=float(os.getenv("LOAD_MAX_HOT_P95_MS", "150")),
            max_error_rate=float(os.getenv("LOAD_MAX_ERROR_RATE", "0.01")),
            min_rps=float(os.getenv("LOAD_MIN_RPS", "10")),
        )


@dataclass(frozen=True)
class LoadSummary:
    """Aggregated measurements produced by a load test run."""

    total_requests: int
    failed_requests: int
    p95_ms: float
    hot_p95_ms: float | None
    cold_p95_ms: float | None
    rps: float

    @property
    def error_rate(self) -> float:
        if self.total_requests <= 0:
            return 1.0
        return self.failed_requests / self.total_requests


@dataclass(frozen=True)
class ThresholdCheck:
    """Single threshold assertion result."""

    name: str
    actual: str
    limit: str
    passed: bool


def select_username(
    rng: random.Random | None = None,
    *,
    hot_ratio: float = DEFAULT_HOT_RATIO,
    cold_pool_size: int = DEFAULT_COLD_POOL_SIZE,
) -> tuple[str, bool]:
    """Return (username, is_hot) reflecting a realistic cache-hit/cache-miss workload."""
    generator = rng or random
    if generator.random() < hot_ratio:
        return generator.choice(HOT_USERNAMES), True
    idx = generator.randint(1, max(1, cold_pool_size))
    return f"{COLD_USERNAME_PREFIX}{idx:03d}", False


def evaluate_thresholds(
    summary: LoadSummary,
    config: ThresholdConfig,
) -> tuple[bool, list[ThresholdCheck]]:
    """Compare measured metrics against documented thresholds."""
    checks: list[ThresholdCheck] = [
        ThresholdCheck(
            name="Requests executed",
            actual=str(summary.total_requests),
            limit=">= 1",
            passed=summary.total_requests >= 1,
        ),
        ThresholdCheck(
            name="Overall p95 latency",
            actual=f"{summary.p95_ms:.1f} ms",
            limit=f"<= {config.max_p95_ms:.1f} ms",
            passed=summary.p95_ms <= config.max_p95_ms,
        ),
        ThresholdCheck(
            name="Error rate",
            actual=f"{summary.error_rate * 100:.2f}%",
            limit=f"<= {config.max_error_rate * 100:.2f}%",
            passed=summary.error_rate <= config.max_error_rate,
        ),
        ThresholdCheck(
            name="Throughput (RPS)",
            actual=f"{summary.rps:.2f} req/s",
            limit=f">= {config.min_rps:.2f} req/s",
            passed=summary.rps >= config.min_rps,
        ),
    ]

    if summary.hot_p95_ms is not None:
        checks.append(
            ThresholdCheck(
                name="Cached [hot] p95 latency",
                actual=f"{summary.hot_p95_ms:.1f} ms",
                limit=f"<= {config.max_hot_p95_ms:.1f} ms",
                passed=summary.hot_p95_ms <= config.max_hot_p95_ms,
            )
        )

    all_passed = all(check.passed for check in checks)
    return all_passed, checks


def format_threshold_report(
    summary: LoadSummary,
    checks: list[ThresholdCheck],
    passed: bool,
) -> str:
    """Format a human-readable threshold summary for terminal inspection."""
    lines = [
        "",
        "=== Load Test Threshold Report ===",
        f"Total requests: {summary.total_requests} (failed: {summary.failed_requests})",
    ]
    if summary.cold_p95_ms is not None:
        lines.append(f"Uncached [cold] p95 latency: {summary.cold_p95_ms:.1f} ms")
    lines.append("")
    for check in checks:
        mark = "PASS" if check.passed else "FAIL"
        lines.append(f"  [{mark}] {check.name}: {check.actual} (threshold: {check.limit})")
    lines.append("")
    lines.append("RESULT: ALL THRESHOLDS PASSED" if passed else "RESULT: THRESHOLD VIOLATION DETECTED")
    return "\n".join(lines)
