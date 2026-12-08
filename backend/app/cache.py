"""Pluggable cache backends (in-memory, SQLite, Redis) with TTL, versioning, and fallback."""

from __future__ import annotations

import json
import logging
import sqlite3
import threading
import time
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any

logger = logging.getLogger("app.cache")


def _scope_key(key: str, version: str) -> str:
    return f"{version}:{key}"


def _encode_envelope(value: Any, version: str) -> str:
    return json.dumps({"v": version, "value": value}, separators=(",", ":"))


def _decode_envelope(raw: str | bytes, expected_version: str) -> tuple[bool, Any]:
    try:
        text = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        parsed = json.loads(text)
    except (UnicodeDecodeError, json.JSONDecodeError, TypeError):
        return False, None
    if not isinstance(parsed, dict) or parsed.get("v") != expected_version:
        return False, None
    if "value" not in parsed:
        return False, None
    return True, parsed["value"]


def _encode_etag_envelope(etag: str, value: Any, version: str) -> str:
    return json.dumps(
        {"v": version, "etag": etag, "value": value},
        separators=(",", ":"),
    )


def _decode_etag_envelope(raw: str | bytes, expected_version: str) -> tuple[str, Any] | None:
    try:
        text = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        parsed = json.loads(text)
    except (UnicodeDecodeError, json.JSONDecodeError, TypeError):
        return None
    if not isinstance(parsed, dict) or parsed.get("v") != expected_version:
        return None
    etag = parsed.get("etag")
    if not isinstance(etag, str) or not etag or "value" not in parsed:
        return None
    return etag, parsed["value"]


class CacheBackend(ABC):
    """Common cache contract shared by memory, SQLite, Redis, and fallback backends."""

    @abstractmethod
    def get(self, key: str) -> Any | None:
        """Retrieve a non-expired cached value matching the configured version."""

    @abstractmethod
    def set(self, key: str, value: Any, ttl: float) -> None:
        """Store a cached value with a time-to-live in seconds and version metadata."""

    @abstractmethod
    def get_etag(self, url: str) -> tuple[str, Any] | None:
        """Get cached ETag and corresponding payload for conditional HTTP requests."""

    @abstractmethod
    def set_etag(self, url: str, etag: str, value: Any) -> None:
        """Store ETag and response payload for conditional HTTP caching."""

    @abstractmethod
    def clear(self) -> None:
        """Remove all entries managed by this cache backend."""

    @abstractmethod
    def stats(self) -> dict[str, Any]:
        """Return cache metrics and backend status for diagnostics."""


class TTLCache(CacheBackend):
    """In-process TTL cache where every entry expires after `ttl` seconds.

    Default backend when CACHE_BACKEND is unset or set to "memory".
    """

    def __init__(self, max_entries: int = 1000, version: str = "v1"):
        self._max_entries = max_entries
        self._version = version
        self._store: dict[str, tuple[float, str, Any]] = {}
        self._etag_store: dict[str, tuple[str, str, Any]] = {}

    def get(self, key: str) -> Any | None:
        scoped = _scope_key(key, self._version)
        entry = self._store.get(scoped)

        if entry is None:
            return None

        expires_at, entry_version, value = entry
        if entry_version != self._version or expires_at <= time.monotonic():
            del self._store[scoped]
            return None

        return value

    def set(self, key: str, value: Any, ttl: float) -> None:
        if ttl <= 0:
            return

        if len(self._store) >= self._max_entries:
            self._evict()

        scoped = _scope_key(key, self._version)
        self._store[scoped] = (time.monotonic() + ttl, self._version, value)

    def get_etag(self, url: str) -> tuple[str, Any] | None:
        """Get cached ETag and corresponding payload for conditional HTTP requests."""
        scoped = _scope_key(url, self._version)
        entry = self._etag_store.get(scoped)
        if entry is None:
            return None
        entry_version, etag, value = entry
        if entry_version != self._version:
            del self._etag_store[scoped]
            return None
        return etag, value

    def set_etag(self, url: str, etag: str, value: Any) -> None:
        """Store ETag and response payload for conditional caching."""
        if not etag or not url:
            return
        if len(self._etag_store) >= self._max_entries:
            first_key = next(iter(self._etag_store))
            del self._etag_store[first_key]
        scoped = _scope_key(url, self._version)
        self._etag_store[scoped] = (self._version, etag, value)

    def clear(self) -> None:
        self._store.clear()
        self._etag_store.clear()

    def stats(self) -> dict[str, Any]:
        now = time.monotonic()
        active = sum(
            1
            for exp, entry_version, _ in self._store.values()
            if entry_version == self._version and exp > now
        )
        return {
            "backend": "memory",
            "version": self._version,
            "active_entries": active,
            "total_keys": len(self._store),
            "etag_entries": len(self._etag_store),
            "max_entries": self._max_entries,
        }

    def _evict(self) -> None:
        now = time.monotonic()

        for key in [k for k, (exp, _, _) in self._store.items() if exp <= now]:
            del self._store[key]

        if len(self._store) >= self._max_entries:
            oldest = min(self._store, key=lambda k: self._store[k][0])
            del self._store[oldest]


class SQLiteCache(CacheBackend):
    """Persistent file-backed SQLite TTL cache shared across restarts and workers."""

    def __init__(
        self,
        db_path: str | Path,
        *,
        max_entries: int = 1000,
        version: str = "v1",
        etag_ttl: float = 86400.0,
    ):
        self._db_path = str(db_path)
        self._max_entries = max_entries
        self._version = version
        self._etag_ttl = etag_ttl
        self._lock = threading.Lock()

        if self._db_path != ":memory:":
            Path(self._db_path).expanduser().parent.mkdir(parents=True, exist_ok=True)

        self._conn = sqlite3.connect(self._db_path, timeout=5.0, check_same_thread=False)
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            if self._db_path != ":memory:":
                try:
                    self._conn.execute("PRAGMA journal_mode=WAL")
                except sqlite3.Error:
                    pass
            with self._conn:
                self._conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS cache_entries (
                        key TEXT PRIMARY KEY,
                        version TEXT NOT NULL,
                        value_json TEXT NOT NULL,
                        expires_at REAL NOT NULL
                    )
                    """
                )
                self._conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS etag_entries (
                        url TEXT PRIMARY KEY,
                        version TEXT NOT NULL,
                        etag TEXT NOT NULL,
                        value_json TEXT NOT NULL,
                        expires_at REAL NOT NULL
                    )
                    """
                )
                self._conn.execute(
                    "CREATE INDEX IF NOT EXISTS idx_cache_expires ON cache_entries(expires_at)"
                )

    def get(self, key: str) -> Any | None:
        scoped = _scope_key(key, self._version)
        now = time.time()
        with self._lock:
            row = self._conn.execute(
                "SELECT version, value_json, expires_at FROM cache_entries WHERE key = ?",
                (scoped,),
            ).fetchone()
            if row is None:
                return None

            row_version, value_json, expires_at = row
            if row_version != self._version or float(expires_at) <= now:
                with self._conn:
                    self._conn.execute("DELETE FROM cache_entries WHERE key = ?", (scoped,))
                return None

            ok, value = _decode_envelope(value_json, self._version)
            if not ok:
                with self._conn:
                    self._conn.execute("DELETE FROM cache_entries WHERE key = ?", (scoped,))
                return None
            return value

    def set(self, key: str, value: Any, ttl: float) -> None:
        if ttl <= 0:
            return
        scoped = _scope_key(key, self._version)
        encoded = _encode_envelope(value, self._version)
        now = time.time()
        expires_at = now + ttl

        with self._lock, self._conn:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO cache_entries (key, version, value_json, expires_at)
                VALUES (?, ?, ?, ?)
                """,
                (scoped, self._version, encoded, expires_at),
            )
            self._conn.execute("DELETE FROM cache_entries WHERE expires_at <= ?", (now,))
            total_row = self._conn.execute("SELECT COUNT(*) FROM cache_entries").fetchone()
            total = int(total_row[0]) if total_row else 0
            if total > self._max_entries:
                excess = total - self._max_entries
                self._conn.execute(
                    """
                    DELETE FROM cache_entries
                    WHERE key IN (
                        SELECT key FROM cache_entries ORDER BY expires_at ASC LIMIT ?
                    )
                    """,
                    (excess,),
                )

    def get_etag(self, url: str) -> tuple[str, Any] | None:
        scoped = _scope_key(url, self._version)
        now = time.time()
        with self._lock:
            row = self._conn.execute(
                "SELECT version, etag, value_json, expires_at FROM etag_entries WHERE url = ?",
                (scoped,),
            ).fetchone()
            if row is None:
                return None

            row_version, etag, value_json, expires_at = row
            if row_version != self._version or float(expires_at) <= now:
                with self._conn:
                    self._conn.execute("DELETE FROM etag_entries WHERE url = ?", (scoped,))
                return None

            ok, value = _decode_envelope(value_json, self._version)
            if not ok or not etag:
                return None
            return str(etag), value

    def set_etag(self, url: str, etag: str, value: Any) -> None:
        if not etag or not url or self._etag_ttl <= 0:
            return
        scoped = _scope_key(url, self._version)
        encoded = _encode_envelope(value, self._version)
        expires_at = time.time() + self._etag_ttl
        with self._lock, self._conn:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO etag_entries (url, version, etag, value_json, expires_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (scoped, self._version, etag, encoded, expires_at),
            )

    def clear(self) -> None:
        with self._lock, self._conn:
            self._conn.execute("DELETE FROM cache_entries")
            self._conn.execute("DELETE FROM etag_entries")

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def stats(self) -> dict[str, Any]:
        now = time.time()
        with self._lock:
            active_row = self._conn.execute(
                "SELECT COUNT(*) FROM cache_entries WHERE version = ? AND expires_at > ?",
                (self._version, now),
            ).fetchone()
            total_row = self._conn.execute("SELECT COUNT(*) FROM cache_entries").fetchone()
            etag_row = self._conn.execute(
                "SELECT COUNT(*) FROM etag_entries WHERE version = ? AND expires_at > ?",
                (self._version, now),
            ).fetchone()
        return {
            "backend": "sqlite",
            "version": self._version,
            "db_path": self._db_path,
            "active_entries": int(active_row[0]) if active_row else 0,
            "total_keys": int(total_row[0]) if total_row else 0,
            "etag_entries": int(etag_row[0]) if etag_row else 0,
            "max_entries": self._max_entries,
        }


class RedisCache(CacheBackend):
    """Persistent Redis-backed TTL cache shared across workers and restarts."""

    def __init__(
        self,
        url: str | None = None,
        *,
        client: Any | None = None,
        prefix: str = "opensourcemate",
        version: str = "v1",
        etag_ttl: int = 86400,
    ):
        self._prefix = prefix.strip(":") or "opensourcemate"
        self._version = version
        self._etag_ttl = max(1, int(etag_ttl))

        if client is not None:
            self._client = client
        else:
            if not url:
                raise ValueError("CACHE_REDIS_URL is required for Redis cache backend")
            import redis

            self._client = redis.Redis.from_url(
                url,
                decode_responses=True,
                socket_connect_timeout=2.0,
                socket_timeout=2.0,
            )

    def _kv_key(self, key: str) -> str:
        return f"{self._prefix}:{self._version}:kv:{key}"

    def _etag_key(self, url: str) -> str:
        return f"{self._prefix}:{self._version}:etag:{url}"

    def get(self, key: str) -> Any | None:
        raw = self._client.get(self._kv_key(key))
        if raw is None:
            return None
        ok, value = _decode_envelope(raw, self._version)
        return value if ok else None

    def set(self, key: str, value: Any, ttl: float) -> None:
        if ttl <= 0:
            return
        encoded = _encode_envelope(value, self._version)
        redis_key = self._kv_key(key)
        if ttl < 1 and hasattr(self._client, "psetex"):
            self._client.psetex(redis_key, max(1, int(ttl * 1000)), encoded)
        else:
            self._client.setex(redis_key, max(1, int(ttl)), encoded)

    def get_etag(self, url: str) -> tuple[str, Any] | None:
        raw = self._client.get(self._etag_key(url))
        if raw is None:
            return None
        return _decode_etag_envelope(raw, self._version)

    def set_etag(self, url: str, etag: str, value: Any) -> None:
        if not etag or not url:
            return
        encoded = _encode_etag_envelope(etag, value, self._version)
        self._client.setex(self._etag_key(url), self._etag_ttl, encoded)

    def clear(self) -> None:
        pattern = f"{self._prefix}:{self._version}:*"
        keys = list(self._client.scan_iter(match=pattern))
        if keys:
            self._client.delete(*keys)

    def stats(self) -> dict[str, Any]:
        kv_count = len(list(self._client.scan_iter(match=f"{self._prefix}:{self._version}:kv:*")))
        etag_count = len(list(self._client.scan_iter(match=f"{self._prefix}:{self._version}:etag:*")))
        return {
            "backend": "redis",
            "version": self._version,
            "active_entries": kv_count,
            "total_keys": kv_count + etag_count,
            "etag_entries": etag_count,
            "max_entries": 0,
        }


class FallbackCache(CacheBackend):
    """Wraps a persistent CacheBackend and falls back to memory TTLCache on errors."""

    def __init__(self, primary: CacheBackend, fallback: TTLCache | None = None):
        self._primary = primary
        self._fallback = fallback or TTLCache()
        self.fallback_events = 0
        self.last_error: str | None = None

    def _record_fallback(self, operation: str, exc: Exception) -> None:
        self.fallback_events += 1
        self.last_error = f"{operation}: {exc}"
        logger.warning(
            "Cache backend failure during %s; falling back to in-memory cache: %s",
            operation,
            exc,
        )

    def get(self, key: str) -> Any | None:
        try:
            value = self._primary.get(key)
            if value is not None:
                return value
        except Exception as exc:
            self._record_fallback("get", exc)
        return self._fallback.get(key)

    def set(self, key: str, value: Any, ttl: float) -> None:
        if ttl <= 0:
            return
        try:
            self._primary.set(key, value, ttl)
        except Exception as exc:
            self._record_fallback("set", exc)
            self._fallback.set(key, value, ttl)

    def get_etag(self, url: str) -> tuple[str, Any] | None:
        try:
            entry = self._primary.get_etag(url)
            if entry is not None:
                return entry
        except Exception as exc:
            self._record_fallback("get_etag", exc)
        return self._fallback.get_etag(url)

    def set_etag(self, url: str, etag: str, value: Any) -> None:
        if not etag or not url:
            return
        try:
            self._primary.set_etag(url, etag, value)
        except Exception as exc:
            self._record_fallback("set_etag", exc)
            self._fallback.set_etag(url, etag, value)

    def clear(self) -> None:
        try:
            self._primary.clear()
        except Exception as exc:
            self._record_fallback("clear", exc)
        self._fallback.clear()

    def stats(self) -> dict[str, Any]:
        fb_stats = self._fallback.stats()
        try:
            primary_stats = self._primary.stats()
            return {
                **primary_stats,
                "fallback_active": self.fallback_events > 0,
                "fallback_events": self.fallback_events,
                "last_error": self.last_error,
            }
        except Exception as exc:
            self._record_fallback("stats", exc)
            return {
                **fb_stats,
                "backend": "memory_fallback",
                "fallback_active": True,
                "fallback_events": self.fallback_events,
                "last_error": self.last_error,
            }


def build_cache_from_settings(settings: Any | None = None) -> CacheBackend:
    """Construct the configured cache backend, falling back safely to memory on failure."""
    if settings is None:
        from app.config import get_settings

        settings = get_settings()

    backend_name = (getattr(settings, "cache_backend", "memory") or "memory").strip().lower()
    version = str(getattr(settings, "cache_version", "v1") or "v1").strip() or "v1"
    max_entries = int(getattr(settings, "cache_max_entries", 1000) or 1000)
    etag_ttl = float(getattr(settings, "cache_etag_ttl", 86400) or 86400)

    memory_fallback = TTLCache(max_entries=max_entries, version=version)

    if backend_name == "memory":
        return memory_fallback

    if backend_name == "sqlite":
        db_path = getattr(settings, "cache_sqlite_path", ".cache/opensourcemate_cache.db")
        try:
            primary = SQLiteCache(
                db_path=db_path,
                max_entries=max_entries,
                version=version,
                etag_ttl=etag_ttl,
            )
            return FallbackCache(primary=primary, fallback=memory_fallback)
        except Exception as exc:
            logger.warning(
                "Failed to initialize SQLite cache backend (%s); using in-memory fallback: %s",
                db_path,
                exc,
            )
            return memory_fallback

    if backend_name == "redis":
        redis_url = getattr(settings, "cache_redis_url", None)
        try:
            primary = RedisCache(
                url=redis_url,
                version=version,
                etag_ttl=int(etag_ttl),
            )
            primary._client.ping()
            return FallbackCache(primary=primary, fallback=memory_fallback)
        except Exception as exc:
            logger.warning(
                "Failed to initialize Redis cache backend; using in-memory fallback: %s",
                exc,
            )
            return memory_fallback

    logger.warning(
        "Unknown CACHE_BACKEND '%s'; defaulting to in-memory TTLCache.",
        backend_name,
    )
    return memory_fallback


# Shared global cache instance for GitHub responses and ETags
cache: CacheBackend = build_cache_from_settings()
