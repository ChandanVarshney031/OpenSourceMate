"""Server-side content-based issue similarity finder with result cap and cache by issue ID (Issue #519)."""

import re
from typing import Any

from app.cache import cache

DEFAULT_SIMILAR_LIMIT = 5
MAX_SIMILAR_LIMIT = 5
SIMILAR_ISSUES_CACHE_TTL_SECONDS = 300

_KEYWORD_RE = re.compile(r"[a-z0-9][a-z0-9+#.-]*")
_TITLE_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "bug",
        "by",
        "do",
        "error",
        "feature",
        "fix",
        "for",
        "from",
        "how",
        "in",
        "into",
        "is",
        "issue",
        "it",
        "make",
        "not",
        "of",
        "on",
        "or",
        "support",
        "that",
        "the",
        "this",
        "to",
        "update",
        "use",
        "using",
        "when",
        "with",
    }
)


def extract_title_keywords(title: str | None) -> list[str]:
    """Extract sorted unique meaningful keywords from an issue title."""
    if not title or not isinstance(title, str):
        return []
    seen: list[str] = []
    seen_set: set[str] = set()
    for raw in _KEYWORD_RE.findall(title.lower()):
        token = raw.strip(".-")
        if len(token) < 2 or token in _TITLE_STOPWORDS:
            continue
        if token not in seen_set:
            seen_set.add(token)
            seen.append(token)
    return seen


def _normalized_labels_or_topics(items: Any) -> dict[str, str]:
    """Map lowercase label/topic strings to display names."""
    mapping: dict[str, str] = {}
    if not isinstance(items, (list, tuple, set)):
        return mapping
    for item in items:
        if isinstance(item, dict):
            raw = str(item.get("name", "")).strip()
        else:
            raw = str(item or "").strip()
        if raw:
            key = raw.lower()
            if key not in mapping:
                mapping[key] = raw
    return mapping


def _format_trait_summary(traits: list[str]) -> str:
    """Format a human-readable shared traits phrase (e.g. 'same language (Python) and label: docs')."""
    if not traits:
        return ""
    if len(traits) == 1:
        return traits[0]
    if len(traits) == 2:
        return f"{traits[0]} and {traits[1]}"
    return ", ".join(traits[:-1]) + f", and {traits[-1]}"


def _is_same_issue(source: dict[str, Any], candidate: dict[str, Any]) -> bool:
    """Return True if candidate represents the exact same issue as source."""
    source_id = source.get("id")
    candidate_id = candidate.get("id")
    if source_id is not None and candidate_id is not None:
        try:
            if int(source_id) == int(candidate_id):
                return True
        except (TypeError, ValueError):
            if str(source_id) == str(candidate_id):
                return True

    source_url = str(source.get("url") or "").strip().rstrip("/").lower()
    candidate_url = str(candidate.get("url") or "").strip().rstrip("/").lower()
    if source_url and candidate_url and source_url == candidate_url:
        return True

    return False


def score_issue_similarity(
    source: dict[str, Any],
    candidate: dict[str, Any],
) -> dict[str, Any] | None:
    """Compute content-based similarity and shared explained traits between two open issues.

    Returns None when the candidate is the source issue, is not open, or shares zero traits.
    """
    if _is_same_issue(source, candidate):
        return None

    state = str(candidate.get("state") or "open").strip().lower()
    if state != "open":
        return None

    score = 0
    traits: list[str] = []

    # 1. Shared programming language (+35 points)
    src_lang = str(source.get("language") or "").strip()
    cand_lang = str(candidate.get("language") or "").strip()
    if src_lang and cand_lang and src_lang.lower() == cand_lang.lower():
        score += 35
        traits.append(f"same language ({cand_lang})")

    # 2. Shared labels (+20 points each, capped at 40)
    src_labels = _normalized_labels_or_topics(source.get("labels"))
    cand_labels = _normalized_labels_or_topics(candidate.get("labels"))
    shared_label_keys = sorted(set(src_labels) & set(cand_labels))
    if shared_label_keys:
        score += min(len(shared_label_keys) * 20, 40)
        for key in shared_label_keys[:3]:
            traits.append(f"label: {cand_labels[key]}")

    # 3. Shared repository topics (+15 points each, capped at 30)
    src_topics = _normalized_labels_or_topics(source.get("topics"))
    cand_topics = _normalized_labels_or_topics(candidate.get("topics"))
    shared_topic_keys = sorted(set(src_topics) & set(cand_topics))
    if shared_topic_keys:
        score += min(len(shared_topic_keys) * 15, 30)
        for key in shared_topic_keys[:3]:
            traits.append(f"topic: {cand_topics[key]}")

    # 4. Shared title keywords (+10 points each, capped at 30)
    src_keywords = set(extract_title_keywords(source.get("title")))
    cand_keywords = set(extract_title_keywords(candidate.get("title")))
    shared_keywords = sorted(src_keywords & cand_keywords)
    if shared_keywords:
        score += min(len(shared_keywords) * 10, 30)
        for kw in shared_keywords[:3]:
            traits.append(f"keyword: {kw}")

    if score <= 0 or not traits:
        return None

    return {
        "similarity_score": min(score, 100),
        "raw_similarity_score": score,
        "shared_traits": traits,
        "shared_traits_summary": _format_trait_summary(traits),
    }


def _enrich_cached_topics(candidate: dict[str, Any]) -> dict[str, Any]:
    """Attach repository topics from cached repository metadata when missing on the issue."""
    if candidate.get("topics"):
        return candidate
    repo = str(candidate.get("repository") or "").strip().lower()
    if not repo:
        return candidate
    cached_meta = cache.get(f"github:repo-metadata:{repo}")
    if isinstance(cached_meta, dict) and isinstance(cached_meta.get("topics"), list):
        return {**candidate, "topics": cached_meta["topics"]}
    return candidate


def rank_similar_issues(
    source: dict[str, Any],
    candidates: list[dict[str, Any]],
    limit: int = DEFAULT_SIMILAR_LIMIT,
) -> list[dict[str, Any]]:
    """Rank open candidate issues by similarity to source, excluding source and capping output."""
    capped_limit = min(max(1, int(limit)), MAX_SIMILAR_LIMIT)
    enriched_source = _enrich_cached_topics(source)

    scored: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for raw_candidate in candidates:
        if not isinstance(raw_candidate, dict):
            continue
        candidate = _enrich_cached_topics(raw_candidate)
        cand_key = str(candidate.get("id") or candidate.get("url") or "")
        if cand_key and cand_key in seen_ids:
            continue

        similarity = score_issue_similarity(enriched_source, candidate)
        if similarity is None:
            continue

        if cand_key:
            seen_ids.add(cand_key)

        scored.append(
            {
                **candidate,
                "similarity_score": similarity["similarity_score"],
                "shared_traits": similarity["shared_traits"],
                "shared_traits_summary": similarity["shared_traits_summary"],
                "_raw_similarity": similarity["raw_similarity_score"],
            }
        )

    scored.sort(
        key=lambda item: (
            item["_raw_similarity"],
            len(item.get("shared_traits", [])),
            int(item.get("id") or 0) if str(item.get("id") or "").isdigit() else 0,
        ),
        reverse=True,
    )

    trimmed = scored[:capped_limit]
    for item in trimmed:
        item.pop("_raw_similarity", None)
    return trimmed


def _build_search_queries(source: dict[str, Any]) -> list[dict[str, str | None]]:
    """Build up to 2 focused GitHub search queries from the source issue attributes."""
    lang = str(source.get("language") or "").strip() or None
    labels = list(_normalized_labels_or_topics(source.get("labels")).values())
    keywords = extract_title_keywords(source.get("title"))

    queries: list[dict[str, str | None]] = []
    primary_label = labels[0] if labels else "good first issue"
    queries.append({"language": lang, "label": primary_label, "keyword": None})

    if keywords:
        queries.append(
            {
                "language": lang,
                "label": None,
                "keyword": " ".join(keywords[:2]),
            }
        )
    elif len(labels) > 1:
        queries.append({"language": lang, "label": labels[1], "keyword": None})

    return queries


async def fetch_candidate_issues(**kwargs: Any) -> dict[str, Any]:
    """Lazy-import wrapper around GitHub issue search to avoid eager httpx imports."""
    from app.services.issue_service import search_github_issues

    return await search_github_issues(**kwargs)


async def find_similar_issues(
    source_issue: dict[str, Any],
    candidate_pool: list[dict[str, Any]] | None = None,
    limit: int = DEFAULT_SIMILAR_LIMIT,
    refresh: bool = False,
) -> dict[str, Any]:
    """Return capped similar open issues with shared traits, cached by source issue ID."""
    capped_limit = min(max(1, int(limit)), MAX_SIMILAR_LIMIT)
    raw_id = source_issue.get("id")
    try:
        source_id = int(raw_id) if raw_id is not None else 0
    except (TypeError, ValueError):
        source_id = 0

    cache_key = (
        f"similar-issues:id:{source_id}:limit:{capped_limit}"
        if source_id > 0
        else None
    )

    if cache_key and not refresh:
        cached_result = cache.get(cache_key)
        if isinstance(cached_result, dict):
            return {**cached_result, "cached": True}

    if candidate_pool is not None:
        candidates = list(candidate_pool)
    else:
        candidates = []
        for query in _build_search_queries(source_issue):
            try:
                search_res = await fetch_candidate_issues(
                    language=query["language"],
                    label=query["label"],
                    keyword=query["keyword"],
                    per_page=15,
                )
                candidates.extend(search_res.get("issues", []))
            except Exception as exc:
                if type(exc).__name__ == "GitHubRateLimitError":
                    raise
                continue

    ranked = rank_similar_issues(source_issue, candidates, limit=capped_limit)
    payload: dict[str, Any] = {
        "source_issue_id": source_id if source_id > 0 else raw_id,
        "similar_issues": ranked,
        "total": len(ranked),
        "limit": capped_limit,
        "cached": False,
    }

    if cache_key:
        cache.set(cache_key, payload, SIMILAR_ISSUES_CACHE_TTL_SECONDS)

    return payload
