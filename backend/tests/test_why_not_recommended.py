import unittest
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, patch

from app.cache import cache
from app.services.why_not_recommended_service import (
    check_why_not_recommended,
    evaluate_issue_for_profile,
)
from app.utils.validation import parse_github_issue_or_repo_url


class TestParseGitHubIssueOrRepoUrl(unittest.TestCase):
    def test_accepts_valid_github_repo_and_issue_urls(self):
        repo_parsed = parse_github_issue_or_repo_url("https://github.com/octocat/hello-world/")
        self.assertEqual(repo_parsed["kind"], "repository")
        self.assertEqual(repo_parsed["repository"], "octocat/hello-world")

        issue_parsed = parse_github_issue_or_repo_url(
            "https://www.github.com/vercel/next.js/issues/42"
        )
        self.assertEqual(issue_parsed["kind"], "issue")
        self.assertEqual(issue_parsed["repository"], "vercel/next.js")
        self.assertEqual(issue_parsed["issue_number"], 42)

    def test_rejects_non_github_malformed_and_pr_urls(self):
        invalid_urls = [
            "",
            "   ",
            "github.com/octocat/hello-world",
            "https://gitlab.com/octocat/hello-world",
            "https://evil-github.com/octocat/hello-world",
            "https://github.com/torvalds",
            "https://github.com/explore/topics",
            "https://github.com/octocat/hello-world/pull/15",
            "https://github.com/octocat/hello-world/issues/abc",
            "https://user:pass@github.com/octocat/hello-world",
        ]
        for bad in invalid_urls:
            with self.subTest(url=bad):
                with self.assertRaises(ValueError):
                    parse_github_issue_or_repo_url(bad)


class TestWhyNotRecommendedService(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    async def test_ranked_issue_returns_score_breakdown_and_rank_without_extra_requests(self):
        now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        sample_issue = {
            "id": 501,
            "title": "Add Python FastAPI retry logic",
            "html_url": "https://github.com/acme/api/issues/501",
            "state": "open",
            "language": "Python",
            "labels": ["good first issue", "help wanted"],
            "comments": 2,
            "created_at": now_iso,
            "updated_at": now_iso,
            "body": "### Steps to reproduce\nCheck `app/main.py`.\nExpected behaviour: retry on 503.\n- [ ] Add test",
            "assignee": None,
            "assignees": [],
        }
        sample_repo = {
            "full_name": "acme/api",
            "html_url": "https://github.com/acme/api",
            "language": "Python",
            "archived": False,
            "pushed_at": now_iso,
            "updated_at": now_iso,
            "open_issues_count": 5,
            "topics": ["python", "fastapi"],
        }

        fetch_issue = AsyncMock(return_value=(sample_issue, False))
        fetch_repo = AsyncMock(return_value=(sample_repo, False))

        with (
            patch(
                "app.services.why_not_recommended_service.fetch_github_issue_cached",
                fetch_issue,
            ),
            patch(
                "app.services.why_not_recommended_service.fetch_github_repo_cached",
                fetch_repo,
            ),
        ):
            result = await check_why_not_recommended(
                "https://github.com/acme/api/issues/501",
                user_skills=["Python", "FastAPI"],
            )

        self.assertEqual(result["status"], "ranked")
        self.assertEqual(result["exclusions"], [])
        self.assertIsNotNone(result["score_breakdown"])
        self.assertGreater(result["score_breakdown"]["total_score"], 50)
        self.assertEqual(result["rank_position"], 1)
        fetch_issue.assert_awaited_once()
        fetch_repo.assert_awaited_once()

    def test_excluded_issue_lists_all_matching_exclusion_filters(self):
        old_iso = (datetime.now(UTC) - timedelta(days=200)).isoformat().replace("+00:00", "Z")
        excluded_issue = {
            "id": 502,
            "title": "Rewrite C++ kernel",
            "html_url": "https://github.com/acme/kernel/issues/502",
            "state": "closed",
            "language": "C++",
            "labels": ["enhancement"],
            "comments": 15,
            "created_at": old_iso,
            "updated_at": old_iso,
            "body": "",
            "assignee": {"login": "alice"},
            "assignees": [{"login": "alice"}],
        }
        archived_repo = {
            "full_name": "acme/kernel",
            "language": "C++",
            "archived": True,
            "pushed_at": old_iso,
            "updated_at": old_iso,
            "topics": [],
        }

        result = evaluate_issue_for_profile(
            excluded_issue,
            archived_repo,
            ["Python"],
            language_filter="Python",
            label_filter="good-first-issue",
            exclude_stale=True,
            min_score=70,
        )

        self.assertEqual(result["status"], "excluded")
        self.assertIsNone(result["rank_position"])
        filters = {exc["filter"] for exc in result["exclusions"]}
        self.assertTrue(
            {"closed", "assigned", "archived", "age", "language", "preferences"}.issubset(filters)
        )

    async def test_not_found_issue_and_not_found_repo_return_not_found(self):
        with (
            patch(
                "app.services.why_not_recommended_service.fetch_github_issue_cached",
                AsyncMock(return_value=(None, False)),
            ),
            patch(
                "app.services.why_not_recommended_service.fetch_github_repo_cached",
                AsyncMock(return_value=(None, False)),
            ),
        ):
            missing_issue = await check_why_not_recommended(
                "https://github.com/acme/missing/issues/999",
                user_skills=["Python"],
            )
            missing_repo = await check_why_not_recommended(
                "https://github.com/acme/missing",
                user_skills=["Python"],
            )

        self.assertEqual(missing_issue["status"], "not_found")
        self.assertIn("not found", missing_issue["summary"].lower())
        self.assertEqual(missing_repo["status"], "not_found")
        self.assertIn("not found", missing_repo["summary"].lower())

    async def test_cached_issue_and_repo_avoid_extra_github_api_requests(self):
        now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        cache.set(
            "github:issue:acme/cached-repo:7",
            {
                "id": 7,
                "title": "Cached Python issue",
                "html_url": "https://github.com/acme/cached-repo/issues/7",
                "state": "open",
                "language": "Python",
                "labels": ["good first issue"],
                "comments": 1,
                "created_at": now_iso,
                "updated_at": now_iso,
                "body": "Details",
                "assignee": None,
                "assignees": [],
            },
            300,
        )
        cache.set(
            "github:repo-metadata:acme/cached-repo",
            {
                "full_name": "acme/cached-repo",
                "html_url": "https://github.com/acme/cached-repo",
                "language": "Python",
                "archived": False,
                "pushed_at": now_iso,
                "updated_at": now_iso,
                "open_issues_count": 3,
                "topics": ["python"],
            },
            300,
        )

        # Even without any GitHub network layer loaded, cache hit succeeds cleanly
        result = await check_why_not_recommended(
            "https://github.com/acme/cached-repo/issues/7",
            user_skills=["Python"],
        )

        self.assertEqual(result["status"], "ranked")
        self.assertTrue(result["cached"])


if __name__ == "__main__":
    unittest.main()
