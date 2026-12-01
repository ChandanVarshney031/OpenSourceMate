# Repository Recommendations Architecture & Ranking Guide

## 1. Overview
Some contributors prefer to pick a welcoming open-source project first and explore its issues afterward. OpenSourceMate provides a **Recommended Repositories** view (Issue #399) that groups open issues by repository, filters out archived projects, and ranks repositories deterministically based on overlap with the contributor's skills.

Each recommended repository card displays:
- **Repository name** (`owner/repo`) and overlap match score
- **Primary language**
- **Open `good first issue` count**
- **Last activity** timestamp and freshness indicator
- **Direct link** to the repository's matching open issues on GitHub, plus a one-click filter for the issue list below

---

## 2. Backend Implementation

### Service (`backend/app/services/repo_recommendation_service.py`)
- **`search_cached_issues`**: Wraps `search_github_issues` with `app.cache.cache` (TTL = `settings.github_cache_ttl`) so repeated queries reuse cached GitHub responses and conserve API rate limits.
- **`get_repository_metadata`**: Fetches `/repos/{owner}/{repo}` using `github_get` (ETag `If-None-Match` conditional caching) and stores metadata (`archived`, `language`, `pushed_at`, `topics`, `stargazers_count`) in the TTL cache.
- **`rank_repositories(issues, user_skills, repo_metadata_map)`**:
  - **Archived exclusion**: Repositories with `archived: true` (in metadata or issue payload) are strictly excluded.
  - **Deterministic ranking**: Scores each repository using weighted skill overlap, primary language match bonus, open `good first issue` count bonus, and recent activity bonus. Ties are broken deterministically by `(-overlap_score, -skill_overlap_count, -good_first_issue_count, -activity_ts, repository.lower())`.

### API Endpoint (`backend/app/api/routes/matching.py`)
- `GET /api/matching/users/{username}/repositories`
  - Supports `skills`, `limit`, `cursor`, and `refresh` query parameters.
  - Returns `{ username, skills, repositories, total, next_cursor, limit }`.

---

## 3. Frontend Implementation
- **Ranking Utility (`frontend/utils/repoRecommendations.ts`)**: `rankRepositoriesFromIssues` provides deterministic client-side repository grouping and ranking from loaded issue recommendations, also excluding any archived repositories.
- **API Client (`frontend/utils/apiClient.ts`)**: `fetchRecommendedRepositories` calls `/api/matching/users/{username}/repositories`.
- **UI Component (`frontend/components/RecommendedRepositoriesList.tsx`)**: Renders responsive repository cards above the issue recommendations list on `frontend/app/page.tsx`.

---

## 4. Testing
- **Backend**: `backend/tests/test_repo_recommendations.py` tests deterministic ranking, tie-breaking, strict exclusion of archived repositories, and TTL cache reuse with mocked GitHub responses.
- **Frontend**: `frontend/__tests__/repoRecommendations.test.tsx` tests client-side deterministic ranking, archived filtering, and `RecommendedRepositoriesList` rendering.
