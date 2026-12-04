import asyncio
import base64
import json
import re
import time
from datetime import UTC, datetime
from typing import Any

import httpx

from app.cache import TTLCache, cache
from app.config import get_settings
from app.services.auth_service import get_current_user_token as get_encrypted_user_token
from app.services.session_service import get_current_user_token
from app.services.metrics_service import get_metrics_collector
from app.utils.logging import get_logger, sanitize_sensitive_data

logger = get_logger("app.services.github")

GITHUB_API_URL = "https://api.github.com"

_client: httpx.AsyncClient | None = None


def resolve_github_url(url: str) -> str:
    """Rewrite the default GitHub API origin when github_api_base_url is overridden."""
    configured_base = get_settings().github_api_base_url.rstrip("/")
    if (
        configured_base
        and configured_base != GITHUB_API_URL
        and url.startswith(GITHUB_API_URL)
    ):
        return f"{configured_base}{url[len(GITHUB_API_URL):]}"
    return url


class GitHubRateLimitError(Exception):
    """Raised when GitHub says we are out of API requests."""

    def __init__(self, reset_at: datetime | None = None):
        self.reset_at = reset_at
        super().__init__("GitHub API rate limit reached")


class GitHubTimeoutError(Exception):
    """Raised when an outgoing GitHub API request times out."""

    def __init__(self, url: str, timeout_seconds: float):
        self.url = url
        self.timeout_seconds = timeout_seconds
        super().__init__(
            f"GitHub API request to {url} timed out after {timeout_seconds} seconds"
        )


class GitHubUpstreamError(Exception):
    """Raised when GitHub returns persistent 5xx server errors after retries."""

    def __init__(self, url: str, status_code: int, message: str = ""):
        self.url = url
        self.status_code = status_code
        self.message = message
        super().__init__(
            f"GitHub API returned {status_code} for {url}: {message}"
        )


def get_client() -> httpx.AsyncClient:
    """Return or initialize the singleton AsyncClient configured with explicit timeouts."""
    global _client

    if _client is None:
        settings = get_settings()
        headers = {"Accept": "application/vnd.github+json"}
        token = settings.github_token

        if token:
            headers["Authorization"] = f"Bearer {token}"

        # Explicit connect, read, write, and pool timeouts
        timeout = httpx.Timeout(
            connect=settings.github_connect_timeout,
            read=settings.github_read_timeout,
            write=settings.github_write_timeout,
            pool=settings.github_pool_timeout,
        )

        _client = httpx.AsyncClient(
            headers=headers,
            timeout=timeout,
            follow_redirects=True,
        )

    return _client


async def close_client() -> None:
    """Close the shared httpx.AsyncClient if initialized."""
    global _client

    if _client is not None:
        await _client.aclose()
        _client = None


def _rate_limit_reset(response: httpx.Response) -> datetime | None:
    reset = response.headers.get("X-RateLimit-Reset")

    if reset and reset.isdigit():
        return datetime.fromtimestamp(int(reset), tz=UTC)

    # Secondary rate limits only send Retry-After (in seconds).
    retry_after = response.headers.get("Retry-After")

    if retry_after and retry_after.isdigit():
        return datetime.fromtimestamp(time.time() + int(retry_after), tz=UTC)

    return None


def _is_rate_limited(response: httpx.Response) -> bool:
    if response.status_code == 429:
        return True

    return (
        response.status_code == 403
        and response.headers.get("X-RateLimit-Remaining") == "0"
    )


async def github_get(
    url: str,
    params: dict | None = None,
    use_etag: bool = True,
) -> httpx.Response:
    """GET a GitHub API url with the shared client, handling timeouts, retries, rate limits, and ETag conditional caching.

    If use_etag=True and an ETag exists for the target resource, sends If-None-Match header.
    When GitHub returns 304 Not Modified, constructs and returns a synthetic 200 response
    from cached data without consuming user or IP rate-limit points.
    Retries transient 5xx errors and network drops with exponential backoff up to configured max retries.
    Raises GitHubRateLimitError when GitHub rate limits are hit.
    Raises GitHubTimeoutError when timeouts occur.
    Raises GitHubUpstreamError when 5xx errors persist.
    """
    settings = get_settings()
    max_retries = max(1, settings.github_max_retries)
    backoff_factor = settings.github_retry_backoff_factor
    client = get_client()
    url = resolve_github_url(url)

    # Build cache key for ETag lookup based on url and params
    param_str = "&".join(f"{k}={v}" for k, v in sorted((params or {}).items()))
    etag_cache_key = f"{url}?{param_str}" if param_str else url

    request_headers: dict[str, str] = {}
    user_token = get_encrypted_user_token() or get_current_user_token()
    if user_token:
        request_headers["Authorization"] = f"Bearer {user_token}"

    cached_etag_entry = cache.get_etag(etag_cache_key) if use_etag else None
    if cached_etag_entry:
        etag_val, cached_body = cached_etag_entry
        request_headers["If-None-Match"] = etag_val


    for attempt in range(1, max_retries + 1):
        call_start = time.perf_counter()
        try:
            logger.debug(
                f"Calling external GitHub API: {url} (attempt {attempt}/{max_retries})",
                extra={
                    "structured_data": {
                        "event": "github_api_call",
                        "url": url,
                        "attempt": attempt,
                        "params": sanitize_sensitive_data(params or {}),
                        "conditional": bool("If-None-Match" in request_headers),
                    }
                },
            )

            response = await client.get(
                url,
                params=params,
                headers=request_headers if request_headers else None,
            )
            call_duration_ms = round((time.perf_counter() - call_start) * 1000, 2)
            remaining_header = response.headers.get("X-RateLimit-Remaining")
            remaining_val = int(remaining_header) if remaining_header and remaining_header.isdigit() else None

            # Log GitHub response summary including duration and rate limit remaining
            logger.info(
                f"GitHub API {response.status_code} on {url} in {call_duration_ms}ms (remaining rate limit: {remaining_header})",
                extra={
                    "structured_data": {
                        "event": "github_api_response",
                        "url": url,
                        "status_code": response.status_code,
                        "duration_ms": call_duration_ms,
                        "rate_limit_remaining": remaining_val,
                    }
                },
            )

            # Record call in metrics collector
            get_metrics_collector().record_github_call(
                duration_ms=call_duration_ms,
                remaining_rate_limit=remaining_val,
            )

            # Handle 304 Not Modified: GitHub rate limit was NOT consumed!
            if response.status_code == 304 and cached_etag_entry:
                logger.info(
                    f"GitHub API 304 Not Modified for {url}; serving cached payload to preserve rate limit",
                    extra={
                        "structured_data": {
                            "event": "github_etag_cache_hit",
                            "url": url,
                            "etag": cached_etag_entry[0],
                        }
                    },
                )
                _, cached_data = cached_etag_entry
                # Return a synthetic 200 response loaded with cached payload
                content_bytes = (
                    json.dumps(cached_data).encode("utf-8")
                    if not isinstance(cached_data, (bytes, str))
                    else (
                        cached_data.encode("utf-8")
                        if isinstance(cached_data, str)
                        else cached_data
                    )
                )
                return httpx.Response(
                    status_code=200,
                    content=content_bytes,
                    headers={
                        "content-type": "application/json",
                        "ETag": cached_etag_entry[0],
                        "X-Cache-Lookup": "HIT_ETAG_304",
                    },
                    request=response.request,
                )

            # Check rate limiting first
            if _is_rate_limited(response):
                get_metrics_collector().record_github_call(
                    duration_ms=call_duration_ms,
                    remaining_rate_limit=0,
                    error_type="rate_limit",
                )
                logger.warning(
                    f"GitHub API rate limit exceeded on {url}",
                    extra={
                        "structured_data": {
                            "event": "github_rate_limited",
                            "status_code": response.status_code,
                            "remaining": response.headers.get("X-RateLimit-Remaining"),
                        }
                    },
                )
                raise GitHubRateLimitError(_rate_limit_reset(response))

            # If request succeeded (200), store ETag if header present
            if response.status_code == 200 and use_etag:
                response_etag = response.headers.get("ETag") or response.headers.get("etag")
                if response_etag:
                    try:
                        parsed_json = response.json()
                        cache.set_etag(etag_cache_key, response_etag, parsed_json)
                    except Exception:
                        pass

            # If 5xx transient error and we have retry attempts left, backoff and retry
            if response.status_code in {500, 502, 503, 504}:
                if attempt < max_retries:
                    delay = backoff_factor * (2 ** (attempt - 1))
                    logger.warning(
                        f"GitHub API transient error {response.status_code} on {url}. Retrying in {delay}s...",
                        extra={
                            "structured_data": {
                                "event": "github_transient_retry",
                                "status_code": response.status_code,
                                "attempt": attempt,
                                "delay": delay,
                            }
                        },
                    )
                    await asyncio.sleep(delay)
                    continue
                else:
                    logger.error(
                        f"GitHub API persistent 5xx error {response.status_code} after {max_retries} attempts on {url}",
                        extra={
                            "structured_data": {
                                "event": "github_persistent_5xx",
                                "status_code": response.status_code,
                                "max_retries": max_retries,
                            }
                        },
                    )
                    get_metrics_collector().record_github_call(
                        duration_ms=round((time.perf_counter() - call_start) * 1000, 2),
                        error_type="upstream_5xx",
                    )
                    raise GitHubUpstreamError(url, response.status_code, response.text)

            return response

        except httpx.TimeoutException as exc:
            logger.warning(
                f"GitHub API timeout on {url} (attempt {attempt}/{max_retries}): {exc}",
                extra={
                    "structured_data": {
                        "event": "github_timeout",
                        "url": url,
                        "attempt": attempt,
                    }
                },
            )
            if attempt < max_retries:
                delay = backoff_factor * (2 ** (attempt - 1))
                await asyncio.sleep(delay)
                continue
            get_metrics_collector().record_github_call(
                duration_ms=round((time.perf_counter() - call_start) * 1000, 2),
                error_type="timeout",
            )
            raise GitHubTimeoutError(url, settings.github_read_timeout) from exc

        except httpx.NetworkError as exc:
            logger.warning(
                f"GitHub API network error on {url} (attempt {attempt}/{max_retries}): {exc}",
                extra={
                    "structured_data": {
                        "event": "github_network_error",
                        "url": url,
                        "attempt": attempt,
                    }
                },
            )
            if attempt < max_retries:
                delay = backoff_factor * (2 ** (attempt - 1))
                await asyncio.sleep(delay)
                continue
            raise

    raise GitHubUpstreamError(url, 500, "Maximum retries exceeded")


async def get_github_user(username: str, refresh: bool = False):
    key = f"github:user:{username.lower()}"
    if not refresh:
        cached = cache.get(key)
        if cached is not None:
            return cached

    response = await github_get(f"{GITHUB_API_URL}/users/{username}")

    if response.status_code == 404:
        return None

    if response.status_code in (301, 302, 307, 308):
        new_url = response.headers.get("Location", "")
        new_username = new_url.rstrip("/").split("/")[-1] if new_url else ""
        from app.exceptions import RenamedAccountError
        raise RenamedAccountError(old_username=username, new_username=new_username or "unknown")

    response.raise_for_status()

    user = response.json()

    # Check for organization account (Issue #261)
    if user.get("type") == "Organization":
        from app.exceptions import OrganizationAccountError
        raise OrganizationAccountError(username=user.get("login", username))

    # Check for suspended account status
    if user.get("suspended_at") is not None or user.get("user_view_type") == "suspended":
        from app.exceptions import SuspendedAccountError
        raise SuspendedAccountError(username=user.get("login", username))

    # Detect redirect/rename if login casing or handle completely changed
    if user.get("login") and user.get("login").lower() != username.lower():
        from app.exceptions import RenamedAccountError
        raise RenamedAccountError(old_username=username, new_username=user.get("login"))

    cache.set(key, user, get_settings().github_cache_ttl)

    return user


LINK_HEADER_PATTERN = re.compile(r'<([^>]+)>;\s*rel="([^"]+)"')


def parse_github_link_header(link_header: str | None) -> dict[str, str]:
    """Parse RFC 5988 Link headers into a dict mapping relation names to URLs.

    Example input:
        '<https://api.github.com/users/foo/repos?page=2&per_page=100>; rel="next", '
        '<https://api.github.com/users/foo/repos?page=4&per_page=100>; rel="last"'
    Returns:
        {"next": "https://...", "last": "https://..."}
    """
    if not link_header:
        return {}

    links: dict[str, str] = {}
    for match in LINK_HEADER_PATTERN.finditer(link_header):
        url, rel = match.groups()
        links[rel.strip().lower()] = url.strip()

    return links


MAX_REPOSITORY_PAGES = 3
REPOS_PER_PAGE = 100
MAX_REPOSITORIES_CAP = 300


async def get_user_repositories(
    username: str,
    max_pages: int | None = None,
    per_page: int | None = None,
    max_cap: int | None = None,
    refresh: bool = False,
) -> list[dict] | None:
    """Fetch public repositories for a user, following pagination up to a sensible cap.

    Follows GitHub RFC 5988 Link headers and supports per_page navigation up to
    max_pages / max_cap (Issue #129). Integrates seamlessly with rate-limit
    detection (Issue #14), TTL cache, and cache refresh bypass (Issue #132).
    """
    key = f"github:repos:{username.lower()}"
    if not refresh:
        cached = cache.get(key)
        if cached is not None:
            return cached

    settings = get_settings()
    effective_max_pages = (
        max_pages
        if max_pages is not None
        else getattr(settings, "github_max_repo_pages", MAX_REPOSITORY_PAGES)
    )
    effective_per_page = (
        per_page
        if per_page is not None
        else getattr(settings, "github_repos_per_page", REPOS_PER_PAGE)
    )
    effective_cap = (
        max_cap
        if max_cap is not None
        else getattr(settings, "github_max_repos_cap", MAX_REPOSITORIES_CAP)
    )

    repositories: list[dict] = []
    next_url: str | None = f"{GITHUB_API_URL}/users/{username}/repos"
    params: dict | None = {
        "per_page": effective_per_page,
        "sort": "updated",
        "page": 1,
    }
    pages_fetched = 0

    while next_url and pages_fetched < effective_max_pages:
        response = await github_get(next_url, params=params)

        if response.status_code == 404:
            return None

        response.raise_for_status()

        page_repos = response.json()
        if not isinstance(page_repos, list):
            break

        repositories.extend(page_repos)
        pages_fetched += 1

        # Check if we have hit or exceeded the sensible upper bound cap
        if len(repositories) >= effective_cap:
            repositories = repositories[:effective_cap]
            break

        # If this page returned fewer than requested items, we reached the end
        if len(page_repos) < effective_per_page:
            break

        # Parse Link header to follow the next page
        link_header = response.headers.get("Link") or response.headers.get("link")
        links = parse_github_link_header(link_header)

        if "next" in links:
            next_url = links["next"]
            params = None
        elif pages_fetched < effective_max_pages:
            # Fallback if Link header was omitted (e.g. lightweight mocks)
            next_url = f"{GITHUB_API_URL}/users/{username}/repos"
            params = {
                "per_page": effective_per_page,
                "sort": "updated",
                "page": pages_fetched + 1,
            }
        else:
            next_url = None

    cache.set(key, repositories, settings.github_cache_ttl)

    return repositories


MAX_DETAIL_REPOSITORIES = 5
MANIFEST_FILES = ("package.json", "requirements.txt", "pyproject.toml")


def _dependencies_from_manifest(filename: str, text: str) -> list[str]:
    if filename == "package.json":
        try:
            data = json.loads(text)
        except ValueError:
            return []

        if not isinstance(data, dict):
            return []

        names: list[str] = []
        for section in ("dependencies", "devDependencies"):
            values = data.get(section)
            if isinstance(values, dict):
                names.extend(values)
        return names

    if filename == "requirements.txt":
        req_names: list[str] = []
        for line in text.splitlines():
            line = line.split("#", 1)[0].strip()
            match = re.match(r"[A-Za-z0-9_.-]+", line)
            if match:
                req_names.append(match.group(0))
        return req_names

    # pyproject.toml: take the leading package name of every quoted requirement string.
    return re.findall(r"""["']([A-Za-z0-9_.-]+)\s*(?:[<>=!~\[;,]|["'])""", text)


async def _fetch_manifest(full_name: str, filename: str) -> list[str]:
    response = await github_get(
        f"{GITHUB_API_URL}/repos/{full_name}/contents/{filename}"
    )

    if response.status_code != 200:
        return []

    content = response.json().get("content")
    if not content:
        return []

    try:
        text = base64.b64decode(content).decode("utf-8", errors="ignore")
    except ValueError:
        return []

    return _dependencies_from_manifest(filename, text)


async def _fetch_repo_details(full_name: str, refresh: bool = False) -> dict:
    key = f"github:repo-details:{full_name.lower()}"
    if not refresh:
        cached = cache.get(key)
        if cached is not None:
            return cached

    details: dict[str, Any] = {"languages": {}, "dependencies": []}

    try:
        response = await github_get(f"{GITHUB_API_URL}/repos/{full_name}/languages")
        if response.status_code == 200 and isinstance(response.json(), dict):
            details["languages"] = response.json()
    except (GitHubUpstreamError, GitHubTimeoutError, httpx.HTTPError, ValueError):
        pass

    dependencies_list: list[str] = details["dependencies"]
    for filename in MANIFEST_FILES:
        try:
            dependencies_list.extend(await _fetch_manifest(full_name, filename))
        except (GitHubUpstreamError, GitHubTimeoutError, httpx.HTTPError, ValueError):
            # One file that will not load should not lose the rest.
            continue

    cache.set(key, details, get_settings().github_cache_ttl)

    return details


async def get_repository_details(
    repositories: list[dict],
    limit: int = MAX_DETAIL_REPOSITORIES,
    refresh: bool = False,
    concurrency_limit: int | None = None,
) -> dict[str, dict]:
    """Languages and dependencies for the most recently updated non-fork repos.

    Fetches repositories in parallel bounded by an asyncio.Semaphore concurrency limit
    to reduce overall latency while preventing GitHub secondary rate limiting.
    Only `limit` repos are looked at so a large profile stays inside the GitHub
    rate limit. Anything that fails is skipped; the skill list then falls back to
    the main language and topics for that repo.
    """
    candidates = [r for r in repositories if not r.get("fork") and r.get("full_name")]
    candidates.sort(key=lambda r: r.get("updated_at") or "", reverse=True)
    target_repos = candidates[:limit]

    if not target_repos:
        return {}

    settings = get_settings()
    max_concurrency = max(
        1,
        concurrency_limit
        if concurrency_limit is not None
        else getattr(settings, "github_concurrency_limit", 5),
    )
    semaphore = asyncio.Semaphore(max_concurrency)

    async def _fetch_with_semaphore(repo: dict) -> tuple[str, dict | None]:
        full_name = repo["full_name"]
        async with semaphore:
            try:
                repo_details = await _fetch_repo_details(full_name, refresh=refresh)
                return full_name, repo_details
            except (GitHubRateLimitError, httpx.HTTPError, Exception) as exc:
                logger.warning(
                    f"Failed to fetch repository details for {full_name}: {exc}",
                    extra={
                        "structured_data": {
                            "event": "repo_detail_fetch_failed",
                            "repo": full_name,
                            "error": str(exc),
                        }
                    },
                )
                return full_name, None

    tasks = [_fetch_with_semaphore(repo) for repo in target_repos]
    results = await asyncio.gather(*tasks, return_exceptions=False)

    details: dict[str, dict] = {}
    for full_name, repo_details in results:
        if repo_details is not None:
            details[full_name] = repo_details

    return details


async def get_repository_info(full_name: str, refresh: bool = False) -> dict[str, Any] | None:
    """Fetch repository metadata from GitHub API or in-memory cache.

    Returns repository metadata dict including 'archived', 'pushed_at', 'updated_at', etc.
    Returns None if repository is not found or fails to load.
    """
    clean_name = (full_name or "").strip().strip("/")
    if not clean_name or "/" not in clean_name:
        return None

    key = f"github:repo-info:{clean_name.lower()}"
    if not refresh:
        cached = cache.get(key)
        if cached is not None:
            return cached

    try:
        response = await github_get(f"{GITHUB_API_URL}/repos/{clean_name}")
        if response.status_code == 404:
            return None
        response.raise_for_status()
        data = response.json()
        if isinstance(data, dict):
            cache.set(key, data, get_settings().github_cache_ttl)
            return data
    except (GitHubRateLimitError, GitHubTimeoutError, GitHubUpstreamError, httpx.HTTPError, ValueError):
        pass

    return None


async def get_github_diagnostics() -> dict:
    """Check GitHub API reachability, auth token presence, and quota status."""
    settings = get_settings()
    token = settings.github_token
    token_configured = bool(token)
    token_preview = None
    if token:
        clean = token.strip()
        token_preview = f"{clean[:4]}****" if len(clean) >= 4 else "****"

    client = get_client()
    start_time = time.perf_counter()

    try:
        response = await client.get(resolve_github_url(f"{GITHUB_API_URL}/rate_limit"))
        latency_ms = round((time.perf_counter() - start_time) * 1000, 2)

        if response.status_code == 200:
            data = response.json()
            resources = data.get("resources", {})
            core = resources.get("core", {})
            search = resources.get("search", {})

            def _format_reset(ts: int | None) -> str | None:
                if not ts:
                    return None
                return datetime.fromtimestamp(ts, tz=UTC).isoformat()

            return {
                "reachable": True,
                "latency_ms": latency_ms,
                "token_configured": token_configured,
                "token_preview": token_preview,
                "rate_limit": {
                    "core": {
                        "limit": core.get("limit"),
                        "remaining": core.get("remaining"),
                        "reset_at": _format_reset(core.get("reset")),
                    },
                    "search": {
                        "limit": search.get("limit"),
                        "remaining": search.get("remaining"),
                        "reset_at": _format_reset(search.get("reset")),
                    },
                },
            }

        return {
            "reachable": False,
            "status_code": response.status_code,
            "latency_ms": latency_ms,
            "token_configured": token_configured,
            "token_preview": token_preview,
            "rate_limit": None,
        }

    except Exception as exc:
        latency_ms = round((time.perf_counter() - start_time) * 1000, 2)
        return {
            "reachable": False,
            "latency_ms": latency_ms,
            "token_configured": token_configured,
            "token_preview": token_preview,
            "error": str(exc),
            "rate_limit": None,
        }



async def fetch_merged_external_pull_requests(
    username: str, limit: int = 10, bypass_cache: bool = False
) -> dict:
    """
    Counts merged pull requests authored by the user in repositories they do not own,
    and returns repository breakdown statistics (Issue #192).
    Respects rate limits and response caching.
    """
    clean_user = username.strip().lstrip("@")
    cache_key = f"merged_prs_external:{clean_user.lower()}:{limit}"

    if not bypass_cache:
        cached = cache.get(cache_key)
        if cached:
            return cached

    client = get_client()
    query = f"is:pr is:merged author:{clean_user} -user:{clean_user}"
    url = f"{GITHUB_API_URL}/search/issues"
    params: dict[str, Any] = {
        "q": query,
        "per_page": min(limit, 100),
        "sort": "updated",
        "order": "desc",
    }

    from app.services.auth_service import get_current_user_token
    user_token = get_current_user_token()
    req_headers = {"Authorization": f"Bearer {user_token}"} if user_token else None

    try:
        response = await client.get(url, params=params, headers=req_headers)
    except httpx.RequestError as exc:
        logger.error(
            "Failed network call fetching merged PRs for %s: %s", clean_user, exc
        )
        raise

    if response.status_code in (403, 429):
        reset_ts = response.headers.get("x-ratelimit-reset")
        reset_dt = (
            datetime.fromtimestamp(int(reset_ts), tz=UTC) if reset_ts else None
        )
        raise GitHubRateLimitError(reset_at=reset_dt)

    if response.status_code == 422:
        return {
            "username": clean_user,
            "total_merged_prs": 0,
            "repositories_count": 0,
            "top_repositories": [],
            "recent_prs": [],
            "first_contribution_date": None,
            "contributor_tier": "newcomer",
        }

    response.raise_for_status()
    data = response.json()
    total_count = data.get("total_count", 0)
    items = data.get("items", [])

    repo_counts: dict[str, int] = {}
    recent_prs = []
    first_date: str | None = None

    for item in items:
        repo_url = item.get("repository_url", "")
        # Extract owner/repo name
        parts = repo_url.rstrip("/").split("/")
        repo_name = f"{parts[-2]}/{parts[-1]}" if len(parts) >= 2 else "external/repo"

        repo_counts[repo_name] = repo_counts.get(repo_name, 0) + 1
        item_created = item.get("created_at")
        item_closed = item.get("closed_at")
        contrib_date = item_closed or item_created
        if contrib_date:
            if first_date is None or contrib_date < first_date:
                first_date = contrib_date

        recent_prs.append(
            {
                "id": item.get("id"),
                "title": item.get("title"),
                "html_url": item.get("html_url"),
                "repository": repo_name,
                "created_at": item_created,
                "closed_at": item_closed,
            }
        )

    repo_items: list[dict[str, Any]] = [
        {"repository": r, "count": c} for r, c in repo_counts.items()
    ]
    sorted_repos = sorted(
        repo_items,
        key=lambda x: int(str(x["count"])),
        reverse=True,
    )

    # Determine contributor tier: newcomer vs experienced contributor (Issue #436)
    contributor_tier = "experienced" if total_count >= 3 else "newcomer"

    result = {
        "username": clean_user,
        "total_merged_prs": total_count,
        "repositories_count": len(repo_counts),
        "top_repositories": sorted_repos[:10],
        "recent_prs": recent_prs[:5],
        "first_contribution_date": first_date,
        "contributor_tier": contributor_tier,
    }

    cache.set(cache_key, result, ttl=900)
    return result


async def get_single_repository_details(
    owner: str,
    repo: str,
    refresh: bool = False,
) -> dict[str, Any] | None:
    """Fetch and cache detailed metadata for a single repository (Issue #444).

    Retrieves description, stars, main languages, last commit date, open issue count,
    and CONTRIBUTING guide link when present. Uses TTL caching and GitHub ETag
    conditional requests to respect rate limits.
    """
    full_name = f"{owner.strip()}/{repo.strip()}"
    cache_key = f"github:repo-summary:{full_name.lower()}"

    if not refresh:
        cached = cache.get(cache_key)
        if cached is not None:
            return {**cached, "cached": True}

    repo_coro = github_get(f"{GITHUB_API_URL}/repos/{full_name}")
    langs_coro = github_get(f"{GITHUB_API_URL}/repos/{full_name}/languages")
    commits_coro = github_get(
        f"{GITHUB_API_URL}/repos/{full_name}/commits",
        params={"per_page": 1},
    )
    community_coro = github_get(f"{GITHUB_API_URL}/repos/{full_name}/community/profile")

    repo_res, langs_res, commits_res, community_res = await asyncio.gather(
        repo_coro,
        langs_coro,
        commits_coro,
        community_coro,
        return_exceptions=True,
    )

    if isinstance(repo_res, BaseException):
        raise repo_res

    if repo_res.status_code == 404:
        return None

    if repo_res.status_code >= 400:
        raise GitHubUpstreamError(
            f"{GITHUB_API_URL}/repos/{full_name}",
            repo_res.status_code,
            repo_res.text[:200],
        )

    repo_data = repo_res.json()

    # Parse main languages sorted by bytes descending
    languages: list[str] = []
    language_breakdown: list[dict[str, Any]] = []
    if not isinstance(langs_res, BaseException) and langs_res.status_code == 200:
        langs_json = langs_res.json()
        if isinstance(langs_json, dict) and langs_json:
            total_bytes = sum(v for v in langs_json.values() if isinstance(v, (int, float)) and v > 0)
            sorted_langs = sorted(
                ((k, v) for k, v in langs_json.items() if isinstance(v, (int, float)) and v > 0),
                key=lambda item: item[1],
                reverse=True,
            )
            languages = [name for name, _ in sorted_langs]
            if total_bytes > 0:
                language_breakdown = [
                    {
                        "name": name,
                        "percentage": round((byte_count / total_bytes) * 100, 1),
                    }
                    for name, byte_count in sorted_langs[:6]
                ]

    if not languages and repo_data.get("language"):
        languages = [repo_data["language"]]
        language_breakdown = [{"name": repo_data["language"], "percentage": 100.0}]

    # Parse last commit date
    last_commit_date: str | None = None
    if not isinstance(commits_res, BaseException) and commits_res.status_code == 200:
        commits_json = commits_res.json()
        if isinstance(commits_json, list) and len(commits_json) > 0:
            commit_obj = commits_json[0].get("commit", {})
            last_commit_date = (
                commit_obj.get("committer", {}).get("date")
                or commit_obj.get("author", {}).get("date")
            )
    if not last_commit_date:
        last_commit_date = repo_data.get("pushed_at") or repo_data.get("updated_at")

    # Parse CONTRIBUTING guide URL from community profile
    contributing_url: str | None = None
    if not isinstance(community_res, BaseException) and community_res.status_code == 200:
        community_json = community_res.json()
        files = community_json.get("files", {}) if isinstance(community_json, dict) else {}
        contributing_info = files.get("contributing") if isinstance(files, dict) else None
        if isinstance(contributing_info, dict):
            contributing_url = contributing_info.get("html_url") or contributing_info.get("url")

    license_obj = repo_data.get("license")
    license_name: str | None = None
    if isinstance(license_obj, dict):
        spdx = license_obj.get("spdx_id")
        license_name = spdx if spdx and spdx != "NOASSERTION" else license_obj.get("name")

    result: dict[str, Any] = {
        "repository": repo_data.get("full_name") or full_name,
        "owner": (repo_data.get("owner") or {}).get("login") or owner.strip(),
        "name": repo_data.get("name") or repo.strip(),
        "description": repo_data.get("description"),
        "url": repo_data.get("html_url") or f"https://github.com/{full_name}",
        "stars": repo_data.get("stargazers_count", 0),
        "forks": repo_data.get("forks_count", 0),
        "open_issues_count": repo_data.get("open_issues_count", 0),
        "languages": languages,
        "language_breakdown": language_breakdown,
        "last_commit_date": last_commit_date,
        "contributing_url": contributing_url,
        "default_branch": repo_data.get("default_branch"),
        "license": license_name,
        "topics": repo_data.get("topics") or [],
        "cached": False,
    }

    cache.set(cache_key, result, get_settings().github_cache_ttl)
    return result
