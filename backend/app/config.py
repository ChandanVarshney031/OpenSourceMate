import json
from functools import lru_cache
from typing import Any

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables with dev/prod separation."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # -------------------------------------------------------------------------
    # Core Environment & Security
    # -------------------------------------------------------------------------
    environment: str = "development"
    debug: bool | None = None
    # Resolve with the environment: production docs require an explicit opt-in.
    api_docs_enabled: bool | None = None
    secret_key: str = "dev-insecure-secret-key-change-in-production"

    # -------------------------------------------------------------------------
    # Network, Hosts & CORS
    # -------------------------------------------------------------------------
    allowed_hosts: list[str] = ["*"]
    frontend_url: str | None = None
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://open-source-mate-tawny.vercel.app",
    ]
    cors_allow_credentials: bool = False
    cors_allow_methods: list[str] = ["*"]
    cors_allow_headers: list[str] = ["*"]

    # -------------------------------------------------------------------------
    # Security Headers (Issue #262)
    # -------------------------------------------------------------------------
    security_headers_enabled: bool = True
    # HSTS max-age in seconds. Defaults to one year in production and 0 (off) elsewhere.
    security_hsts_seconds: int | None = None
    security_hsts_include_subdomains: bool = False
    security_hsts_preload: bool = False
    security_referrer_policy: str = "no-referrer"

    # -------------------------------------------------------------------------
    # GitHub Integration
    # -------------------------------------------------------------------------
    # Optional. Raises GitHub rate limit from 60 to 5,000 requests/hour.
    github_token: str | None = None
    # Optional base URL override for local mocked GitHub API load/integration testing.
    github_api_base_url: str = "https://api.github.com"

    # Optional GitHub OAuth Sign-In (Issues #437 and #482)
    github_oauth_client_id: str | None = None
    github_oauth_client_secret: str | None = None
    github_oauth_redirect_uri: str = "http://localhost:8000/api/auth/github/callback"
    frontend_url: str = "http://localhost:3000"
    oauth_session_ttl_seconds: int = 86400
    # GitHub OAuth configuration for optional read-only user sign-in (Issue #482)
    github_client_id: str | None = None
    github_client_secret: str | None = None
    oauth_redirect_uri: str | None = "http://localhost:8000/api/auth/callback"
    oauth_session_max_age_seconds: int = 86400

    # How long (in seconds) GitHub responses are cached. 0 to disable.
    github_cache_ttl: int = 300

    # Persistent Cache Backend Configuration (Issue #525)
    # Supported values: "memory" (default), "sqlite", "redis".
    cache_backend: str = "memory"
    # Schema/format version key included in every stored entry so stale formats are ignored.
    cache_version: str = "v1"
    # SQLite database path when cache_backend="sqlite".
    cache_sqlite_path: str = ".cache/opensourcemate_cache.db"
    # Redis connection URL when cache_backend="redis" (e.g. redis://localhost:6379/0).
    cache_redis_url: str | None = None
    # Maximum entries retained in memory/SQLite and fallback caches.
    cache_max_entries: int = 1000
    # TTL in seconds for stored HTTP ETag conditional entries in persistent backends.
    cache_etag_ttl: int = 86400

    # GitHub repository pagination configuration (Issue #129)
    # Maximum number of repository pages to fetch per user analysis.
    github_max_repo_pages: int = 3

    # Concurrency limit for parallel repository details & manifest fetching (Issue #337)
    github_concurrency_limit: int = 5

    # Items per page requested from GitHub API (maximum allowed by GitHub is 100).
    github_repos_per_page: int = 100

    # Sensible upper bound on the total number of repositories analyzed per profile.
    github_max_repos_cap: int = 300

    # GitHub HTTP client resilience configuration (Issue #196)
    # Explicit connection and read timeouts in seconds for outgoing GitHub API calls.
    github_connect_timeout: float = 5.0
    github_read_timeout: float = 10.0
    github_write_timeout: float = 10.0
    github_pool_timeout: float = 5.0
    # Maximum number of retry attempts on transient network failures or 5xx server errors.
    github_max_retries: int = 3
    # Exponential backoff factor (in seconds) between retries.
    github_retry_backoff_factor: float = 0.5

    # -------------------------------------------------------------------------
    # API Rate Limiting Configuration (Issue #197)
    # -------------------------------------------------------------------------
    api_rate_limit_enabled: bool = True
    api_rate_limit_per_minute: int = 60
    api_rate_limit_burst: int = 25
    api_analyze_rate_limit_per_minute: int = 30
    api_analyze_rate_limit_burst: int = 15

    # -------------------------------------------------------------------------
    # Issue Filtering Configuration (Issue #25 extension)
    # -------------------------------------------------------------------------
    # Skip issues that already have one or more assignees assigned
    issue_filter_skip_assigned: bool = True
    # Skip issues belonging to archived repositories
    issue_filter_skip_archived: bool = True
    # Maximum days of repository inactivity allowed before issues are skipped (0 to disable)
    issue_filter_max_repo_inactive_days: int = 90
    # Optional path to JSON configuration file overriding filter thresholds
    issue_filter_config_path: str = "data/issue_filters.json"

    # -------------------------------------------------------------------------
    # AI Analysis Configuration
    # -------------------------------------------------------------------------
    ai_api_key: str | None = None
    ai_model: str = "gpt-4o-mini"

    # -------------------------------------------------------------------------
    # Logging & Metrics Configuration (Issue #452)
    # -------------------------------------------------------------------------
    log_level: str = "INFO"
    log_json_format: bool = True
    metrics_enabled: bool = False

    # -------------------------------------------------------------------------
    # Validators
    # -------------------------------------------------------------------------
    @field_validator("log_level", mode="before")
    @classmethod
    def parse_log_level(cls, value: Any) -> str:
        """Parse, validate, and normalize configured log level from LOG_LEVEL env var."""
        if isinstance(value, str):
            clean = value.strip().upper()
            if clean == "WARN":
                return "WARNING"
            if clean in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
                return clean
        return "INFO"

    @field_validator(
        "allowed_hosts",
        "cors_origins",
        "cors_allow_methods",
        "cors_allow_headers",
        mode="before",
    )
    @classmethod
    def parse_list_or_csv(cls, value: Any) -> list[str]:
        """Support comma-separated strings, JSON arrays, and native lists."""
        if isinstance(value, str):
            clean = value.strip()
            if not clean:
                return []
            if clean.startswith("[") and clean.endswith("]"):
                try:
                    parsed = json.loads(clean)
                    if isinstance(parsed, list):
                        return [
                            str(item).strip() for item in parsed if str(item).strip()
                        ]
                except json.JSONDecodeError:
                    pass
            return [item.strip() for item in clean.split(",") if item.strip()]
        if isinstance(value, (list, tuple, set)):
            return [str(item).strip() for item in value if str(item).strip()]
        return value

    @model_validator(mode="after")
    def validate_dev_prod_rules(self) -> "Settings":
        """Enforce strict production invariants and sane development defaults."""
        env_norm = (self.environment or "development").strip().lower()
        is_prod = env_norm in ("production", "prod")

        # Automatically include configured frontend_url in CORS origins
        if self.frontend_url:
            clean_origin = self.frontend_url.strip().rstrip("/")
            if clean_origin and clean_origin not in self.cors_origins:
                self.cors_origins.append(clean_origin)

        # 1. Resolve debug default based on environment if not explicitly set
        if self.debug is None:
            self.debug = False if is_prod else True

        if self.api_docs_enabled is None:
            self.api_docs_enabled = not is_prod

        # Resolve the HSTS default: on for production, off for local HTTP development
        if self.security_hsts_seconds is None:
            self.security_hsts_seconds = 31536000 if is_prod else 0
        if self.security_hsts_seconds < 0:
            raise ValueError(
                "SECURITY_HSTS_SECONDS must be 0 or a positive number of seconds."
            )

        # 2. Strict production enforcement
        if is_prod:
            # Debug must not be True in production
            if self.debug is True:
                raise ValueError("DEBUG must be set to False in production mode.")

            # SECRET_KEY must be provided, non-default, and sufficiently long
            insecure_defaults = {
                "",
                "dev-insecure-secret-key-change-in-production",
                "changeme",
                "secret",
                "secret_key",
                "insecure",
            }
            raw_key = (self.secret_key or "").strip()
            if not raw_key or raw_key.lower() in insecure_defaults or len(raw_key) < 16:
                raise ValueError(
                    "SECRET_KEY must be set to a secure, unique string (minimum 16 characters) in production mode."
                )

        return self

    # -------------------------------------------------------------------------
    # Helper Properties
    # -------------------------------------------------------------------------
    @property
    def is_production(self) -> bool:
        return (self.environment or "").strip().lower() in ("production", "prod")

    @property
    def is_development(self) -> bool:
        return (self.environment or "").strip().lower() in ("development", "dev")

    @property
    def is_testing(self) -> bool:
        return (self.environment or "").strip().lower() in ("testing", "test")


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings singleton."""
    return Settings()
