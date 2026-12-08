# Persistent Cache Backends (Memory, SQLite & Redis)

OpenSourceMate caches GitHub API responses (`users`, `repositories`, `skills`, `issues`, `ETag` conditional responses, and repository summaries) behind the [`CacheBackend`](../backend/app/cache.py) interface so multi-worker deployments and restarts do not lose warm cache entries or burn GitHub API quota.

By default (`CACHE_BACKEND` unset or `memory`), the backend uses the existing in-process `TTLCache` with zero external setup or behavioral change.

---

## Supported Backends

| `CACHE_BACKEND` | Persistence | Shared Across Workers | Extra Dependency | Notes |
|---|---|---|---|---|
| `memory` *(default)* | Process memory | No | None | Existing in-process `TTLCache`; unchanged default behavior. |
| `sqlite` | Local SQLite DB file | Yes (same host / volume) | None (Python stdlib `sqlite3`) | Ideal for single-node Docker/VPS restarts or multi-worker Uvicorn (`--workers N`). |
| `redis` | Redis server | Yes (multi-host / cluster) | `redis>=5.0,<6` (`pip install redis`) | Native Redis `SETEX` TTL expiration across distributed API instances. |

---

## Configuration Settings

Configure these variables in `backend/.env` or container environment variables:

| Variable | Default | Description |
|---|---|---|
| `GITHUB_CACHE_TTL` | `300` | Response cache TTL in seconds (`0` disables storing entries). |
| `CACHE_BACKEND` | `memory` | Cache backend implementation: `memory`, `sqlite`, or `redis`. |
| `CACHE_VERSION` | `v1` | Format/schema version key included in every stored key and JSON payload envelope. |
| `CACHE_SQLITE_PATH` | `.cache/opensourcemate_cache.db` | File path for SQLite database storage when `CACHE_BACKEND=sqlite`. |
| `CACHE_REDIS_URL` | *(unset)* | Redis URL when `CACHE_BACKEND=redis` (for example `redis://localhost:6379/0`). |
| `CACHE_MAX_ENTRIES` | `1000` | Maximum entries retained in memory, fallback cache, or SQLite store before eviction. |
| `CACHE_ETAG_TTL` | `86400` | Retention TTL in seconds for persisted ETag conditional cache entries (`sqlite`/`redis`). |

---

## Cache Versioning & Invalidation

Every stored value in `TTLCache`, `SQLiteCache`, and `RedisCache` is scoped by **`CACHE_VERSION`** in both the storage key (`<version>:<key>`) and the stored JSON envelope (`{"v": "<version>", "value": ...}`):

- Bumping `CACHE_VERSION` (for example from `v1` to `v2`) immediately isolates new reads/writes without having to manually flush Redis or delete the SQLite file.
- Older, corrupt, or incompatible format entries whose envelope version does not match `CACHE_VERSION` are never returned and are evicted cleanly.

---

## Automatic Memory Fallback

Both `sqlite` and `redis` backends are wrapped in `FallbackCache` during startup (`build_cache_from_settings()`):

1. If initialization fails (e.g., missing `redis` package, unreachable `CACHE_REDIS_URL`, invalid `CACHE_BACKEND`, or an unwritable `CACHE_SQLITE_PATH`), the backend logs a warning and starts cleanly with an in-memory `TTLCache`.
2. If the persistent backend raises an error at runtime during `get`, `set`, `get_etag`, or `set_etag`, `FallbackCache` catches the error, logs a warning, increments `fallback_events`, and serves/stores in the in-memory `TTLCache` without crashing requests.
3. Cache status and fallback counters are exposed at `GET /api/v1/health/diagnostics` under `"cache"`.
