"""Diagnostic service explaining why a GitHub issue or repository is excluded or where it ranks (Issue #518)."""

import math
from typing import Any

from app.cache import cache
from app.services.matching_service import (
    MAX_TEXT_POINTS,
    _issue_term_counts,
    _skill_entries,
    calculate_issue_score,
)
from app.utils.validation import parse_github_issue_or_repo_url

ISSUE_CACHE_TTL_SECONDS = 300
REPO_CACHE_TTL_SECONDS = 3600


async def fetch_github_issue_cached(
    repository: str,
    issue_number: int,
    refresh: bool = False,
) -> tuple[dict[str, Any] | None, bool]:
    """Fetch a single GitHub issue using TTL cache first (at most 1 GitHub API call)."""
    cache_key = f"github:issue:{repository.lower()}:{issue_number}"
    if not refresh:
        cached = cache.get(cache_key)
        if cached is not None:
            return (cached if cached else None), True

    from app.services.github_service import GITHUB_API_URL, github_get

    response = await github_get(
        f"{GITHUB_API_URL}/repos/{repository}/issues/{issue_number}"
    )
    if response.status_code == 404:
        cache.set(cache_key, {}, 60)
        return None, False
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, dict):
        return None, False

    cache.set(cache_key, data, ISSUE_CACHE_TTL_SECONDS)
    return data, False


async def fetch_github_repo_cached(
    repository: str,
    refresh: bool = False,
) -> tuple[dict[str, Any] | None, bool]:
    """Fetch repository metadata using TTL cache first (at most 1 GitHub API call)."""
    cache_key = f"github:repo-metadata:{repository.lower()}"
    if not refresh:
        cached = cache.get(cache_key)
        if cached is not None:
            return (cached if cached else None), True

    from app.services.github_service import GITHUB_API_URL, github_get

    response = await github_get(f"{GITHUB_API_URL}/repos/{repository}")
    if response.status_code == 404:
        cache.set(cache_key, {}, 60)
        return None, False
    response.raise_for_status()
    raw = response.json()
    if not isinstance(raw, dict):
        return None, False

    metadata = {
        "full_name": raw.get("full_name") or repository,
        "html_url": raw.get("html_url") or f"https://github.com/{repository}",
        "description": raw.get("description"),
        "language": raw.get("language"),
        "archived": bool(raw.get("archived", False)),
        "pushed_at": raw.get("pushed_at"),
        "updated_at": raw.get("updated_at"),
        "stargazers_count": raw.get("stargazers_count", 0),
        "open_issues_count": raw.get("open_issues_count", 0),
        "topics": raw.get("topics", []),
    }
    cache.set(cache_key, metadata, REPO_CACHE_TTL_SECONDS)
    return metadata, False


def _load_filter_thresholds() -> dict[str, Any]:
    """Load default issue filters cleanly without introducing network dependencies."""
    try:
        from app.services.issue_service import load_issue_filter_config

        return load_issue_filter_config()
    except Exception:
        return {
            "skip_assigned": True,
            "skip_archived": True,
            "max_repo_inactive_days": 90,
        }


def _check_issue_assigned(issue: dict[str, Any]) -> bool:
    if issue.get("assignee") is not None:
        return True
    assignees = issue.get("assignees")
    return isinstance(assignees, list) and len(assignees) > 0


def _check_repo_archived(
    repo_data: dict[str, Any] | None,
    issue: dict[str, Any] | None = None,
) -> bool:
    if repo_data and repo_data.get("archived") is True:
        return True
    if issue:
        if issue.get("repository_archived") is True or issue.get("archived") is True:
            return True
    return False


def _days_since_activity(repo_data: dict[str, Any] | None) -> int | None:
    if not repo_data:
        return None
    from datetime import UTC, datetime

    timestamps = []
    for key in ("pushed_at", "updated_at"):
        val = repo_data.get(key)
        if val:
            try:
                dt = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=UTC)
                timestamps.append(dt)
            except (ValueError, TypeError):
                continue
    if not timestamps:
        return None
    latest = max(timestamps)
    return max(0, (datetime.now(UTC) - latest).days)


def _extract_label_names(raw_labels: Any) -> list[str]:
    if not isinstance(raw_labels, list):
        return []
    result: list[str] = []
    for lbl in raw_labels:
        if isinstance(lbl, dict):
            name = str(lbl.get("name", "")).strip()
        else:
            name = str(lbl or "").strip()
        if name:
            result.append(name)
    return result


def _normalize_weighted_skills(user_skills: list[Any]) -> list[dict[str, Any]]:
    weighted: list[dict[str, Any]] = []
    for item in user_skills:
        if isinstance(item, dict) and item.get("name"):
            weighted.append(
                {"name": str(item["name"]), "weight": float(item.get("weight", 1.0))}
            )
        elif isinstance(item, str) and item.strip():
            weighted.append({"name": item.strip(), "weight": 1.0})
    return weighted


def _build_score_breakdown(
    normalized_issue: dict[str, Any],
    weighted_skills: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compute itemized score breakdown matching calculate_issue_score logic."""
    match = calculate_issue_score(normalized_issue, weighted_skills)
    skills = _skill_entries(weighted_skills)
    issue_lang = (normalized_issue.get("language") or "").strip()
    labels_lower = {lbl.lower() for lbl in normalized_issue.get("labels", [])}

    language_points = (
        round(40 * skills[issue_lang.lower()])
        if issue_lang and issue_lang.lower() in skills
        else 0
    )

    counts = _issue_term_counts(normalized_issue, set(skills))
    text_points = 0.0
    for name, count in counts.items():
        if count:
            text_points += 12 * skills[name] * (1 + math.log(count)) / 2
    keyword_points = min(round(text_points), MAX_TEXT_POINTS)

    good_first_issue_points = 25 if "good first issue" in labels_lower else 0
    help_wanted_points = 15 if "help wanted" in labels_lower else 0

    freshness = match.get("freshness") or {}
    days_old = freshness.get("days_ago")
    recency_points = 0
    if isinstance(days_old, int):
        if days_old <= 30:
            recency_points = 10
        elif days_old <= 90:
            recency_points = 5

    comments = int(normalized_issue.get("comments", 0) or 0)
    comments_points = 10 if comments <= 10 else 0

    return {
        "total_score": match["score"],
        "raw_score": match["raw_score"],
        "matched_skills": match["matched_skills"],
        "reasons": match["reasons"],
        "freshness": freshness,
        "components": {
            "language_points": language_points,
            "keyword_points": keyword_points,
            "good_first_issue_points": good_first_issue_points,
            "help_wanted_points": help_wanted_points,
            "recency_points": recency_points,
            "comments_points": comments_points,
        },
    }


def _collect_cached_baseline_scores(
    weighted_skills: list[dict[str, Any]],
    exclude_issue_id: Any = None,
) -> list[float]:
    """Read already-cached search/recommendation issues (zero HTTP calls) for relative ranking."""
    scores: list[float] = []
    seen_ids: set[Any] = set()
    if exclude_issue_id is not None:
        seen_ids.add(exclude_issue_id)

    for key, entry in list(getattr(cache, "_store", {}).items()):
        if not str(key).startswith("github:issue-search:"):
            continue
        _, val = entry
        if not isinstance(val, dict):
            continue
        for item in val.get("issues", []):
            if not isinstance(item, dict):
                continue
            item_id = item.get("id")
            if item_id in seen_ids:
                continue
            if item_id is not None:
                seen_ids.add(item_id)
            scores.append(calculate_issue_score(item, weighted_skills)["raw_score"])
    return scores


def evaluate_issue_for_profile(
    issue: dict[str, Any],
    repo_data: dict[str, Any] | None,
    user_skills: list[Any],
    *,
    language_filter: str | None = None,
    label_filter: str | None = None,
    program_config: dict[str, Any] | None = None,
    exclude_stale: bool = False,
    min_score: int = 0,
    limit: int = 20,
    cached_peer_scores: list[float] | None = None,
) -> dict[str, Any]:
    """Run an issue through normal filters and scoring and return structured diagnostics."""
    weighted_skills = _normalize_weighted_skills(user_skills)
    filter_cfg = _load_filter_thresholds()

    labels = _extract_label_names(issue.get("labels"))
    labels_lower = {lbl.lower() for lbl in labels}
    repository_name = (
        (repo_data or {}).get("full_name")
        or (
            issue.get("repository_url", "").split("/repos/")[-1]
            if issue.get("repository_url")
            else str(issue.get("repository") or "")
        )
    )
    effective_language = issue.get("language") or (repo_data or {}).get("language")

    normalized_issue = {
        "id": issue.get("id", 0),
        "title": issue.get("title") or "",
        "repository": repository_name,
        "url": issue.get("html_url") or issue.get("url") or "",
        "state": str(issue.get("state") or "open").lower(),
        "labels": labels,
        "topics": list((repo_data or {}).get("topics") or issue.get("topics") or []),
        "comments": issue.get("comments", 0),
        "created_at": issue.get("created_at", ""),
        "updated_at": issue.get("updated_at", ""),
        "body": issue.get("body") or "",
        "language": effective_language,
        "assignee": issue.get("assignee"),
        "assignees": issue.get("assignees", []),
    }

    exclusions: list[dict[str, str]] = []

    # 1. Pull request vs Issue & Open/Closed state
    if issue.get("pull_request") is not None:
        exclusions.append(
            {
                "filter": "closed",
                "message": "This URL refers to a pull request rather than an open issue.",
            }
        )
    elif normalized_issue["state"] != "open":
        exclusions.append(
            {
                "filter": "closed",
                "message": f"Issue state is '{normalized_issue['state']}' (only open issues are recommended).",
            }
        )

    # 2. Assigned filter
    if filter_cfg.get("skip_assigned", True) and _check_issue_assigned(normalized_issue):
        exclusions.append(
            {
                "filter": "assigned",
                "message": "Issue already has an assignee (assigned issues are skipped by default).",
            }
        )

    # 3. Archived repository filter
    if filter_cfg.get("skip_archived", True) and _check_repo_archived(repo_data, issue):
        exclusions.append(
            {
                "filter": "archived",
                "message": f"Repository '{repository_name}' is archived.",
            }
        )

    # 4. Age / inactivity / staleness filters
    max_inactive = int(filter_cfg.get("max_repo_inactive_days", 90) or 0)
    days_inactive = _days_since_activity(repo_data)
    if max_inactive > 0 and days_inactive is not None and days_inactive > max_inactive:
        exclusions.append(
            {
                "filter": "age",
                "message": f"Repository has been inactive for {days_inactive} days (threshold: {max_inactive} days).",
            }
        )

    breakdown = _build_score_breakdown(normalized_issue, weighted_skills)
    freshness = breakdown["freshness"]
    if exclude_stale and freshness.get("is_stale"):
        exclusions.append(
            {
                "filter": "age",
                "message": f"Issue is stale ({freshness.get('label', '>60 days old')}) and 'exclude stale' is enabled.",
            }
        )

    # 5. Language filter and profile skill alignment
    if language_filter and language_filter.lower() != "all":
        if not effective_language or effective_language.lower() != language_filter.lower():
            exclusions.append(
                {
                    "filter": "language",
                    "message": f"Filtered out by Language filter ('{language_filter}' selected, issue language is '{effective_language or 'Unknown'}').",
                }
            )

    if weighted_skills:
        skill_keys = {s["name"].lower() for s in weighted_skills}
        lang_matches = bool(effective_language and effective_language.lower() in skill_keys)
        label_matches = bool(labels_lower & skill_keys)
        text_matches = bool(breakdown["matched_skills"])
        if not (lang_matches or label_matches or text_matches):
            exclusions.append(
                {
                    "filter": "language",
                    "message": (
                        f"Issue language ('{effective_language or 'Unknown'}') and text do not match any of your analyzed profile skills."
                    ),
                }
            )

    # 6. Preferences (program, label filter, minimum score)
    if program_config is not None:
        from app.services.program_service import issue_matches_program

        if not issue_matches_program(normalized_issue, program_config):
            exclusions.append(
                {
                    "filter": "preferences",
                    "message": f"Does not match contributor program '{program_config.get('name', program_config.get('id', ''))}'.",
                }
            )

    if label_filter and label_filter.lower() != "all":
        lf = label_filter.lower()
        if lf == "good-first-issue":
            matched_lbl = any("good first" in l or "good-first-issue" in l for l in labels_lower)
        elif lf == "help-wanted":
            matched_lbl = any("help wanted" in l or "help-wanted" in l for l in labels_lower)
        else:
            matched_lbl = lf in labels_lower
        if not matched_lbl:
            exclusions.append(
                {
                    "filter": "preferences",
                    "message": f"Missing required label filter '{label_filter}'.",
                }
            )

    if min_score and breakdown["total_score"] < int(min_score):
        exclusions.append(
            {
                "filter": "preferences",
                "message": f"Compatibility score ({breakdown['total_score']}%) is below your minimum score filter ({int(min_score)}%).",
            }
        )

    # Relative rank among already-cached candidates (zero extra network requests)
    peers = (
        list(cached_peer_scores)
        if cached_peer_scores is not None
        else _collect_cached_baseline_scores(weighted_skills, normalized_issue["id"])
    )
    higher_count = sum(1 for peer_score in peers if peer_score > breakdown["raw_score"])
    rank_position = higher_count + 1
    total_compared = len(peers) + 1

    if exclusions:
        status = "excluded"
        summary = f"Excluded by {len(exclusions)} filter rule(s): " + "; ".join(
            exc["message"] for exc in exclusions
        )
    else:
        status = "ranked"
        if limit and rank_position > limit:
            summary = (
                f"Eligible and scored {breakdown['total_score']}%, ranking #{rank_position} "
                f"out of {total_compared} compared issues (outside the top {limit} page limit)."
            )
        else:
            summary = (
                f"Eligible for recommendations with a {breakdown['total_score']}% compatibility score "
                f"(estimated rank #{rank_position} of {total_compared} compared issues)."
            )

    return {
        "status": status,
        "target_type": "issue",
        "url": normalized_issue["url"],
        "repository": repository_name,
        "issue_title": normalized_issue["title"],
        "summary": summary,
        "exclusions": exclusions,
        "score_breakdown": breakdown,
        "rank_position": rank_position if not exclusions else None,
        "total_compared": total_compared,
    }


def evaluate_repository_for_profile(
    repo_data: dict[str, Any],
    user_skills: list[Any],
    *,
    language_filter: str | None = None,
) -> dict[str, Any]:
    """Run repository metadata through normal repository filters and skill overlap breakdown."""
    weighted_skills = _normalize_weighted_skills(user_skills)
    filter_cfg = _load_filter_thresholds()

    repo_name = str(repo_data.get("full_name") or "")
    repo_lang = repo_data.get("language")
    repo_topics = [str(t).lower() for t in repo_data.get("topics") or []]
    exclusions: list[dict[str, str]] = []

    if filter_cfg.get("skip_archived", True) and repo_data.get("archived") is True:
        exclusions.append(
            {
                "filter": "archived",
                "message": f"Repository '{repo_name}' is archived.",
            }
        )

    max_inactive = int(filter_cfg.get("max_repo_inactive_days", 90) or 0)
    days_inactive = _days_since_activity(repo_data)
    if max_inactive > 0 and days_inactive is not None and days_inactive > max_inactive:
        exclusions.append(
            {
                "filter": "age",
                "message": f"Repository has been inactive for {days_inactive} days (threshold: {max_inactive} days).",
            }
        )

    if language_filter and language_filter.lower() != "all":
        if not repo_lang or repo_lang.lower() != language_filter.lower():
            exclusions.append(
                {
                    "filter": "language",
                    "message": f"Filtered out by Language filter ('{language_filter}' selected, repository primary language is '{repo_lang or 'Unknown'}').",
                }
            )

    matched_skills: list[str] = []
    if weighted_skills:
        for entry in weighted_skills:
            name_lower = entry["name"].lower()
            if (repo_lang and repo_lang.lower() == name_lower) or name_lower in repo_topics:
                matched_skills.append(entry["name"])
        if not matched_skills:
            exclusions.append(
                {
                    "filter": "language",
                    "message": (
                        f"Repository primary language ('{repo_lang or 'Unknown'}') and topics do not match your analyzed skills."
                    ),
                }
            )

    open_issues_count = int(repo_data.get("open_issues_count") or 0)
    if open_issues_count == 0:
        exclusions.append(
            {
                "filter": "preferences",
                "message": "Repository currently has 0 open issues.",
            }
        )

    overlap_points = min(len(matched_skills) * 25, 60)
    activity_points = 20 if (days_inactive is not None and days_inactive <= 30) else (10 if (days_inactive is not None and days_inactive <= 90) else 0)
    total_score = min(100, overlap_points + activity_points)

    breakdown = {
        "total_score": total_score,
        "raw_score": overlap_points + activity_points,
        "matched_skills": matched_skills,
        "reasons": [
            f"Primary language: {repo_lang or 'Unknown'}",
            f"Open issues: {open_issues_count}",
        ],
        "components": {
            "language_points": overlap_points,
            "keyword_points": 0,
            "good_first_issue_points": 0,
            "help_wanted_points": 0,
            "recency_points": activity_points,
            "comments_points": 0,
        },
    }

    status = "excluded" if exclusions else "ranked"
    summary = (
        f"Excluded by {len(exclusions)} filter rule(s): "
        + "; ".join(exc["message"] for exc in exclusions)
        if exclusions
        else f"Repository is eligible for skill matching ({total_score}% overlap/activity score)."
    )

    return {
        "status": status,
        "target_type": "repository",
        "url": str(repo_data.get("html_url") or f"https://github.com/{repo_name}"),
        "repository": repo_name,
        "issue_title": None,
        "summary": summary,
        "exclusions": exclusions,
        "score_breakdown": breakdown,
        "rank_position": 1 if not exclusions else None,
        "total_compared": 1,
    }


async def check_why_not_recommended(
    url: str,
    *,
    user_skills: list[Any] | None = None,
    language_filter: str | None = None,
    label_filter: str | None = None,
    program_config: dict[str, Any] | None = None,
    exclude_stale: bool = False,
    min_score: int = 0,
    limit: int = 20,
    refresh: bool = False,
) -> dict[str, Any]:
    """Validate a GitHub URL and explain exclusion filters or ranking breakdown without extra API calls."""
    parsed = parse_github_issue_or_repo_url(url)
    skills = list(user_skills or [])
    repo_slug = str(parsed["repository"])

    if parsed["kind"] == "issue":
        issue_number = int(parsed["issue_number"])
        issue_data, issue_cached = await fetch_github_issue_cached(
            repo_slug, issue_number, refresh=refresh
        )
        if issue_data is None:
            return {
                "status": "not_found",
                "target_type": "issue",
                "url": str(parsed["canonical_url"]),
                "repository": repo_slug,
                "issue_title": None,
                "summary": f"Issue #{issue_number} in '{repo_slug}' was not found on GitHub.",
                "exclusions": [],
                "score_breakdown": None,
                "rank_position": None,
                "total_compared": 0,
                "cached": issue_cached,
            }

        repo_data, repo_cached = await fetch_github_repo_cached(
            repo_slug, refresh=refresh
        )
        diagnostic = evaluate_issue_for_profile(
            issue_data,
            repo_data,
            skills,
            language_filter=language_filter,
            label_filter=label_filter,
            program_config=program_config,
            exclude_stale=exclude_stale,
            min_score=min_score,
            limit=limit,
        )
        diagnostic["cached"] = bool(issue_cached and repo_cached)
        return diagnostic

    repo_data, repo_cached = await fetch_github_repo_cached(repo_slug, refresh=refresh)
    if repo_data is None:
        return {
            "status": "not_found",
            "target_type": "repository",
            "url": str(parsed["canonical_url"]),
            "repository": repo_slug,
            "issue_title": None,
            "summary": f"Repository '{repo_slug}' was not found on GitHub.",
            "exclusions": [],
            "score_breakdown": None,
            "rank_position": None,
            "total_compared": 0,
            "cached": repo_cached,
        }

    diagnostic = evaluate_repository_for_profile(
        repo_data,
        skills,
        language_filter=language_filter,
    )
    diagnostic["cached"] = repo_cached
    return diagnostic
