import unittest
from unittest.mock import AsyncMock, patch

from app.cache import cache
from app.services.similar_issues_service import (
    MAX_SIMILAR_LIMIT,
    extract_title_keywords,
    find_similar_issues,
    rank_similar_issues,
    score_issue_similarity,
)

SOURCE_ISSUE = {
    "id": 1001,
    "title": "Add accessibility keyboard shortcut documentation",
    "repository": "acme/docs-site",
    "url": "https://github.com/acme/docs-site/issues/1001",
    "state": "open",
    "language": "TypeScript",
    "labels": ["good first issue", "docs"],
    "topics": ["accessibility", "nextjs"],
}

FIXTURE_CANDIDATES = [
    # Self (must NEVER be returned)
    dict(SOURCE_ISSUE),
    # Duplicate URL (must NEVER be returned even with different id)
    {
        **SOURCE_ISSUE,
        "id": 99999,
    },
    # Closed issue (must NEVER be returned)
    {
        "id": 2000,
        "title": "Update TypeScript docs shortcut guide",
        "repository": "acme/other-repo",
        "url": "https://github.com/acme/other-repo/issues/2000",
        "state": "closed",
        "language": "TypeScript",
        "labels": ["docs"],
        "topics": ["accessibility"],
    },
    # Strong match: same language, shared label 'docs', shared topic 'accessibility', title keyword
    {
        "id": 1002,
        "title": "Improve accessibility documentation examples",
        "repository": "vercel/next.js",
        "url": "https://github.com/vercel/next.js/issues/1002",
        "state": "open",
        "language": "TypeScript",
        "labels": ["docs", "help wanted"],
        "topics": ["accessibility", "react"],
    },
    # Medium match: same language + label 'docs'
    {
        "id": 1003,
        "title": "Document API client configuration",
        "repository": "acme/sdk",
        "url": "https://github.com/acme/sdk/issues/1003",
        "state": "open",
        "language": "TypeScript",
        "labels": ["docs"],
        "topics": ["sdk"],
    },
    # Match via topic + keyword only
    {
        "id": 1004,
        "title": "Keyboard focus indicator on drawer",
        "repository": "acme/ui",
        "url": "https://github.com/acme/ui/issues/1004",
        "state": "open",
        "language": "CSS",
        "labels": ["ui"],
        "topics": ["nextjs"],
    },
    # Additional matches to verify cap
    {
        "id": 1005,
        "title": "Translate accessibility checklist",
        "repository": "acme/i18n",
        "url": "https://github.com/acme/i18n/issues/1005",
        "state": "open",
        "language": "TypeScript",
        "labels": ["enhancement"],
        "topics": ["i18n"],
    },
    {
        "id": 1006,
        "title": "Add keyboard shortcuts table",
        "repository": "acme/cli",
        "url": "https://github.com/acme/cli/issues/1006",
        "state": "open",
        "language": "TypeScript",
        "labels": ["good first issue"],
        "topics": ["cli"],
    },
    {
        "id": 1007,
        "title": "Add TypeScript helper types",
        "repository": "acme/types",
        "url": "https://github.com/acme/types/issues/1007",
        "state": "open",
        "language": "TypeScript",
        "labels": ["types"],
        "topics": ["tooling"],
    },
    # Zero shared traits (must NOT be returned)
    {
        "id": 1008,
        "title": "Upgrade PostgreSQL vacuum worker",
        "repository": "db/postgres-tools",
        "url": "https://github.com/db/postgres-tools/issues/1008",
        "state": "open",
        "language": "Rust",
        "labels": ["performance"],
        "topics": ["database"],
    },
]


class TestSimilarIssuesSimilarity(unittest.TestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    def test_extract_title_keywords_ignores_stopwords(self):
        keywords = extract_title_keywords("Fix the bug for TypeScript documentation in CLI")
        self.assertEqual(keywords, ["typescript", "documentation", "cli"])

    def test_excludes_source_closed_and_unrelated_issues(self):
        ranked = rank_similar_issues(SOURCE_ISSUE, FIXTURE_CANDIDATES, limit=10)
        returned_ids = {item["id"] for item in ranked}

        self.assertNotIn(SOURCE_ISSUE["id"], returned_ids)
        self.assertNotIn(99999, returned_ids)
        self.assertNotIn(2000, returned_ids)
        self.assertNotIn(1008, returned_ids)

    def test_each_result_explains_shared_traits_and_respects_cap(self):
        ranked = rank_similar_issues(SOURCE_ISSUE, FIXTURE_CANDIDATES, limit=25)

        self.assertLessEqual(len(ranked), MAX_SIMILAR_LIMIT)
        self.assertEqual(len(ranked), MAX_SIMILAR_LIMIT)
        self.assertEqual(ranked[0]["id"], 1002)

        for item in ranked:
            self.assertGreater(item["similarity_score"], 0)
            self.assertTrue(item["shared_traits"])
            self.assertTrue(item["shared_traits_summary"])

        self.assertIn("same language (TypeScript)", ranked[0]["shared_traits"])
        self.assertIn("label: docs", ranked[0]["shared_traits"])
        self.assertIn("same language (TypeScript)", ranked[0]["shared_traits_summary"])
        self.assertIn("label: docs", ranked[0]["shared_traits_summary"])

    def test_score_issue_similarity_returns_none_without_shared_traits(self):
        unrelated = FIXTURE_CANDIDATES[-1]
        self.assertIsNone(score_issue_similarity(SOURCE_ISSUE, unrelated))


class TestSimilarIssuesCaching(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    async def test_caches_similar_issues_by_issue_id(self):
        mock_search = AsyncMock(
            return_value={
                "total_count": len(FIXTURE_CANDIDATES),
                "issues": FIXTURE_CANDIDATES,
            }
        )

        with patch(
            "app.services.similar_issues_service.fetch_candidate_issues",
            mock_search,
        ):
            first = await find_similar_issues(SOURCE_ISSUE, limit=3)
            self.assertFalse(first["cached"])
            self.assertEqual(first["limit"], 3)
            self.assertEqual(len(first["similar_issues"]), 3)
            first_call_count = mock_search.call_count
            self.assertGreaterEqual(first_call_count, 1)

            second = await find_similar_issues(SOURCE_ISSUE, limit=3)
            self.assertTrue(second["cached"])
            self.assertEqual(second["similar_issues"], first["similar_issues"])
            self.assertEqual(mock_search.call_count, first_call_count)

            refreshed = await find_similar_issues(SOURCE_ISSUE, limit=3, refresh=True)
            self.assertFalse(refreshed["cached"])
            self.assertGreater(mock_search.call_count, first_call_count)


if __name__ == "__main__":
    unittest.main()
