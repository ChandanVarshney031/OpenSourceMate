# Mock API & Offline Frontend Development (Issue #136)

## Overview

OpenSourceMate provides a complete mock API layer for offline, backend-less frontend development. With mock API support enabled, developers can run the entire frontend user interface without running the FastAPI Python server or requiring a GitHub personal access token.

## How to Enable Mock API

### Option 1: Environment Switch (`NEXT_PUBLIC_MOCK_API=1`)

Create or update `.env.local` inside `frontend/`:

```bash
NEXT_PUBLIC_MOCK_API=1
```

Or start the Next.js development server directly with the environment variable (`NEXT_PUBLIC_USE_MOCKS=true` is also supported for backward compatibility):

```bash
cd frontend
NEXT_PUBLIC_MOCK_API=1 npm run dev
```

When enabled in development or test (`process.env.NODE_ENV !== "production"`):

- `typedRequest` in `frontend/utils/apiClient.ts` dynamically intercepts analysis and matching endpoints with `handleMockApiRequest` before invoking `fetch`.
- No live network requests are made to GitHub or `localhost:8000`, and no `GITHUB_TOKEN` is needed.
- **Production build exclusion:** Because the mock branch is guarded by `process.env.NODE_ENV !== "production"`, `npm run build` dead-code-eliminates the mock import and excludes `frontend/mocks/` code from production bundles.

### Option 2: Standalone Lightweight Mock Server

You can also run a standalone mock server on port 8000 that mimics the FastAPI backend:

```bash
cd frontend
npm run mock-server
```

This starts a native Node.js HTTP server at `http://127.0.0.1:8000` supporting all frontend endpoints with CORS enabled.

## Supported Mock Fixtures

| Route                                          | Description                                                                                                                                                                                                                                                                               |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                              | Returns health status with `"mode": "mock"`.                                                                                                                                                                                                                                              |
| `GET /api/github/users/autocomplete`           | Filters mock developer profiles matching `?q=` (`>= 3` chars).                                                                                                                                                                                                                                                             |
| `GET /api/github/users/:username`              | Returns profile metadata for registered fixtures (`octocat`, `octocat-real`, `tiangolo`, `torvalds`, `gaearon`, `newbie-contributor`, `forks-only-dev`, `empty`, `empty-results`, `no-issues`, `alice`) backed by sanitized fixtures in [`fixtures/`](../fixtures/README.md), or deterministic generated profiles. |
| `GET /api/github/users/:username/skills`       | Returns technical skills breakdown with proficiency levels and percentages (`?include_forks=true` supported).                                                                                                                                                                                                               |
| `GET /api/github/users/:username/repositories` | Returns repository lists matching backend `RepositoryListSerializer` metadata (`repository_count`, `total_pages_fetched`, `has_more`, `fetched_at`) plus legacy `count`, with optional `?page=` / `?per_page=` pagination.                                                                                                   |
| `GET /api/github/users/:username/top-repositories`, `/starred-interests`, `/external-prs` | Returns derived top repositories, starred interests, and external PR history (empty for `empty`, `empty-results`, `newbie-contributor`).                                                                                                                                                |
| `GET /api/github/repos/:owner/:repo`           | Returns mock repository details for the repository drawer.                                                                                                                                                                                                                                                                  |
| `GET /api/matching/users/:username/issues`     | Returns matched open-source issues with difficulty, match scores, and `?limit=` / `?cursor=` pagination.                                                                                                                                                                                                                    |
| `GET /api/matching/users/:username/repositories` | Returns mock recommended repositories ranked by skill overlap.                                                                                                                                                                                                                                                            |
| `GET /api/auth/me`, `POST /api/auth/logout`    | Returns unauthenticated guest session state in mock mode.                                                                                                                                                                                                                                                                   |

*(Both `/api/...` and `/api/v1/...` prefixes are supported.)*

### Special Test Usernames for Empty & Error States

To simulate edge cases during frontend development, search for these usernames:

- `empty` or `empty-results`: Simulates a valid user with zero repositories, skills, and matched issues.
- `no-issues`: Simulates a skilled developer whose profile returns zero matching open issues.
- `newbie-contributor`, `forks-only-dev`: Recorded fixtures from `fixtures/` with zero repos and fork-only repos respectively.
- `not-found`, `404`, or `invalid-user`: Simulates a GitHub user HTTP `404` response.
- `rate-limited`, `403`, or `429`: Simulates GitHub rate limiting (`403` / `429`) with `X-RateLimit-Reset`.
- `server-error` or `500`: Simulates an internal server error (HTTP `500`).

## Architecture

```mermaid
flowchart LR
    A[Next.js Frontend] --> B{NODE_ENV !== 'production' and NEXT_PUBLIC_MOCK_API === '1'?}
    B -->|Yes| C[Mock Handler: handleMockApiRequest]
    B -->|No| D[Live FastAPI Backend :8000]
    C --> E[Recorded Fixtures: users, skills, repos, issues]
```
