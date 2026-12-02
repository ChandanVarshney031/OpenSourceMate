from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.cache import cache
from app.services.repo_recommendation_service import (
    get_repository_metadata,
    rank_repositories,
    search_cached_issues,
)


def _iso_days_ago(days: int) -> str:
    return (datetime.now(UTC) - timedelta(days=days)).isoformat().replace("+00:00", "Z")


class TestRankRepositories:
    def test_ranks_repositories_deterministically_by_skill_overlap(self):
        user_skills = [
            {"name": "Python", "weight": 1.0},
            {"name": "FastAPI", "weight": 0.9},
            {"name": "Docker", "weight": 0.5},
        ]

        issues = [
            {
                "id": 101,
                "title": "Add async middleware docs for FastAPI",
                "repository": "tiangolo/fastapi",
                "url": "https://github.com/tiangolo/fastapi/issues/101",
                "state": "open",
                "labels": ["good first issue", "docs"],
                "updated_at": _iso_days_ago(2),
                "language": "Python",
            },
            {
                "id": 102,
                "title": "Improve Docker compose setup in FastAPI template",
                "repository": "tiangolo/fastapi",
                "url": "https://github.com/tiangolo/fastapi/issues/102",
                "state": "open",
                "labels": ["good first issue"],
                "updated_at": _iso_days_ago(1),
                "language": "Python",
            },
            {
                "id": 201,
                "title": "Fix typo in README",
                "repository": "pallets/flask",
                "url": "https://github.com/pallets/flask/issues/201",
                "state": "open",
                "labels": ["good first issue"],
                "updated_at": _iso_days_ago(20),
                "language": "Python",
            },
            {
                "id": 301,
                "title": "Update Go module dependencies",
                "repository": "golang/go",
                "url": "https://github.com/golang/go/issues/301",
                "state": "open",
                "labels": ["good first issue"],
                "updated_at": _iso_days_ago(5),
                "language": "Go",
            },
        ]

        repo_meta = {
            "tiangolo/fastapi": {
                "full_name": "tiangolo/fastapi",
                "html_url": "https://github.com/tiangolo/fastapi",
                "description": "FastAPI framework, high performance, easy to learn",
                "language": "Python",
                "archived": False,
                "pushed_at": _iso_days_ago(1),
                "topics": ["python", "fastapi", "docker"],
                "stargazers_count": 75000,
            },
            "pallets/flask": {
                "full_name": "pallets/flask",
                "html_url": "https://github.com/pallets/flask",
                "description": "The Python micro framework",
                "language": "Python",
                "archived": False,
                "pushed_at": _iso_days_ago(20),
                "topics": ["python", "flask"],
                "stargazers_count": 67000,
            },
            "golang/go": {
                "full_name": "golang/go",
                "html_url": "https://github.com/golang/go",
                "description": "The Go programming language",
                "language": "Go",
                "archived": False,
                "pushed_at": _iso_days_ago(5),
                "topics": ["go"],
                "stargazers_count": 120000,
            },
        }

        ranked = rank_repositories(issues, user_skills, repo_meta)
        reversed_ranked = rank_repositories(list(reversed(issues)), user_skills, repo_meta)

        assert [r["repository"] for r in ranked] == [
            "tiangolo/fastapi",
            "pallets/flask",
            "golang/go",
        ]
        # Deterministic regardless of input order
        assert [r["repository"] for r in ranked] == [r["repository"] for r in reversed_ranked]

        top = ranked[0]
        assert top["good_first_issue_count"] == 2
        assert top["primary_language"] == "Python"
        assert top["last_activity"] is not None
        assert top["issues_url"] == (
            "https://github.com/tiangolo/fastapi/issues"
            "?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22"
        )
        assert "fastapi" in top["matched_skills"]
        assert "python" in top["matched_skills"]
        assert "docker" in top["matched_skills"]
        assert len(top["matching_issues"]) == 2

    def test_archived_repositories_are_never_shown(self):
        user_skills = ["Python", "TypeScript"]
        issues = [
            {
                "id": 1,
                "title": "Fix Python parser",
                "repository": "legacy/archived-repo",
                "url": "https://github.com/legacy/archived-repo/issues/1",
                "state": "open",
                "labels": ["good first issue"],
                "updated_at": _iso_days_ago(1),
                "language": "Python",
            },
            {
                "id": 2,
                "title": "Add TypeScript types",
                "repository": "active/repo",
                "url": "https://github.com/active/repo/issues/2",
                "state": "open",
                "labels": ["good first issue"],
                "updated_at": _iso_days_ago(2),
                "language": "TypeScript",
            },
            {
                "id": 3,
                "title": "Inline archived flag",
                "repository": "legacy/inline-archived",
                "url": "https://github.com/legacy/inline-archived/issues/3",
                "state": "open",
                "labels": ["good first issue"],
                "updated_at": _iso_days_ago(1),
                "language": "Python",
                "archived": True,
            },
        ]

        repo_meta = {
            "legacy/archived-repo": {
                "full_name": "legacy/archived-repo",
                "language": "Python",
                "archived": True,
                "pushed_at": _iso_days_ago(1),
            },
            "active/repo": {
                "full_name": "active/repo",
                "language": "TypeScript",
                "archived": False,
                "pushed_at": _iso_days_ago(2),
            },
        }

        ranked = rank_repositories(issues, user_skills, repo_meta)
        repo_names = [r["repository"] for r in ranked]
        assert repo_names == ["active/repo"]
        assert "legacy/archived-repo" not in repo_names
        assert "legacy/inline-archived" not in repo_names

    def test_tie_breaking_is_deterministic(self):
        user_skills = ["Python"]
        same_time = _iso_days_ago(3)
        issues = [
            {
                "id": 10,
                "title": "Issue in zeta",
                "repository": "org/zeta",
                "url": "https://github.com/org/zeta/issues/10",
                "state": "open",
                "labels": ["good first issue"],
                "updated_at": same_time,
                "language": "Python",
            },
            {
                "id": 11,
                "title": "Issue in alpha",
                "repository": "org/alpha",
                "url": "https://github.com/org/alpha/issues/11",
                "state": "open",
                "labels": ["good first issue"],
                "updated_at": same_time,
                "language": "Python",
            },
        ]

        ranked = rank_repositories(issues, user_skills)
        assert [r["repository"] for r in ranked] == ["org/alpha", "org/zeta"]


class TestCachingBehavior:
    @pytest.mark.asyncio
    async def test_search_cached_issues_reuses_cache(self):
        cache.clear()
        mock_payload = {"total_count": 1, "issues": [{"id": 1, "repository": "org/repo"}]}

        with patch(
            "app.services.repo_recommendation_service.search_github_issues",
            new=AsyncMock(return_value=mock_payload),
        ) as mock_search:
            first = await search_cached_issues(language="Python", label="good first issue", per_page=10)
            second = await search_cached_issues(language="Python", label="good first issue", per_page=10)

            assert first == mock_payload
            assert second == mock_payload
            assert mock_search.await_count == 1

    @pytest.mark.asyncio
    async def test_get_repository_metadata_reuses_cache(self):
        cache.clear()
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "full_name": "tiangolo/fastapi",
            "html_url": "https://github.com/tiangolo/fastapi",
            "description": "FastAPI",
            "language": "Python",
            "archived": False,
            "pushed_at": _iso_days_ago(1),
            "updated_at": _iso_days_ago(1),
            "stargazers_count": 70000,
            "open_issues_count": 50,
            "topics": ["python", "fastapi"],
        }

        with patch(
            "app.services.repo_recommendation_service.github_get",
            new=AsyncMock(return_value=mock_resp),
        ) as mock_get:
            first = await get_repository_metadata("tiangolo/fastapi")
            second = await get_repository_metadata("tiangolo/fastapi")

            assert first is not None
            assert first["full_name"] == "tiangolo/fastapi"
            assert second == first
            assert mock_get.await_count == 1
