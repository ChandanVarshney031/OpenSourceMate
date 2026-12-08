import asyncio
from datetime import UTC, datetime
from typing import Any

import httpx

from app.cache import cache
from app.config import get_settings
from app.services.github_service import (
    GITHUB_API_URL,
    GitHubRateLimitError,
    github_get,
)
from app.services.issue_service import search_github_issues
from app.services.matching_service import (
    _issue_term_counts,
    _skill_entries,
    categorize_issue_freshness,
)
from app.utils.logging import get_logger

logger = get_logger("app.services.repo_recommendation")


def _parse_iso_timestamp(value: str | None) -> float:
    """Convert an ISO-8601 timestamp string to epoch seconds for deterministic sorting."""
    if not value or not isinstance(value, str):
        return 0.0
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        return dt.timestamp()
    except (ValueError, TypeError):
        return 0.0


async def get_repository_metadata(
    full_name: str,
    refresh: bool = False,
) -> dict[str, Any] | None:
    """Fetch repository metadata from GitHub, reusing TTL cache and ETag responses."""
    clean_name = (full_name or "").strip()
    if not clean_name or "/" not in clean_name:
        return None

    cache_key = f"github:repo-metadata:{clean_name.lower()}"
    if not refresh:
        cached = cache.get(cache_key)
        if cached is not None:
            return cached

    try:
        response = await github_get(f"{GITHUB_API_URL}/repos/{clean_name}")
        if response.status_code != 200:
            return None
        data = response.json()
        if not isinstance(data, dict):
            return None

        metadata: dict[str, Any] = {
            "full_name": data.get("full_name") or clean_name,
            "html_url": data.get("html_url") or f"https://github.com/{clean_name}",
            "description": data.get("description"),
            "language": data.get("language"),
            "archived": bool(data.get("archived", False)),
            "pushed_at": data.get("pushed_at"),
            "updated_at": data.get("updated_at"),
            "stargazers_count": data.get("stargazers_count", 0),
            "open_issues_count": data.get("open_issues_count", 0),
            "topics": data.get("topics", []),
        }
        cache.set(cache_key, metadata, get_settings().github_cache_ttl)
        return metadata
    except GitHubRateLimitError:
        raise
    except (httpx.HTTPError, ValueError, Exception) as exc:
        logger.warning(
            f"Failed to fetch repository metadata for {clean_name}: {exc}",
            extra={
                "structured_data": {
                    "event": "repo_metadata_fetch_failed",
                    "repo": clean_name,
                    "error": str(exc),
                }
            },
        )
        return None


async def search_cached_issues(
    language: str | None = None,
    label: str | None = None,
    per_page: int = 10,
    refresh: bool = False,
) -> dict[str, Any]:
    """Search GitHub issues while caching responses in TTL cache to stay within API limits."""
    cache_key = f"github:issue-search:{(language or '').lower()}:{(label or '').lower()}:{per_page}"
    if not refresh:
        cached = cache.get(cache_key)
        if cached is not None:
            return cached

    result = await search_github_issues(
        language=language,
        label=label,
        per_page=per_page,
    )
    cache.set(cache_key, result, get_settings().github_cache_ttl)
    return result


async def fetch_metadata_for_repositories(
    repo_names: list[str],
    refresh: bool = False,
    concurrency_limit: int = 5,
) -> dict[str, dict[str, Any]]:
    """Concurrently fetch cached/ETag repository metadata bounded by a semaphore."""
    unique_names = sorted({name.strip() for name in repo_names if name and "/" in name})
    if not unique_names:
        return {}

    semaphore = asyncio.Semaphore(max(1, concurrency_limit))

    async def _fetch_one(name: str) -> tuple[str, dict[str, Any] | None]:
        async with semaphore:
            meta = await get_repository_metadata(name, refresh=refresh)
            return name, meta

    results = await asyncio.gather(*(_fetch_one(name) for name in unique_names))
    return {name: meta for name, meta in results if meta is not None}


def rank_repositories(
    issues: list[dict[str, Any]],
    user_skills: list[Any],
    repo_metadata_map: dict[str, dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Group open issues by repository, filter out archived repos, and rank deterministically.

    Ranking factors:
    1. Overlap between user's skills and repository language/topics/issues (weighted).
    2. Primary language match bonus when the repository's primary language is in user skills.
    3. Number of open `good first issue` items (capped bonus).
    4. Recent repository activity (pushed_at / updated_at).
    Tie-breakers: overlap_score desc -> good_first_issue_count desc -> last_activity desc -> repository name asc.
    """
    skills = _skill_entries(user_skills)
    if not issues or not skills:
        return []

    meta_lookup: dict[str, dict[str, Any]] = {}
    if repo_metadata_map:
        for k, v in repo_metadata_map.items():
            if v is not None:
                meta_lookup[k.lower()] = v

    grouped: dict[str, dict[str, Any]] = {}

    for issue in issues:
        repo_name = (issue.get("repository") or "").strip()
        if not repo_name:
            continue

        # Skip if issue is closed
        state = (issue.get("state") or "open").lower()
        if state != "open":
            continue

        repo_key = repo_name.lower()
        meta = meta_lookup.get(repo_key, {})

        # Acceptance Criterion: Archived repositories are never shown
        if (
            meta.get("archived") is True
            or meta.get("is_archived") is True
            or issue.get("archived") is True
            or issue.get("repo_archived") is True
        ):
            continue

        if repo_key not in grouped:
            grouped[repo_key] = {
                "repository": meta.get("full_name") or repo_name,
                "meta": meta,
                "issues": [],
                "seen_issue_ids": set(),
            }

        issue_id = issue.get("id")
        if issue_id is not None and issue_id in grouped[repo_key]["seen_issue_ids"]:
            continue
        if issue_id is not None:
            grouped[repo_key]["seen_issue_ids"].add(issue_id)

        grouped[repo_key]["issues"].append(issue)

    recommendations: list[dict[str, Any]] = []
    skill_names = set(skills.keys())

    for entry in grouped.values():
        repo_name = entry["repository"]
        meta = entry["meta"]
        repo_issues = entry["issues"]

        # Determine primary language
        primary_language = meta.get("language")
        if not primary_language:
            lang_counts: dict[str, int] = {}
            for iss in repo_issues:
                lang = iss.get("language")
                if lang:
                    lang_counts[lang] = lang_counts.get(lang, 0) + 1
            if lang_counts:
                primary_language = sorted(
                    lang_counts.items(), key=lambda x: (-x[1], x[0].lower())
                )[0][0]

        # Collect matched skills across primary language, topics, and issues
        matched_skills_set: set[str] = set()

        if primary_language and primary_language.lower() in skill_names:
            matched_skills_set.add(primary_language.lower())

        for topic in meta.get("topics") or []:
            topic_lower = str(topic).lower()
            if topic_lower in skill_names:
                matched_skills_set.add(topic_lower)

        good_first_issue_count = 0
        latest_issue_updated: str | None = None
        latest_issue_ts = 0.0
        matching_issue_summaries: list[dict[str, Any]] = []

        for iss in repo_issues:
            labels = [
                (lbl.get("name", "") if isinstance(lbl, dict) else str(lbl))
                for lbl in (iss.get("labels") or [])
            ]
            labels_lower = {lbl.lower() for lbl in labels}
            if "good first issue" in labels_lower:
                good_first_issue_count += 1

            iss_lang = iss.get("language")
            if iss_lang and iss_lang.lower() in skill_names:
                matched_skills_set.add(iss_lang.lower())

            term_counts = _issue_term_counts(iss, skill_names)
            for s_name, cnt in term_counts.items():
                if cnt > 0:
                    matched_skills_set.add(s_name)

            iss_updated = iss.get("updated_at")
            iss_ts = _parse_iso_timestamp(iss_updated)
            if iss_ts > latest_issue_ts:
                latest_issue_ts = iss_ts
                latest_issue_updated = iss_updated

            matching_issue_summaries.append(
                {
                    "id": iss.get("id"),
                    "title": iss.get("title"),
                    "url": iss.get("url"),
                    "labels": labels,
                    "updated_at": iss_updated,
                }
            )

        # Determine last activity timestamp across repo metadata and issues
        activity_candidates = [
            meta.get("pushed_at"),
            meta.get("updated_at"),
            latest_issue_updated,
        ]
        best_activity: str | None = None
        best_activity_ts = 0.0
        for candidate in activity_candidates:
            ts = _parse_iso_timestamp(candidate)
            if ts > best_activity_ts:
                best_activity_ts = ts
                best_activity = candidate

        freshness = categorize_issue_freshness(best_activity)

        # Compute deterministic overlap score (0-100 scale)
        skill_weight_sum = sum(skills.get(s, 1.0) for s in matched_skills_set)
        overlap_points = min(round(skill_weight_sum * 25), 50)
        primary_lang_points = (
            20 if primary_language and primary_language.lower() in skill_names else 0
        )
        gfi_points = min(good_first_issue_count * 5, 20)

        activity_points = 0
        if freshness["days_ago"] is not None:
            if freshness["days_ago"] <= 14:
                activity_points = 10
            elif freshness["days_ago"] <= 60:
                activity_points = 5

        overlap_score = min(
            overlap_points + primary_lang_points + gfi_points + activity_points,
            100,
        )

        # Sort matching issue summaries deterministically
        matching_issue_summaries.sort(
            key=lambda item: (-_parse_iso_timestamp(item.get("updated_at")), item.get("id") or 0)
        )

        repo_url = meta.get("html_url") or f"https://github.com/{repo_name}"
        issues_url = f"{repo_url.rstrip('/')}/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22"

        recommendations.append(
            {
                "repository": repo_name,
                "url": repo_url,
                "issues_url": issues_url,
                "description": meta.get("description"),
                "primary_language": primary_language,
                "good_first_issue_count": good_first_issue_count,
                "last_activity": best_activity,
                "last_activity_label": freshness["label"],
                "freshness": freshness,
                "matched_skills": sorted(matched_skills_set),
                "skill_overlap_count": len(matched_skills_set),
                "overlap_score": overlap_score,
                "stars": meta.get("stargazers_count"),
                "archived": False,
                "matching_issues": matching_issue_summaries[:5],
                "_activity_ts": best_activity_ts,
            }
        )

    recommendations.sort(
        key=lambda r: (
            -r["overlap_score"],
            -r["skill_overlap_count"],
            -r["good_first_issue_count"],
            -r["_activity_ts"],
            r["repository"].lower(),
        )
    )

    for rec in recommendations:
        rec.pop("_activity_ts", None)

    return recommendations
