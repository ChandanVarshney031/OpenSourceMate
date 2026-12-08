# Backend Load Testing Guide

OpenSourceMate includes an offline **Locust** load-testing suite under [`scripts/load/`](../scripts/load/) to measure concurrency, cache efficiency, and tail latency of the FastAPI analysis endpoints **without making any real GitHub API calls or requiring a `GITHUB_TOKEN`**.

> **CI Policy:** Load tests are intentionally **not** run in the default CI workflow (`.github/workflows/ci.yml`), because shared GitHub-hosted runners have variable CPU timing. Run this suite locally before and after backend performance, caching, or concurrency changes.

---

## Architecture Overview

```text
Locust (scripts/load/locustfile.py)
  ├─ 70% [hot]  repeated usernames (octocat, torvalds, gaearon, sindresorhus, tj) -> backend TTLCache hit
  └─ 30% [cold] varied usernames (loaduser_001 .. loaduser_060)                    -> cache miss -> Mock GitHub
        │
        ▼ HTTP (local uvicorn)
FastAPI Backend (GITHUB_API_BASE_URL=http://127.0.0.1:9001, API_RATE_LIMIT_ENABLED=false)
        │
        ▼ HTTP (local mock, zero external traffic)
Mock GitHub API Server (scripts/load/mock_github_server.py, default 20ms upstream latency)
```

### Traffic Mix

Each simulated Locust user waits `50–250 ms` between requests and distributes requests across three analysis endpoints:

| Endpoint | Traffic Share | What It Exercises |
|---|---|---|
| `GET /api/v1/github/users/{username}/skills` | `45%` | Repository fetch + parallel repo metadata + skill extraction |
| `GET /api/v1/matching/users/{username}/issues?limit=20` | `30%` | Skill profiling + mock `/search/issues` scoring pipeline |
| `GET /api/v1/github/users/{username}` | `25%` | Single profile lookup + serializer + cache lookup |

---

## Prerequisites

Install backend runtime dependencies plus the optional load-testing dependency (`locust`):

```bash
pip install -r backend/requirements.txt
pip install -r scripts/load/requirements-load.txt
```

---

## Running the Load Test Locally

### Option 1: One-Command Runner (Recommended)

[`scripts/load/run_load_test.py`](../scripts/load/run_load_test.py) automatically starts the mock GitHub server, launches a local FastAPI instance pointed at it (`GITHUB_API_BASE_URL`), runs Locust headlessly, prints the threshold report and mock upstream counters, and cleanly shuts down both processes:

```bash
python scripts/load/run_load_test.py
```

Common flags:

```bash
python scripts/load/run_load_test.py \
  --users 25 \
  --spawn-rate 5 \
  --duration 30s \
  --delay-ms 25 \
  --hot-ratio 0.70
```

### Option 2: Run Manually in Separate Terminals

Useful if you want Locust's interactive web UI (`http://127.0.0.1:8089`) or want to inspect backend logs directly:

1. Start the mock GitHub server (no tokens, zero external traffic):
   ```bash
   python scripts/load/mock_github_server.py --port 9001 --delay-ms 20
   ```
2. Start the FastAPI backend pointing at the mock server:
   ```bash
   cd backend
   GITHUB_API_BASE_URL=http://127.0.0.1:9001 \
   GITHUB_TOKEN="" \
   GITHUB_CACHE_TTL=300 \
   API_RATE_LIMIT_ENABLED=false \
   uvicorn app.main:app --host 127.0.0.1 --port 8010
   ```
3. Run Locust headlessly (or omit `--headless` for the web UI):
   ```bash
   locust -f scripts/load/locustfile.py \
     --headless -u 15 -r 5 -t 20s \
     --host http://127.0.0.1:8010 \
     --only-summary
   ```

---

## Documented Thresholds

Thresholds are enforced automatically at the end of every Locust run in `scripts/load/locustfile.py` (via [`scripts/load/load_profile.py`](../scripts/load/load_profile.py)). Any failed threshold exits with a non-zero exit code.

| Metric | Default Threshold | Env Override | Meaning |
|---|---|---|---|
| Overall p95 latency | `<= 500.0 ms` | `LOAD_MAX_P95_MS` | 95% of all requests finish within 500 ms |
| Cached `[hot]` p95 latency | `<= 150.0 ms` | `LOAD_MAX_HOT_P95_MS` | Repeated usernames served from in-memory `TTLCache` must stay fast |
| Error rate | `<= 1.00%` | `LOAD_MAX_ERROR_RATE` | Fraction of non-2xx / failed requests allowed (`0.01`) |
| Throughput (RPS) | `>= 10.00 req/s` | `LOAD_MIN_RPS` | Minimum sustained request throughput under test concurrency |

> **Why is `API_RATE_LIMIT_ENABLED=false` set for local load tests?**
> All Locust virtual users originate from `127.0.0.1`. With the IP rate limiter enabled (default `60 req/min`, burst `25`), requests from localhost would immediately receive `429` responses instead of measuring analysis concurrency.

---

## Reading the Output

1. **Locust Request Table (`[hot]` vs `[cold]`)**:
   - Requests tagged `[hot]` target the repeated username set (`octocat`, `torvalds`, `gaearon`, `sindresorhus`, `tj`). After the initial warm-up request, `[hot]` p95 should stay well under `150 ms` because responses come from the backend cache.
   - Requests tagged `[cold]` target `loaduser_001`..`loaduser_060` and exercise the full `httpx` -> mock GitHub path plus skill/issue scoring.
2. **Threshold Report**:
   ```text
   === Load Test Threshold Report ===
   Total requests: 420 (failed: 0)
   Uncached [cold] p95 latency: 112.4 ms

     [PASS] Requests executed: 420 (threshold: >= 1)
     [PASS] Overall p95 latency: 84.0 ms (threshold: <= 500.0 ms)
     [PASS] Error rate: 0.00% (threshold: <= 1.00%)
     [PASS] Throughput (RPS): 21.05 req/s (threshold: >= 10.00 req/s)
     [PASS] Cached [hot] p95 latency: 14.0 ms (threshold: <= 150.0 ms)

   RESULT: ALL THRESHOLDS PASSED
   ```
3. **Mock GitHub Upstream Activity**:
   `run_load_test.py` also prints `/__mock_stats` at the end of the run (`total_requests`, `not_modified_304`, and `by_endpoint`). Confirm that total backend requests (`[hot]` + `[cold]`) are significantly higher than `users_profile` / `users_repos` mock upstream hits, proving repeated `[hot]` traffic hit the backend cache.
