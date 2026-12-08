# Architecture Guide: From Username to Recommendations

This guide explains how **OpenSourceMate** turns a GitHub username into analyzed skills and ranked open-source recommendations, which backend services talk to GitHub, where scoring happens, and what gets cached in the browser and on the server.

> All file paths and symbol names below match the current codebase so you can search for them directly. For historical design rationale, see [docs/adr/](adr/) and [ARCHITECTURE.md](../ARCHITECTURE.md).

---

## 1. End-to-End System Overview

OpenSourceMate uses a decoupled **Next.js App Router** frontend (`frontend/`) and **FastAPI** backend (`backend/`), backed by two caching layers (`frontend/public/sw.js` + `localStorage` on the client, and `TTLCache` + ETag conditional requests in `backend/app/cache.py` on the server).

```mermaid
flowchart TD
    subgraph Browser["Frontend Browser (Next.js App Router)"]
        Page["frontend/app/page.tsx"]
        Validator["frontend/utils/validation.ts"]
        ApiClient["frontend/utils/apiClient.ts"]
        SW["Service Worker (frontend/public/sw.js)"]
        OfflineStore["frontend/utils/offlineStorage.ts"]
        LocalStore["Browser localStorage (recent searches, bookmarks, theme, preferences)"]
        ContribWall["frontend/utils/githubContributors.ts"]

        Page --> Validator
        Validator --> ApiClient
        Page --> OfflineStore
        Page --> LocalStore
        ApiClient --> SW
    end

    subgraph Backend["FastAPI Backend (backend/app/main.py)"]
        Middleware["Middleware Stack (SecurityHeaders, CORS, Logging, RateLimit, AuthContext)"]
        Routers["API Routers (/api/v1/* and /api/*)"]
        Cache["In-Process TTLCache + ETag Store (backend/app/cache.py)"]

        Middleware --> Routers
        Routers --> Cache
    end

    subgraph GitHubCallers["Backend Services Calling GitHub"]
        GHService["backend/app/services/github_service.py"]
        IssueService["backend/app/services/issue_service.py"]
        RepoRecService["backend/app/services/repo_recommendation_service.py"]
        AutocompleteService["backend/app/services/autocomplete_service.py"]
        StarredService["backend/app/services/starred_service.py"]
        FriendlinessService["backend/app/services/friendliness_service.py"]
        AuthRoute["backend/app/api/routes/auth.py"]
    end

    subgraph ComputeServices["Pure Compute & AI Services (No GitHub Calls)"]
        SkillService["backend/app/services/skill_service.py"]
        MatchingService["backend/app/services/matching_service.py"]
        EmbeddingService["backend/app/services/embedding_service.py"]
        IssueSkillService["backend/app/services/issue_skill_service.py"]
        TextSkillService["backend/app/services/text_skill_service.py"]
        ProgramService["backend/app/services/program_service.py"]
        AIService["backend/app/ai/ai_service.py"]
    end

    subgraph External["External APIs"]
        GitHubAPI["GitHub REST API v3 (api.github.com)"]
        OpenAIAPI["OpenAI API (Optional AI_API_KEY)"]
    end

    ApiClient -->|"HTTP JSON with AbortSignal + Retry"| Middleware
    Routers --> GitHubCallers
    Routers --> ComputeServices
    GHService --> Cache
    GitHubCallers -->|"HTTPS + Bearer Token + If-None-Match"| GitHubAPI
    ContribWall -->|"Direct Public Fetch (Contributors Wall)"| GitHubAPI
    AIService -.->|"Optional LLM Explanation"| OpenAIAPI
```

---

## 2. Request Flow: How a Username Becomes Recommendations

When a contributor enters a username on `frontend/app/page.tsx` (`analyzeProfile`) or opens a shareable URL `/u/[username]`, requests pass through client validation, `frontend/utils/apiClient.ts`, FastAPI middleware in `backend/app/main.py`, and the backend GitHub/scoring pipeline.

> All primary backend routes are mounted under both `/api/v1/*` (canonical) and `/api/*` (legacy-compatible) in `backend/app/main.py`. `frontend/utils/apiClient.ts` currently calls `/api/*` paths.

```mermaid
sequenceDiagram
    autonumber
    actor User as Contributor
    participant UI as frontend/app/page.tsx
    participant Client as frontend/utils/apiClient.ts
    participant API as backend/app/main.py
    participant GHRoute as routes/github.py
    participant MatchRoute as routes/matching.py
    participant GHService as services/github_service.py
    participant IssueService as services/issue_service.py
    participant Cache as app/cache.py TTLCache
    participant Skill as services/skill_service.py
    participant Match as services/matching_service.py
    participant AI as ai/ai_service.py
    participant GH as api.github.com

    User->>UI: Submit username in analyzeProfile()
    UI->>UI: validateGitHubUsername() and check navigator.onLine
    UI->>Client: createSearchSignal() aborts prior in-flight request

    par Optional External PR History
        UI->>Client: fetchExternalPrs(username)
        Client->>GHRoute: GET /api/github/users/{username}/external-prs
        GHRoute->>GHService: fetch_merged_external_pull_requests()
        GHService->>GH: GET /search/issues on cache miss
    and Profile Fetch
        UI->>Client: fetchUserProfile(username)
        Client->>API: GET /api/github/users/{username}
        API->>GHRoute: get_user()
        GHRoute->>GHService: get_github_user()
        GHService->>Cache: Check github:user:{username}
        alt Cache Miss
            GHService->>GH: GET /users/{username} with If-None-Match ETag
            GH-->>GHService: 200 OK or 304 Not Modified
            GHService->>Cache: Store payload with TTL 300s
        end
        GHRoute-->>UI: ExtendedGitHubUserProfileSerializer
    end

    UI->>Client: fetchUserSkills(username)
    Client->>GHRoute: GET /api/github/users/{username}/skills
    GHRoute->>GHService: get_user_repositories() paginated up to 3 pages / 300 repos
    GHService->>GH: GET /users/{username}/repos?per_page=100
    GHRoute->>GHService: get_repository_details() top 5 non-fork repos, Semaphore=5
    GHService->>GH: GET /repos/{full_name}/languages and manifest contents
    GHRoute->>Skill: analyze_skills(repositories, repo_details)
    Skill-->>GHRoute: Skills, groups, capped evidence, proficiency
    GHRoute-->>UI: UserSkillsSerializer

    UI->>Client: fetchMatchedIssues(username, skills, program, limit, cursor)
    Client->>MatchRoute: GET /api/matching/users/{username}/issues
    MatchRoute->>GHService: get_user_repositories() hits TTL cache
    MatchRoute->>Skill: analyze_skills()
    loop Top 5 user skills
        MatchRoute->>IssueService: search_github_issues(language, label)
        IssueService->>GHService: github_get(/search/issues)
        GHService->>GH: GET /search/issues
    end
    MatchRoute->>Match: build_idf() and calculate_issue_score()
    MatchRoute->>AI: generate_issue_match_explanation()
    MatchRoute-->>UI: Ranked, paginated recommendations

    UI->>UI: saveLastAnalysisResult() to localStorage and render IssueCard list
```

### Middleware & Auth Token Flow (`backend/app/main.py`)

Every request entering FastAPI passes through middleware registered in `backend/app/main.py` (outermost to innermost):
1. `SecurityHeadersMiddleware` (`backend/app/middleware/security_headers.py`) — attaches CSP, HSTS, and security headers (including on 429/CORS responses).
2. `CORSMiddleware` — validates allowed origins from `Settings.cors_origins` (`backend/app/config.py`).
3. `TrustedHostMiddleware` — enforced when `ALLOWED_HOSTS` is restricted.
4. `oauth_session_context_middleware` (`backend/app/main.py`) & `UserTokenContextMiddleware` (`backend/app/middleware/auth_context.py`) — reads the `HttpOnly` session cookie (`session_service.py` / `auth_service.py`) and binds any signed-in visitor's GitHub OAuth token to a request-scoped `ContextVar` so `github_get()` uses the user's quota instead of the shared server token.
5. `StructuredLoggingMiddleware` (`backend/app/middleware/logging.py`) — emits JSON request logs with request IDs and latencies.
6. `IPRateLimitMiddleware` (`backend/app/middleware/rate_limit.py`) — sliding-window per-IP protection (`api_rate_limit_per_minute`, `api_rate_limit_burst`).

---

## 3. Main Backend Services (GitHub Callers vs. Compute Services)

New contributors often ask: **"Which modules actually make network calls to GitHub?"**

All backend GitHub REST API calls (except `/api/auth/*` OAuth exchange in `backend/app/api/routes/auth.py` and `/rate_limit` diagnostics / external PR search client calls in `github_service.py`) flow through **`github_get()`** in `backend/app/services/github_service.py`. That single choke point handles timeouts, exponential-backoff retries on 5xx/network errors, `GitHubRateLimitError` detection (`429` or `403` with `X-RateLimit-Remaining: 0`), `If-None-Match` ETag revalidation, and metrics recording (`backend/app/services/metrics_service.py`).

```mermaid
flowchart LR
    subgraph Routes["API Routes (backend/app/api/routes/)"]
        R_GitHub["github.py"]
        R_Matching["matching.py"]
        R_Issues["issues.py"]
        R_Friendliness["friendliness.py"]
        R_Auth["auth.py"]
        R_AI["ai.py"]
        R_Text["text_skills.py"]
    end

    subgraph Callers["Services That Call GitHub"]
        S_GitHub["github_service.py (github_get, user, repos, details, external PRs)"]
        S_Issue["issue_service.py (/search/issues)"]
        S_RepoRec["repo_recommendation_service.py (/repos metadata + cached search)"]
        S_Auto["autocomplete_service.py (/search/users)"]
        S_Starred["starred_service.py (/users/{u}/starred)"]
        S_Friend["friendliness_service.py (/repos, /community/profile, /commits, /issues)"]
    end

    subgraph Pure["Pure Compute & Optional AI Services"]
        S_Skill["skill_service.py"]
        S_Match["matching_service.py"]
        S_Embed["embedding_service.py"]
        S_IssueSkill["issue_skill_service.py"]
        S_TextSkill["text_skill_service.py"]
        S_Program["program_service.py"]
        S_AI["ai/ai_service.py"]
    end

    GH["api.github.com"]

    R_GitHub --> S_GitHub
    R_GitHub --> S_Skill
    R_GitHub --> S_Auto
    R_GitHub --> S_Starred

    R_Matching --> S_GitHub
    R_Matching --> S_Skill
    R_Matching --> S_Issue
    R_Matching --> S_Match
    R_Matching --> S_Embed
    R_Matching --> S_RepoRec
    R_Matching --> S_Program
    R_Matching --> S_AI

    R_Issues --> S_Issue
    R_Friendliness --> S_Friend
    R_AI --> S_AI
    R_Text --> S_TextSkill

    S_Issue --> S_GitHub
    S_RepoRec --> S_GitHub
    S_RepoRec --> S_Issue
    S_Auto --> S_GitHub
    S_Starred --> S_GitHub
    S_Friend --> S_GitHub

    S_GitHub --> GH
    R_Auth -->|"OAuth authorize/token/user"| GH
```

### Backend Module Reference

| Module Path | Calls GitHub? | Primary Responsibility |
| :--- | :--- | :--- |
| `backend/app/services/github_service.py` | **Yes** | Shared `httpx.AsyncClient`, `github_get()` (ETag + retries + rate-limit handling), `get_github_user()`, paginated `get_user_repositories()`, concurrent `get_repository_details()`, `get_github_diagnostics()`, `fetch_merged_external_pull_requests()` |
| `backend/app/services/issue_service.py` | **Yes** (via `github_get`) | `search_github_issues()` queries `/search/issues` with language, label, and keyword filters and truncates issue bodies (`MAX_BODY_LENGTH = 1000`) |
| `backend/app/services/repo_recommendation_service.py` | **Yes** (via `github_get` / `search_github_issues`) | `get_repository_metadata()`, `search_cached_issues()`, `fetch_metadata_for_repositories()`, and pure deterministic `rank_repositories()` |
| `backend/app/services/autocomplete_service.py` | **Yes** (via `github_get`) | `autocomplete_github_users()` searches `/search/users` for queries `>= 3` chars with dedicated 600s `TTLCache` |
| `backend/app/services/starred_service.py` | **Yes** (via `github_get`) | `get_user_starred_interests()` aggregates languages and topics from `/users/{username}/starred` |
| `backend/app/services/friendliness_service.py` | **Yes** (via `github_get`) | `evaluate_contributor_friendliness()` inspects repo health files, recent commits, good first issues, and median issue response hours |
| `backend/app/api/routes/auth.py` | **Yes** | Exchanges OAuth code for token and calls `/user`; delegates cookie signing/session lookup to `auth_service.py` and `session_service.py` |
| `backend/app/services/skill_service.py` | **No** | `analyze_skills()`, `calculate_proficiency()`, noise filtering & ecosystem grouping using `backend/app/data/skill_mappings.json` |
| `backend/app/services/matching_service.py` | **No** | `build_idf()`, `calculate_issue_score()`, and `categorize_issue_freshness()` |
| `backend/app/services/embedding_service.py` | **No** | Optional `sentence-transformers` (`all-MiniLM-L6-v2`) cosine similarity (`similarities()`) when `OSM_USE_EMBEDDINGS=true` |
| `backend/app/services/issue_skill_service.py` | **No** | Rule-based skill extraction from issue title, labels, and body via `backend/app/data/issue_skill_keywords.json` |
| `backend/app/services/text_skill_service.py` | **No** | In-memory skill extraction for pasted resume/bio text (`POST /api/v1/skills/analyze-text`) |
| `backend/app/services/program_service.py` | **No** | Loads contributor program filters (`backend/app/data/programs.json`) and matches issues via `issue_matches_program()` |
| `backend/app/ai/ai_service.py` | **No** (Optional OpenAI) | Generates grounded explanations via `generate_issue_match_explanation()` with deterministic fallback `build_template_explanation()` |
| `backend/app/cache.py` | **No** | Shared `TTLCache` storing both expiring values (`_store`) and HTTP ETags (`_etag_store`) |

> **Frontend direct GitHub call:** The homepage Contributors Wall (`frontend/utils/githubContributors.ts`) fetches `https://api.github.com/repos/Muskankr/OpenSourceMate/contributors?per_page=100` directly from the browser using unauthenticated GitHub REST API requests (60 requests/hour/IP).

---

## 4. Where Scoring Happens: The Scoring & Ranking Pipeline

Scoring occurs in **four distinct places**: three on the backend (skills, issues, repositories) and optional client-side re-ranking / friendliness scoring in the frontend.

```mermaid
flowchart TD
    Repos["User Public Repositories (get_user_repositories + get_repository_details)"] --> SkillAnalyze["skill_service.py: analyze_skills()"]

    subgraph Stage1["1. Skill Extraction & Proficiency (skill_service.py)"]
        SkillAnalyze --> Signals["Aggregate primary languages, byte shares, topics, and package manifests"]
        Signals --> FilterNoise["Ignore noise languages & map groups (skill_mappings.json)"]
        FilterNoise --> Proficiency["calculate_proficiency(): Breadth + Depth + Recency -> Learning / Comfortable / Strong"]
        Proficiency --> Weights["Normalize weight = repository_count / max_count"]
    end

    Weights --> Top5["Take top 5 skills & query search_github_issues()"]
    Top5 --> Pool["Candidate Open Issues Pool"]

    subgraph Stage2["2. Issue Compatibility Scoring (matching_service.py)"]
        Pool --> IDF["build_idf(issues, weighted_skills)"]
        Pool -.->|"If OSM_USE_EMBEDDINGS=true"| Embed["embedding_service.py: similarities() -> up to 25 pts"]
        IDF --> ScoreFn["calculate_issue_score()"]
        Embed -.-> ScoreFn

        ScoreFn --> LangPts["Language in user skills: round(40 * skill_weight) pts"]
        ScoreFn --> TextPts["TF-IDF weighted term overlap (title 3x, labels/repo 2x, body 1x): max 30 pts"]
        ScoreFn --> LabelPts["Labels: 'good first issue' (+25), 'help wanted' (+15)"]
        ScoreFn --> ActivityPts["Updated recency: <=30d (+10), <=90d (+5) & categorize_issue_freshness()"]
        ScoreFn --> CommentPts["Comments <= 10 (+10)"]

        LangPts --> SumScore["Sum -> keep _raw_score for tie-breaking, cap score at 100"]
        TextPts --> SumScore
        LabelPts --> SumScore
        ActivityPts --> SumScore
        CommentPts --> SumScore
    end

    SumScore --> Dedupe["routes/matching.py: Deduplicate by issue id, optionally exclude_stale, sort by (_raw_score, id) desc"]
    Dedupe --> Paginate["Cursor pagination (cursor, limit) + ai_service.py: generate_issue_match_explanation()"]
    Paginate --> UIFlow

    subgraph Stage3["3. Repository Ranking (repo_recommendation_service.py)"]
        Pool --> FetchMeta["fetch_metadata_for_repositories() (excluding archived)"]
        FetchMeta --> RankRepos["rank_repositories(): skill overlap + primary language + GFI count + activity"]
    end

    subgraph Stage4["4. Frontend Re-Ranking, Filtering & Friendliness"]
        UIFlow["frontend/app/page.tsx"] --> LearnMode["learningMode.ts: rankIssuesForLearningMode()"]
        LearnMode --> Filters["Client filters: language, label, program, minScore, searchQuery, hiddenIds"]
        Filters --> Cards["IssueCard.tsx + FriendlinessBadge.tsx"]
        Cards --> FriendScore["repoFriendliness.ts: calculateFriendlinessScore() (0-100)"]
    end
```

### Key Scoring Formulas & Constants

1. **Skill Proficiency (`backend/app/services/skill_service.py` -> `calculate_proficiency`)**:
   - Evaluates **Breadth** (`repository_count`: `>= 5` -> 3 pts, `>= 2` -> 2 pts, else 1 pt), **Depth** (`percentage`: `>= 40%` -> 3 pts, `>= 15%` -> 2 pts, else 1 pt), and **Recency** (`days_ago <= 90` -> 3 pts) to assign `"Learning"`, `"Comfortable"`, or `"Strong"`, plus normalized skill `weight`.
2. **Issue Match Score (`backend/app/services/matching_service.py` -> `calculate_issue_score`)**:
   - Primary language match: `round(40 * skills[issue_language])`
   - Weighted keyword/TF-IDF overlap (`title` 3x, `labels` 2x, `repository` 2x, `body` 1x) capped at `MAX_TEXT_POINTS = 30`
   - Optional embedding cosine similarity (`backend/app/services/embedding_service.py`) up to `MAX_EMBEDDING_POINTS = 25`
   - Labels: `"good first issue"` (`+25`), `"help wanted"` (`+15`)
   - Activity: `days_old <= 30` (`+10`), `days_old <= 90` (`+5`)
   - Manageable discussion: `comments <= 10` (`+10`)
   - Stores uncapped `_raw_score` so results capped at `100` still break ties deterministically in `backend/app/api/routes/matching.py`.
3. **Repository Friendliness (`frontend/utils/repoFriendliness.ts` -> `calculateFriendlinessScore`)**:
   - Scores `0–100` across five signals: `CONTRIBUTING.md` (25 pts), `CODE_OF_CONDUCT.md` (20 pts), issue templates (15 pts), README length (up to 20 pts), and recent merged PRs (up to 20 pts). Falls back from `KNOWN_REPO_FRIENDLINESS` to `GET /api/v1/repositories/friendliness` (`backend/app/services/friendliness_service.py`).

---

## 5. Caching Architecture (Backend & Frontend)

To stay within GitHub's rate limits (60 req/hr unauthenticated, 5,000 req/hr authenticated) and support offline PWA restoration, OpenSourceMate caches data at both layers.

```mermaid
flowchart LR
    subgraph FrontendCaches["Frontend Browser Caches & Persistence"]
        SW_Shell["Service Worker osm-shell-v1.0.0 (frontend/public/sw.js): Cache-first static assets & Network-first HTML"]
        SW_Data["Service Worker osm-data-v1.0.0 (frontend/public/sw.js): Network-first /api/github/users/* & /api/matching/*"]
        LS_Analysis["localStorage: osm_last_analysis_v1 (frontend/utils/offlineStorage.ts)"]
        FriendMem["Memory Map + In-Flight Dedupe + localStorage osm_friendliness_* (frontend/utils/repoFriendliness.ts, 1h TTL)"]
        LS_User["localStorage UI State: recent searches, bookmarks, hidden issues, preferences, checklist, theme, locale"]
    end

    subgraph BackendCaches["Backend In-Process Cache (backend/app/cache.py)"]
        TTLStore["TTLCache._store (max_entries=1000, default TTL=300s via GITHUB_CACHE_TTL)"]
        ETagStore["TTLCache._etag_store (If-None-Match -> 304 Not Modified zero-cost hits)"]
        AutoCache["autocomplete_service.py: autocomplete_cache (max_entries=500, TTL=600s)"]
    end

    SW_Data -.->|"Cache miss / online"| TTLStore
    TTLStore -.->|"Cache miss"| ETagStore
```

### What the Frontend Caches (`frontend/`)

| Mechanism | File / Module | Storage Key / Cache Name | What Is Stored & Policy |
| :--- | :--- | :--- | :--- |
| **Service Worker (Shell)** | `frontend/public/sw.js` | `osm-shell-v1.0.0` | Pre-caches shell assets (`/`, manifest, icons); **cache-first** with background refresh for `/_next/static/*` and static media; **network-first** for page navigations. |
| **Service Worker (API Data)** | `frontend/public/sw.js` | `osm-data-v1.0.0` | **Network-first** with offline fallback for `/api/github/users/*` and `/api/matching/*` `200 OK` responses; returns `503 { offline: true }` if both network and cache miss. |
| **Last Complete Analysis** | `frontend/utils/offlineStorage.ts` | `localStorage`: `osm_last_analysis_v1` | Stores `{ username, profile, skills, recommendations, fetchedAt }` (`saveLastAnalysisResult`) so offline reloads and cached restores work seamlessly. |
| **Friendliness Scores** | `frontend/utils/repoFriendliness.ts` | Memory `Map` + `localStorage`: `osm_friendliness_{owner/repo}` | Dual in-memory + `localStorage` cache with **1-hour TTL** (`DEFAULT_FRIENDLINESS_CACHE_TTL_MS`) plus `inFlightRequests` promise deduplication. |
| **Recent Searches** | `frontend/utils/recentSearches.ts` | `localStorage`: `osm_recent_searches` | Stores up to 5 (`MAX_RECENT_SEARCHES`) recently analyzed usernames. |
| **Saved & Hidden Issues** | `frontend/hooks/useBookmarkedIssues.ts`, `frontend/hooks/useHiddenIssues.ts` | `opensourcemate_saved_issues`, `opensourcemate_hidden_issue_ids` | Persists bookmarked issue cards and dismissed issue IDs (`{repo}#{id}`) across browser tabs via `storage` events. |
| **Preferences & UI State** | `frontend/utils/preferences.ts`, `theme.ts`, `i18n.tsx`, `firstPrChecklist.ts`, `app/page.tsx` | `osm_recommendation_preferences_v1`, `theme`, `preferred_locale`, checklist keys, `osm_onboarding_tour_done` | Stores contribution goals, theme mode, locale, checklist progress, and onboarding tour state. |

> **Security Invariant:** GitHub OAuth access tokens are **never** stored in `localStorage` or accessible to client JavaScript. They live exclusively in the backend session (`backend/app/services/session_service.py` / `auth_service.py`) referenced by an encrypted `HttpOnly` cookie (`frontend/app/privacy/page.tsx`).

### What the Backend Caches (`backend/app/cache.py`)

* **`TTLCache` (`cache` singleton in `backend/app/cache.py`)**:
  * **Value cache (`_store`, `max_entries=1000`, `github_cache_ttl=300s` default)**:
    * `github:user:{username}` (`github_service.py`)
    * `github:repos:{username}` (`github_service.py`)
    * `github:repo-details:{full_name}` (`github_service.py`)
    * `github:repo-metadata:{full_name}` (`repo_recommendation_service.py`)
    * `github:issue-search:{lang}:{label}:{per_page}` (`repo_recommendation_service.py`)
    * `github:starred-interests:{username}:{limit}` (`starred_service.py`)
    * `merged_prs_external:{username}:{limit}` (`github_service.py`, `ttl=900s`)
  * **ETag cache (`_etag_store`)**: Automatically records `ETag` response headers in `github_get()` and sends `If-None-Match` on subsequent requests. A `304 Not Modified` from GitHub does not deduct rate-limit quota and returns a synthetic `200 OK` response from `_etag_store`.
  * Passing `?refresh=true` on supported endpoints bypasses the TTL lookup to force revalidation.
* **Autocomplete cache (`autocomplete_cache` in `backend/app/services/autocomplete_service.py`)**: Separate `TTLCache(max_entries=500)` with a 600-second TTL for `github:autocomplete:{query}:{limit}`.

---

## 6. Quick Search Index for Contributors

| Task / Question | Start Reading Here |
| :--- | :--- |
| How does the UI submit a search and handle errors/offline mode? | `frontend/app/page.tsx`, `frontend/utils/apiClient.ts`, `frontend/utils/analyzerState.ts` |
| How are requests aborted, retried, or routed to the backend? | `frontend/utils/apiClient.ts` (`typedRequest`, `searchUser`, `createSearchSignal`) |
| Where are FastAPI routes, middleware, and error envelopes wired? | `backend/app/main.py`, `backend/app/api/routes/` |
| How does OpenSourceMate call GitHub and handle rate limits / ETags? | `backend/app/services/github_service.py` (`github_get`) |
| Where are developer skills extracted and mapped to proficiency tiers? | `backend/app/services/skill_service.py`, `backend/app/data/skill_mappings.json` |
| How are candidate issues scored and ranked? | `backend/app/services/matching_service.py`, `backend/app/services/embedding_service.py`, `backend/app/api/routes/matching.py` |
| How are match explanations generated? | `backend/app/ai/ai_service.py` |
| How are recommended repositories ranked? | `backend/app/services/repo_recommendation_service.py` |
| What does the Service Worker or `localStorage` cache? | `frontend/public/sw.js`, `frontend/utils/offlineStorage.ts`, `frontend/utils/repoFriendliness.ts` |
