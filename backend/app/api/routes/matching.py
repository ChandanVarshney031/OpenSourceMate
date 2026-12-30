from datetime import UTC, datetime
from typing import Any
from xml.etree import ElementTree

from fastapi import APIRouter, HTTPException, Query, Request, Response

from app.ai.ai_service import generate_issue_match_explanation
from app.services.embedding_service import similarities
from app.services.github_service import (
    GitHubRateLimitError,
    get_user_repositories,
)
from app.services.issue_service import search_github_issues
from app.services.matching_service import (
    DEFAULT_MAX_ISSUES_PER_REPO,
    apply_repository_diversity_cap,
    build_idf,
    calculate_issue_score,
)
from app.services.repo_recommendation_service import (
    fetch_metadata_for_repositories,
    rank_repositories,
    search_cached_issues,
)
from app.services.program_service import (
    get_all_programs,
    get_program_by_id_or_name,
    issue_matches_program,
)
from app.services.related_skills_service import get_related_skill_suggestions
from app.cache import cache
from app.services.skill_service import analyze_skills
from app.services.why_not_recommended_service import check_why_not_recommended
from app.utils.validation import is_valid_skill, validate_github_username

router = APIRouter(
    prefix="/matching",
    tags=["Matching"],
)

ATOM_NS = "http://www.w3.org/2005/Atom"
ElementTree.register_namespace("", ATOM_NS)


@router.get("/programs", summary="List supported contributor programs (NSoC, Hacktoberfest, etc.)")
async def list_contributor_programs():
    """Returns the list of supported contributor programs from config."""
    return {
        "programs": get_all_programs(),
    }


def _atom_date(value: str | None) -> str:
    """Return an Atom-compatible UTC timestamp, tolerating incomplete issue data."""
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00")) if value else None
        if parsed is None or parsed.tzinfo is None:
            raise ValueError("Missing timezone")
    except ValueError:
        parsed = datetime.now(UTC)
    return parsed.astimezone(UTC).isoformat().replace("+00:00", "Z")


def _atom_element(parent: ElementTree.Element, name: str, text: str) -> None:
    ElementTree.SubElement(parent, f"{{{ATOM_NS}}}{name}").text = text


@router.get(
    "/users/{username}/issues",
    summary="Get personalized issue recommendations (Issue #481)",
    description=(
        "Retrieve ranked issue matches tailored to developer skills. "
        "Supports pagination via limit (default 20, max 100) and cursor (offset). "
        "Returns next_cursor and total result count."
    ),
)
async def get_matched_issues(
    username: str,
    exclude_stale: bool = Query(default=False, description="Filter out stale issues older than 60 days"),
    skills: list[str] | None = Query(default=None, description="Explicit skills to match against"),
    program: str | None = Query(default=None, description="Optional contributor program filter"),
    max_per_repo: int = Query(
        default=DEFAULT_MAX_ISSUES_PER_REPO,
        ge=1,
        description="Maximum recommendations from the same repository (diversity cap)",
    ),
    limit: int = Query(default=20, ge=1, le=100, description="Maximum number of recommendations to return (Issue #481)"),
    cursor: int = Query(default=0, ge=0, description="Offset cursor for pagination (Issue #481)"),
    learning_goal: str | None = Query(default=None, description="Optional target language or framework to learn"),
):
    validated_username = validate_github_username(username)

    program_config: dict[str, Any] | None = None
    if program is not None and program.strip() and program.strip().lower() not in ("all", "none"):
        program_config = get_program_by_id_or_name(program)
        if not program_config:
            available = ", ".join(p.get("id", "") for p in get_all_programs())
            raise HTTPException(
                status_code=400,
                detail=f"Invalid program: '{program}'. Available programs: {available}",
            )

    # Learning goal mode (Issue #418): rank by approachability instead of skill overlap
    if learning_goal:
        clean_goal = learning_goal.strip()
        if not is_valid_skill(clean_goal):
            raise HTTPException(
                status_code=400,
                detail=f"Invalid learning goal: '{clean_goal}'.",
            )

        try:
            search_res = await search_github_issues(
                language=clean_goal,
                label="good first issue",
                per_page=20,
            )
            raw_issues = search_res.get("issues", [])
        except GitHubRateLimitError:
            raise
        except Exception:
            raw_issues = []

        # Filter and rank by approachability (small scope: fewer comments, beginner labels)
        ranked_learning_issues = []
        for iss in raw_issues:
            comments = iss.get("comments", 0)
            # Approachability score: base 95, minus penalty for heavy discussions (larger scope)
            approachability_score = max(50.0, 95.0 - (min(comments, 10) * 3.0))
            ranked_learning_issues.append({
                **iss,
                "score": round(approachability_score, 1),
                "match_score": round(approachability_score, 1),
                "match_reasons": [
                    f"Stretch learning opportunity for {clean_goal}",
                    "Beginner-friendly scope in target technology",
                ],
                "score_method": "learning-goal-approachability",
                "is_stretch": True,
                "is_learning_mode": True,
                "learning_skill": clean_goal,
            })

        # Rank by approachability descending
        ranked_learning_issues.sort(key=lambda x: x["score"], reverse=True)

        return {
            "username": validated_username,
            "skills": [clean_goal],
            "recommendations": ranked_learning_issues,
        }
    explicit_skills: list[str] | None = None
    if skills is not None:
        explicit_skills = []
        for s in skills:
            parts = [p.strip() for p in s.split(",") if p.strip()]
            for p in parts:
                if not is_valid_skill(p):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Invalid skill: '{p}'. Skills must be 1-50 alphanumeric characters or standard symbols (+, #, ., -, space).",
                    )
                if p not in explicit_skills:
                    explicit_skills.append(p)

    if explicit_skills is not None and len(explicit_skills) == 0:
        return {
            "username": validated_username,
            "skills": [],
            "recommendations": [],
            "total": 0,
            "next_cursor": None,
            "limit": limit,
        }

    repositories = await get_user_repositories(validated_username)

    if repositories is None:
        raise HTTPException(
            status_code=404,
            detail="GitHub user not found",
        )

    skill_data = analyze_skills(repositories)

    if explicit_skills is not None:
        user_skills = explicit_skills
        repo_skill_map = {skill["name"].lower(): skill["repository_count"] for skill in skill_data["skills"]}
        max_count = max(repo_skill_map.values(), default=1)
        weighted_skills = [
            {
                "name": skill,
                "weight": repo_skill_map.get(skill.lower(), max_count) / max_count,
            }
            for skill in user_skills
        ]
    else:
        user_skills = [skill["name"] for skill in skill_data["skills"]]
        max_count = max(
            (skill["repository_count"] for skill in skill_data["skills"]),
            default=1,
        )
        weighted_skills = [
            {
                "name": skill["name"],
                "weight": skill["repository_count"] / max_count,
            }
            for skill in skill_data["skills"]
        ]

    if not user_skills:
        return {
            "username": validated_username,
            "skills": [],
            "recommendations": [],
            "total": 0,
            "next_cursor": None,
            "limit": limit,
        }

    found_issues = []

    # Search issues for the user's top skills.
    for skill in user_skills[:5]:
        try:
            result = await search_github_issues(
                language=skill,
                label="good first issue",
                per_page=10,
                skip_assigned=skip_assigned,
                skip_archived=skip_archived,
                max_repo_inactive_days=max_repo_inactive_days,
            )

            found_issues.extend(result["issues"])

            # If program filter is active, also search issues tagged with program labels
            if program_config:
                for p_lbl in program_config.get("labels", [])[:2]:
                    try:
                        p_result = await search_github_issues(
                            language=skill,
                            label=p_lbl,
                            per_page=10,
                        )
                        found_issues.extend(p_result["issues"])
                    except Exception:
                        continue

        except GitHubRateLimitError:
            # Every remaining search would fail too, so tell the caller.
            raise

        except Exception:
            # One failed language search should not
            # break the entire recommendation request.
            continue

    if explicit_skills is not None:
        user_skills_lower = {s.lower() for s in user_skills}
        found_issues = [
            iss
            for iss in found_issues
            if (iss.get("language") and iss["language"].lower() in user_skills_lower)
            or any(
                (lbl.get("name", "").lower() if isinstance(lbl, dict) else str(lbl).lower())
                in user_skills_lower
                for lbl in iss.get("labels", [])
            )
            or any(s in (iss.get("title") or "").lower() for s in user_skills_lower)
        ]

    # Filter by selected program: only retain issues carrying its labels or repository topics
    if program_config is not None:
        found_issues = [
            iss
            for iss in found_issues
            if issue_matches_program(iss, program_config)
        ]

    # IDF is computed over everything fetched, so a skill that every
    # result mentions counts for less than a rare one.
    idf = build_idf(found_issues, weighted_skills)

    # None unless OSM_USE_EMBEDDINGS is on and sentence-transformers is installed.
    semantic = similarities(weighted_skills, found_issues)

    all_issues = []

    for index, issue in enumerate(found_issues):
        match = calculate_issue_score(
            issue,
            weighted_skills,
            idf,
            semantic[index] if semantic is not None else None,
        )

        all_issues.append(
            {
                **issue,
                "match_score": match["score"],
                "match_reasons": match["reasons"],
                "matched_skills": match["matched_skills"],
                "score_method": match["score_method"],
                "freshness": match.get("freshness"),
                "clarity": match.get("clarity"),
                "_raw_score": match["raw_score"],
            }
        )

    # Remove duplicate issues, keeping the best score.
    unique_issues: dict[int, dict[str, Any]] = {}

    for issue in all_issues:
        current = unique_issues.get(issue["id"])

        if current is None or issue["_raw_score"] > current["_raw_score"]:
            unique_issues[issue["id"]] = issue

    recommendations = list(unique_issues.values())

    # Optionally exclude stale issues (>60 days inactive)
    if exclude_stale:
        recommendations = [
            iss
            for iss in recommendations
            if not (iss.get("freshness") and iss["freshness"].get("is_stale"))
        ]

    # Highest compatibility first. Break ties deterministically by issue ID
    recommendations.sort(
        key=lambda issue: (issue["_raw_score"], issue.get("id", 0)),
        reverse=True,
    )

    capped_recommendations, hidden_recommendations = apply_repository_diversity_cap(
        recommendations,
        max_per_repo=max_per_repo,
    )

    total_count = len(capped_recommendations)
    page_recommendations = capped_recommendations[cursor : cursor + limit]
    next_cursor = cursor + len(page_recommendations) if cursor + len(page_recommendations) < total_count else None

    for issue in page_recommendations:
        issue.pop("_raw_score", None)
        issue.setdefault("is_stretch", False)
        issue.setdefault("is_learning_mode", False)
        issue.setdefault("learning_skill", None)
        explanation_data = await generate_issue_match_explanation(issue, user_skills)
        issue["explanation"] = explanation_data["explanation"]
        issue["is_ai_generated"] = explanation_data["is_ai_generated"]
        issue["why_it_matches"] = explanation_data["explanation"]

    for issue in hidden_recommendations:
        issue.pop("_raw_score", None)

    response_data: dict[str, Any] = {
        "username": validated_username,
        "skills": user_skills,
        "recommendations": page_recommendations,
        "hidden_recommendations": hidden_recommendations,
        "repo_cap": max_per_repo,
        "total": total_count,
        "next_cursor": next_cursor,
        "limit": limit,
    }
    if program_config:
        response_data["program"] = program_config["id"]

    return response_data


@router.get("/users/{username}/feed.atom", response_class=Response)
async def get_matched_issues_feed(
    username: str,
    request: Request,
    skills: list[str] | None = Query(default=None),
    program: str | None = Query(default=None),
) -> Response:
    """Expose the same ranked matches as an Atom feed for feed readers."""
    matches = await get_matched_issues(username, exclude_stale=False, skills=skills, program=program)
    recommendations = matches["recommendations"]
    feed = ElementTree.Element(f"{{{ATOM_NS}}}feed")
    _atom_element(feed, "id", str(request.url))
    _atom_element(feed, "title", f"OpenSourceMate matches for @{matches['username']}")
    _atom_element(
        feed,
        "updated",
        max(
            (_atom_date(issue.get("updated_at")) for issue in recommendations),
            default=_atom_date(None),
        ),
    )
    ElementTree.SubElement(
        feed, f"{{{ATOM_NS}}}link", {"href": str(request.url), "rel": "self"}
    )
    author = ElementTree.SubElement(feed, f"{{{ATOM_NS}}}author")
    _atom_element(author, "name", "OpenSourceMate")

    for issue in recommendations:
        entry = ElementTree.SubElement(feed, f"{{{ATOM_NS}}}entry")
        issue_url = issue["url"]
        repository = issue["repository"]
        _atom_element(entry, "id", issue_url)
        _atom_element(entry, "title", issue["title"])
        _atom_element(entry, "updated", _atom_date(issue.get("updated_at")))
        ElementTree.SubElement(entry, f"{{{ATOM_NS}}}link", {"href": issue_url})
        ElementTree.SubElement(entry, f"{{{ATOM_NS}}}category", {"term": repository})
        _atom_element(
            entry,
            "summary",
            f"Repository: {repository}; match score: {issue['match_score']}%",
        )

    return Response(
        content=ElementTree.tostring(feed, encoding="utf-8", xml_declaration=True),
        media_type="application/atom+xml",
    )


@router.post("/explain")
async def explain_recommendation(payload: dict):
    """
    Dedicated endpoint to generate or re-generate an explanation for an issue
    and developer skill combination.
    """
    issue = payload.get("issue", {})
    user_skills = payload.get("user_skills", [])
    if not issue:
        raise HTTPException(status_code=400, detail="Missing issue data")
    return await generate_issue_match_explanation(issue, user_skills)


@router.post(
    "/why-not",
    summary="Explain why a GitHub issue or repository is excluded or where it ranks (Issue #518)",
)
async def why_not_recommended(payload: dict[str, Any]):
    """Check a GitHub issue or repository URL against normal filters and scoring for a profile."""
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Invalid JSON request body.")

    raw_url = payload.get("url")
    raw_skills = payload.get("skills")
    username = payload.get("username")
    program = payload.get("program")
    language_filter = payload.get("language_filter")
    label_filter = payload.get("label_filter")
    exclude_stale = bool(payload.get("exclude_stale", False))
    min_score = int(payload.get("min_score", 0) or 0)
    limit = int(payload.get("limit", 20) or 20)
    refresh = bool(payload.get("refresh", False))

    user_skills: list[Any] = []
    if isinstance(raw_skills, list):
        user_skills = [s for s in raw_skills if s]
    elif isinstance(username, str) and username.strip():
        validated_username = validate_github_username(username)
        cached_repos = cache.get(f"github:repos:{validated_username}")
        if isinstance(cached_repos, list):
            skill_data = analyze_skills(cached_repos)
            max_count = max(
                (s["repository_count"] for s in skill_data.get("skills", [])),
                default=1,
            )
            user_skills = [
                {
                    "name": s["name"],
                    "weight": s["repository_count"] / max_count,
                }
                for s in skill_data.get("skills", [])
            ]

    program_config: dict[str, Any] | None = None
    if isinstance(program, str) and program.strip() and program.strip().lower() not in ("all", "none"):
        program_config = get_program_by_id_or_name(program)
        if not program_config:
            raise HTTPException(status_code=400, detail=f"Invalid program: '{program}'.")

    try:
        return await check_why_not_recommended(
            url=raw_url if isinstance(raw_url, str) else "",
            user_skills=user_skills,
            language_filter=language_filter if isinstance(language_filter, str) else None,
            label_filter=label_filter if isinstance(label_filter, str) else None,
            program_config=program_config,
            exclude_stale=exclude_stale,
            min_score=min_score,
            limit=limit,
            refresh=refresh,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except GitHubRateLimitError:
        raise


@router.get(
    "/users/{username}/repositories",
    summary="Get recommended repositories ranked by skill overlap (Issue #399)",
    description=(
        "Retrieve welcoming, non-archived repositories ranked deterministically by overlap "
        "with the developer's skills, including open good first issue counts, primary language, "
        "and last activity. Reuses cached GitHub responses to stay within API rate limits."
    ),
)
async def get_recommended_repositories(
    username: str,
    skills: list[str] | None = Query(default=None, description="Explicit skills to match against"),
    limit: int = Query(default=10, ge=1, le=50, description="Maximum number of repositories to return"),
    cursor: int = Query(default=0, ge=0, description="Offset cursor for pagination"),
    refresh: bool = Query(default=False, description="Bypass cache and fetch fresh GitHub responses"),
):
    validated_username = validate_github_username(username)

    explicit_skills: list[str] | None = None
    if skills is not None:
        explicit_skills = []
        for s in skills:
            parts = [p.strip() for p in s.split(",") if p.strip()]
            for p in parts:
                if not is_valid_skill(p):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Invalid skill: '{p}'. Skills must be 1-50 alphanumeric characters or standard symbols (+, #, ., -, space).",
                    )
                if p not in explicit_skills:
                    explicit_skills.append(p)

    if explicit_skills is not None and len(explicit_skills) == 0:
        return {
            "username": validated_username,
            "skills": [],
            "repositories": [],
            "total": 0,
            "next_cursor": None,
            "limit": limit,
        }

    repositories = await get_user_repositories(validated_username, refresh=refresh)
    if repositories is None:
        raise HTTPException(status_code=404, detail="GitHub user not found")

    skill_data = analyze_skills(repositories)

    if explicit_skills is not None:
        user_skills = explicit_skills
        repo_skill_map = {
            skill["name"].lower(): skill["repository_count"] for skill in skill_data["skills"]
        }
        max_count = max(repo_skill_map.values(), default=1)
        weighted_skills = [
            {
                "name": skill,
                "weight": repo_skill_map.get(skill.lower(), max_count) / max_count,
            }
            for skill in user_skills
        ]
    else:
        user_skills = [skill["name"] for skill in skill_data["skills"]]
        max_count = max(
            (skill["repository_count"] for skill in skill_data["skills"]),
            default=1,
        )
        weighted_skills = [
            {
                "name": skill["name"],
                "weight": skill["repository_count"] / max_count,
            }
            for skill in skill_data["skills"]
        ]

    if not user_skills:
        return {
            "username": validated_username,
            "skills": [],
            "repositories": [],
            "total": 0,
            "next_cursor": None,
            "limit": limit,
        }

    found_issues: list[dict[str, Any]] = []
    for skill in user_skills[:5]:
        try:
            result = await search_cached_issues(
                language=skill,
                label="good first issue",
                per_page=10,
                refresh=refresh,
            )
            found_issues.extend(result.get("issues", []))
        except GitHubRateLimitError:
            raise
        except Exception:
            continue

    candidate_repo_names = [
        iss.get("repository", "") for iss in found_issues if iss.get("repository")
    ]
    repo_metadata_map = await fetch_metadata_for_repositories(
        candidate_repo_names,
        refresh=refresh,
    )

    ranked_repos = rank_repositories(
        issues=found_issues,
        user_skills=weighted_skills,
        repo_metadata_map=repo_metadata_map,
    )

    total_count = len(ranked_repos)
    page_repos = ranked_repos[cursor : cursor + limit]
    next_cursor = cursor + len(page_repos) if cursor + len(page_repos) < total_count else None

    return {
        "username": validated_username,
        "skills": user_skills,
        "repositories": page_repos,
        "total": total_count,
        "next_cursor": next_cursor,
        "limit": limit,
    }
