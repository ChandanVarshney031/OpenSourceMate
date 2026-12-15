from typing import Any

from fastapi import APIRouter, HTTPException, Query

from app.schemas.serializers import IssueSearchResponseSerializer
from app.services.github_service import GitHubRateLimitError
from app.services.issue_service import search_github_issues
from app.services.similar_issues_service import (
    DEFAULT_SIMILAR_LIMIT,
    MAX_SIMILAR_LIMIT,
    find_similar_issues,
)
from app.utils.validation import validate_query_param

router = APIRouter(
    prefix="/issues",
    tags=["Issues"],
)


@router.get(
    "/search",
    response_model=IssueSearchResponseSerializer,
    summary="Search good first issues on GitHub",
)
async def search_issues(
    language: str | None = Query(default=None),
    label: str | None = Query(default=None),
    keyword: str | None = Query(default=None),
    per_page: int = Query(default=20, ge=1, le=100),
    skip_assigned: bool | None = Query(default=None),
    skip_archived: bool | None = Query(default=None),
    max_repo_inactive_days: int | None = Query(default=None),
):
    clean_lang = validate_query_param(language, name="language", max_length=50)
    clean_lbl = validate_query_param(label, name="label", max_length=50)
    clean_kw = validate_query_param(keyword, name="keyword", max_length=100)

    try:
        data = await search_github_issues(
            language=clean_lang,
            label=clean_lbl,
            keyword=clean_kw,
            per_page=per_page,
            skip_assigned=skip_assigned,
            skip_archived=skip_archived,
            max_repo_inactive_days=max_repo_inactive_days,
        )

        return {
            "total_count": data["total_count"],
            "issues": data["issues"],
        }

    except GitHubRateLimitError:
        raise

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to search GitHub issues: {exc}",
        )


@router.post(
    "/similar",
    summary="Find similar open GitHub issues by content similarity (Issue #519)",
)
async def get_similar_issues(
    payload: dict[str, Any],
    limit: int = Query(default=DEFAULT_SIMILAR_LIMIT, ge=1, le=MAX_SIMILAR_LIMIT),
    refresh: bool = Query(default=False),
):
    if not isinstance(payload, dict) or not any(
        payload.get(k) for k in ("id", "title", "labels", "language", "topics")
    ):
        raise HTTPException(
            status_code=400,
            detail="Source issue must include at least an id, title, labels, language, or topics.",
        )

    try:
        return await find_similar_issues(
            source_issue=payload,
            limit=limit,
            refresh=refresh,
        )
    except GitHubRateLimitError:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to find similar issues: {exc}",
        )
