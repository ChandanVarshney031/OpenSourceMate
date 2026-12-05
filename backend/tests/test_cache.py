"""Tests for pluggable cache backends (TTLCache, SQLiteCache, RedisCache, FallbackCache)."""

import fnmatch
import sqlite3
from types import SimpleNamespace

from app.cache import (
    CacheBackend,
    FallbackCache,
    RedisCache,
    SQLiteCache,
    TTLCache,
    build_cache_from_settings,
)


def test_returns_value_before_expiry(monkeypatch):
    now = [100.0]
    monkeypatch.setattr("app.cache.time.monotonic", lambda: now[0])

    cache = TTLCache()
    cache.set("a", {"x": 1}, ttl=10)

    now[0] = 109.0
    assert cache.get("a") == {"x": 1}


def test_entry_expires_after_ttl(monkeypatch):
    now = [100.0]
    monkeypatch.setattr("app.cache.time.monotonic", lambda: now[0])

    cache = TTLCache()
    cache.set("a", 1, ttl=10)

    now[0] = 110.0
    assert cache.get("a") is None


def test_zero_ttl_does_not_store():
    cache = TTLCache()
    cache.set("a", 1, ttl=0)

    assert cache.get("a") is None


def test_oldest_entry_dropped_when_full():
    cache = TTLCache(max_entries=2)
    cache.set("a", 1, ttl=10)
    cache.set("b", 2, ttl=20)
    cache.set("c", 3, ttl=30)

    assert cache.get("a") is None
    assert cache.get("b") == 2
    assert cache.get("c") == 3


def test_memory_cache_isolates_incompatible_versions():
    v1 = TTLCache(version="v1")
    v1.set("profile:octocat", {"followers": 100}, ttl=60)

    v2 = TTLCache(version="v2")
    assert v2.get("profile:octocat") is None


def test_sqlite_persists_across_restart_and_honors_ttl_and_version(tmp_path, monkeypatch):
    now = [1_700_000_000.0]
    monkeypatch.setattr("app.cache.time.time", lambda: now[0])

    db_file = tmp_path / "cache.db"
    first_worker = SQLiteCache(db_file, version="v1", etag_ttl=3600.0)
    first_worker.set("github:user:octocat", {"username": "octocat", "followers": 42}, ttl=60.0)
    first_worker.set_etag("https://api.github.com/users/octocat", 'W/"abc"', {"login": "octocat"})
    first_worker.close()

    # Simulated restart: new SQLiteCache instance reads persisted entries
    restarted_worker = SQLiteCache(db_file, version="v1", etag_ttl=3600.0)
    assert restarted_worker.get("github:user:octocat") == {"username": "octocat", "followers": 42}
    assert restarted_worker.get_etag("https://api.github.com/users/octocat") == (
        'W/"abc"',
        {"login": "octocat"},
    )
    assert restarted_worker.stats()["backend"] == "sqlite"

    # Incompatible version key must never read v1 data
    upgraded_worker = SQLiteCache(db_file, version="v2")
    assert upgraded_worker.get("github:user:octocat") is None
    assert upgraded_worker.get_etag("https://api.github.com/users/octocat") is None

    # Corrupt/legacy envelope payload stored under v2 key must also be rejected cleanly
    with sqlite3.connect(str(db_file)) as conn:
        conn.execute(
            "INSERT OR REPLACE INTO cache_entries (key, version, value_json, expires_at) VALUES (?, ?, ?, ?)",
            ("v2:legacy", "v2", '{"v":"v1","value":{"old":true}}', now[0] + 60.0),
        )
    assert upgraded_worker.get("legacy") is None

    # TTL expiration drops entry across instances
    now[0] += 60.0
    assert restarted_worker.get("github:user:octocat") is None

    restarted_worker.close()
    upgraded_worker.close()


def test_sqlite_evicts_oldest_when_max_entries_exceeded(tmp_path):
    db_file = tmp_path / "evict.db"
    cache = SQLiteCache(db_file, max_entries=2, version="v1")
    cache.set("k1", 1, ttl=10)
    cache.set("k2", 2, ttl=20)
    cache.set("k3", 3, ttl=30)

    assert cache.get("k1") is None
    assert cache.get("k2") == 2
    assert cache.get("k3") == 3
    cache.close()


class _FakeRedisClient:
    """In-memory fake matching the redis.Redis methods used by RedisCache."""

    def __init__(self, clock: list[float]):
        self._clock = clock
        self._data: dict[str, tuple[str, float]] = {}

    def ping(self) -> bool:
        return True

    def setex(self, key: str, ttl_seconds: int, value: str) -> None:
        self._data[key] = (value, self._clock[0] + ttl_seconds)

    def psetex(self, key: str, ttl_ms: int, value: str) -> None:
        self._data[key] = (value, self._clock[0] + (ttl_ms / 1000.0))

    def get(self, key: str) -> str | None:
        entry = self._data.get(key)
        if entry is None:
            return None
        val, expires_at = entry
        if expires_at <= self._clock[0]:
            del self._data[key]
            return None
        return val

    def scan_iter(self, match: str = "*"):
        return [k for k in list(self._data) if fnmatch.fnmatch(k, match)]

    def delete(self, *keys: str) -> int:
        removed = 0
        for key in keys:
            if key in self._data:
                del self._data[key]
                removed += 1
        return removed


def test_redis_backend_supports_shared_workers_ttl_and_version():
    clock = [1000.0]
    shared_redis = _FakeRedisClient(clock)

    worker_a = RedisCache(client=shared_redis, version="v1", etag_ttl=120)
    worker_a.set("github:skills:octocat", {"skills": ["Ruby"]}, ttl=30)
    worker_a.set_etag("https://api.github.com/users/octocat", 'W/"r1"', {"login": "octocat"})

    # Second worker shares entries seamlessly
    worker_b = RedisCache(client=shared_redis, version="v1", etag_ttl=120)
    assert worker_b.get("github:skills:octocat") == {"skills": ["Ruby"]}
    assert worker_b.get_etag("https://api.github.com/users/octocat") == (
        'W/"r1"',
        {"login": "octocat"},
    )
    assert worker_b.stats()["backend"] == "redis"

    # Incompatible version never reads v1 entries
    worker_v2 = RedisCache(client=shared_redis, version="v2")
    assert worker_v2.get("github:skills:octocat") is None

    # Wrong envelope version stored under v2 key is ignored cleanly
    shared_redis.setex("opensourcemate:v2:kv:bad", 60, '{"v":"v1","value":123}')
    assert worker_v2.get("bad") is None

    # TTL expiration
    clock[0] += 30.0
    assert worker_b.get("github:skills:octocat") is None

    # Clear removes v1 keys without crashing
    worker_a.clear()
    assert worker_a.get_etag("https://api.github.com/users/octocat") is None


class _BrokenBackend(CacheBackend):
    def get(self, key: str):
        raise ConnectionError("backend down")

    def set(self, key: str, value, ttl: float):
        raise ConnectionError("backend down")

    def get_etag(self, url: str):
        raise ConnectionError("backend down")

    def set_etag(self, url: str, etag: str, value):
        raise ConnectionError("backend down")

    def clear(self):
        raise ConnectionError("backend down")

    def stats(self):
        raise ConnectionError("backend down")


def test_fallback_cache_survives_primary_failures_without_crashing():
    memory = TTLCache(max_entries=10, version="v1")
    cache = FallbackCache(primary=_BrokenBackend(), fallback=memory)

    # Operations succeed against memory fallback despite primary failures
    cache.set("k", {"ok": True}, ttl=60)
    assert cache.get("k") == {"ok": True}

    cache.set_etag("https://api.github.com/users/octocat", 'W/"fb"', {"login": "octocat"})
    assert cache.get_etag("https://api.github.com/users/octocat") == ('W/"fb"', {"login": "octocat"})

    stats = cache.stats()
    assert stats["backend"] == "memory_fallback"
    assert stats["fallback_active"] is True
    assert stats["fallback_events"] > 0

    cache.clear()
    assert cache.get("k") is None


def test_build_cache_from_settings_default_and_fallback_behavior(tmp_path):
    # Default ("memory") returns plain TTLCache cleanly
    default_cache = build_cache_from_settings(
        SimpleNamespace(
            cache_backend="memory",
            cache_version="v1",
            cache_max_entries=100,
            cache_etag_ttl=3600,
        )
    )
    assert isinstance(default_cache, TTLCache)

    # SQLite backend persists cleanly via factory
    sqlite_cache = build_cache_from_settings(
        SimpleNamespace(
            cache_backend="sqlite",
            cache_version="v1",
            cache_sqlite_path=str(tmp_path / "factory.db"),
            cache_max_entries=100,
            cache_etag_ttl=3600,
        )
    )
    assert isinstance(sqlite_cache, FallbackCache)
    sqlite_cache.set("persisted", [1, 2, 3], ttl=60)
    assert sqlite_cache.get("persisted") == [1, 2, 3]

    # Unavailable Redis (missing URL / server down) falls back safely to TTLCache
    redis_fallback = build_cache_from_settings(
        SimpleNamespace(
            cache_backend="redis",
            cache_version="v1",
            cache_redis_url="redis://127.0.0.1:63999/0",
            cache_max_entries=100,
            cache_etag_ttl=3600,
        )
    )
    assert isinstance(redis_fallback, TTLCache)
    redis_fallback.set("safe", "value", ttl=60)
    assert redis_fallback.get("safe") == "value"
