import { generateMockUserProfile } from "./fixtures/users";
import { generateMockSkills } from "./fixtures/skills";
import { generateMockRepositories } from "./fixtures/repositories";
import { generateMockMatchedIssues } from "./fixtures/issues";
import { getProgramsConfig } from "../utils/programs";

export interface MockRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
}

export interface MockResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

const EMPTY_USERNAMES = new Set(["empty", "empty-results", "no-issues", "newbie-contributor"]);

const AUTOCOMPLETE_CANDIDATES = [
  {
    username: "octocat",
    avatar_url: "https://avatars.githubusercontent.com/u/583231?v=4",
    profile_url: "https://github.com/octocat",
  },
  {
    username: "tiangolo",
    avatar_url: "https://avatars.githubusercontent.com/u/1326112?v=4",
    profile_url: "https://github.com/tiangolo",
  },
  {
    username: "torvalds",
    avatar_url: "https://avatars.githubusercontent.com/u/1024025?v=4",
    profile_url: "https://github.com/torvalds",
  },
  {
    username: "gaearon",
    avatar_url: "https://avatars.githubusercontent.com/u/810438?v=4",
    profile_url: "https://github.com/gaearon",
  },
  {
    username: "alice",
    avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
    profile_url: "https://github.com/alice",
  },
  {
    username: "newbie-contributor",
    avatar_url: "https://avatars.githubusercontent.com/u/90000001?v=4",
    profile_url: "https://github.com/newbie-contributor",
  },
];

/**
 * Dispatches simulated API requests to appropriate mock route handlers.
 * Matches endpoints against standard OpenSourceMate backend `/api/` and `/api/v1/` paths.
 */
export function handleMockApiRequest(url: string, method?: string): MockResponse | null {
  const _reqMethod = method || "GET";
  void _reqMethod;
  const urlObj = new URL(url, "http://localhost:8000");
  const pathname = urlObj.pathname.replace(/^\/api\/v1(?=\/|$)/, "/api");

  // 1. Health Endpoint: /api/health or /health
  if (pathname === "/api/health" || pathname === "/health") {
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: {
        status: "ok",
        service: "opensourcemate-api",
        version: "0.1.0",
        timestamp: new Date().toISOString(),
        mode: "mock",
        environment: "development",
      },
    };
  }

  // 1b. Auth status & logout endpoints (guest mode when backend is mocked)
  if (pathname === "/api/auth/me") {
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: { authenticated: false, user: null },
    };
  }
  if (pathname === "/api/auth/logout") {
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: { authenticated: false },
    };
  }

  // 1c. Username autocomplete: /api/github/users/autocomplete
  if (pathname === "/api/github/users/autocomplete") {
    const q = (urlObj.searchParams.get("q") || "").trim().toLowerCase();
    const limit = Math.min(10, Math.max(1, Number.parseInt(urlObj.searchParams.get("limit") || "5", 10) || 5));
    const matches =
      q.length < 3
        ? []
        : AUTOCOMPLETE_CANDIDATES.filter((c) => c.username.toLowerCase().includes(q)).slice(0, limit);
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: matches,
    };
  }

  // 2. User Repositories: /api/github/users/:username/repositories
  const repoMatch = pathname.match(/^\/api\/github\/users\/([^/]+)\/repositories\/?$/);
  if (repoMatch && repoMatch[1]) {
    const rawUsername = decodeURIComponent(repoMatch[1]);
    const mockCheck = checkSpecialMockConditions(rawUsername);
    if (mockCheck) return mockCheck;

    const allRepositories = generateMockRepositories(rawUsername);
    const pageParam = urlObj.searchParams.get("page");
    const perPageParam = urlObj.searchParams.get("per_page");
    const isPaginated = Boolean(pageParam || perPageParam);
    let repositories = allRepositories;
    let start = 0;

    if (isPaginated) {
      const page = Math.max(1, Number.parseInt(pageParam || "1", 10) || 1);
      const perPage = Math.max(1, Number.parseInt(perPageParam || "30", 10) || 30);
      start = (page - 1) * perPage;
      repositories = allRepositories.slice(start, start + perPage);
    }

    const backendPerPage = 100;
    const backendCap = 300;
    const totalPagesFetched =
      repositories.length === 0
        ? 0
        : isPaginated
          ? 1
          : Math.max(1, Math.ceil(repositories.length / backendPerPage));
    const hasMore = isPaginated
      ? start + repositories.length < allRepositories.length || allRepositories.length >= backendCap
      : repositories.length >= backendCap;

    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: {
        username: rawUsername,
        count: repositories.length,
        repository_count: repositories.length,
        total_pages_fetched: totalPagesFetched,
        has_more: hasMore,
        fetched_at: new Date().toISOString(),
        repositories,
      },
    };
  }

  // 3. User Skills: /api/github/users/:username/skills
  const skillsMatch = pathname.match(/^\/api\/github\/users\/([^/]+)\/skills\/?$/);
  if (skillsMatch && skillsMatch[1]) {
    const rawUsername = decodeURIComponent(skillsMatch[1]);
    const mockCheck = checkSpecialMockConditions(rawUsername);
    if (mockCheck) return mockCheck;

    const includeForks = urlObj.searchParams.get("include_forks") === "true";
    const skills = generateMockSkills(rawUsername, includeForks);
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: skills,
    };
  }

  // 3b. Top Repositories: /api/github/users/:username/top-repositories
  const topReposMatch = pathname.match(/^\/api\/github\/users\/([^/]+)\/top-repositories\/?$/);
  if (topReposMatch && topReposMatch[1]) {
    const rawUsername = decodeURIComponent(topReposMatch[1]);
    const mockCheck = checkSpecialMockConditions(rawUsername);
    if (mockCheck) return mockCheck;

    const excludeForks = urlObj.searchParams.get("exclude_forks") !== "false";
    const repos = generateMockRepositories(rawUsername).filter((r) => !excludeForks || !r.is_fork);
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: {
        username: rawUsername,
        exclude_forks: excludeForks,
        top_by_stars: [...repos].sort((a, b) => b.stars - a.stars).slice(0, 5),
        most_recent: [...repos].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5),
      },
    };
  }

  // 3c. Starred Interests: /api/github/users/:username/starred-interests
  const starredMatch = pathname.match(/^\/api\/github\/users\/([^/]+)\/starred-interests\/?$/);
  if (starredMatch && starredMatch[1]) {
    const rawUsername = decodeURIComponent(starredMatch[1]);
    const mockCheck = checkSpecialMockConditions(rawUsername);
    if (mockCheck) return mockCheck;

    const isEmpty = EMPTY_USERNAMES.has(rawUsername.toLowerCase().trim());
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: {
        username: rawUsername,
        starred_count: isEmpty ? 0 : 12,
        topics: isEmpty ? [] : [{ topic: "typescript", count: 5 }, { topic: "open-source", count: 4 }],
        languages: isEmpty ? [] : [{ language: "TypeScript", count: 6 }, { language: "Python", count: 4 }],
        total_starred_analyzed: isEmpty ? 0 : 12,
      },
    };
  }

  // 3d. External Merged PRs: /api/github/users/:username/external-prs
  const externalPrsMatch = pathname.match(/^\/api\/github\/users\/([^/]+)\/external-prs\/?$/);
  if (externalPrsMatch && externalPrsMatch[1]) {
    const rawUsername = decodeURIComponent(externalPrsMatch[1]);
    const mockCheck = checkSpecialMockConditions(rawUsername);
    if (mockCheck) return mockCheck;

    const isEmpty = EMPTY_USERNAMES.has(rawUsername.toLowerCase().trim());
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: isEmpty
        ? {
            username: rawUsername,
            total_merged_prs: 0,
            repositories_count: 0,
            top_repositories: [],
            recent_prs: [],
            first_contribution_date: null,
            contributor_tier: "newcomer",
          }
        : {
            username: rawUsername,
            total_merged_prs: 4,
            repositories_count: 2,
            top_repositories: [
              { repository: "github/docs", count: 3 },
              { repository: "vercel/next.js", count: 1 },
            ],
            recent_prs: [
              {
                id: 901,
                title: "docs: clarify quickstart instructions",
                html_url: "https://github.com/github/docs/pull/901",
                repository: "github/docs",
                created_at: "2026-09-10T10:00:00Z",
                closed_at: "2026-09-12T15:00:00Z",
              },
            ],
            first_contribution_date: "2026-09-10T10:00:00Z",
            contributor_tier: "experienced",
          },
    };
  }

  // 3e. Repository Details: /api/github/repos/:owner/:repo
  const repoDetailsMatch = pathname.match(/^\/api\/github\/repos\/([^/]+)\/([^/]+)\/?$/);
  if (repoDetailsMatch && repoDetailsMatch[1] && repoDetailsMatch[2]) {
    const owner = decodeURIComponent(repoDetailsMatch[1]);
    const repo = decodeURIComponent(repoDetailsMatch[2]);
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: {
        repository: `${owner}/${repo}`,
        owner,
        name: repo,
        description: `Mock repository details for ${owner}/${repo}.`,
        url: `https://github.com/${owner}/${repo}`,
        stars: 420,
        forks: 65,
        open_issues_count: 14,
        languages: ["TypeScript", "Python"],
        language_breakdown: [
          { name: "TypeScript", percentage: 68.5 },
          { name: "Python", percentage: 31.5 },
        ],
        last_commit_date: "2026-11-20T12:00:00Z",
        contributing_url: `https://github.com/${owner}/${repo}/blob/main/CONTRIBUTING.md`,
        default_branch: "main",
        license: "MIT",
        topics: ["open-source", "good-first-issue"],
        cached: true,
      },
    };
  }

  // 4. User Profile: /api/github/users/:username
  const userMatch = pathname.match(/^\/api\/github\/users\/([^/]+)\/?$/);
  if (userMatch && userMatch[1]) {
    const rawUsername = decodeURIComponent(userMatch[1]);
    const mockCheck = checkSpecialMockConditions(rawUsername);
    if (mockCheck) return mockCheck;

    const profile = generateMockUserProfile(rawUsername);
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: profile,
    };
  }

  // 5. Matched Issues: /api/matching/users/:username/issues
  const matchingMatch = pathname.match(/^\/api\/matching\/users\/([^/]+)\/issues\/?$/);
  if (matchingMatch && matchingMatch[1]) {
    const rawUsername = decodeURIComponent(matchingMatch[1]);
    const mockCheck = checkSpecialMockConditions(rawUsername);
    if (mockCheck) return mockCheck;

    const skillsParams = urlObj.searchParams.getAll("skills");
    const programParam = urlObj.searchParams.get("program") || undefined;
    let explicitSkills: string[] | undefined = undefined;

    if (skillsParams.length > 0 || urlObj.searchParams.has("skills")) {
      explicitSkills = [];
      for (const s of skillsParams) {
        const parts = s
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean);
        for (const p of parts) {
          if (!/^[a-zA-Z0-9+#.\- ]{1,50}$/.test(p)) {
            return {
              status: 400,
              headers: { "Content-Type": "application/json" },
              body: { error: { code: "BAD_REQUEST", message: `Invalid skill: '${p}'` } },
            };
          }
          if (!explicitSkills.includes(p)) {
            explicitSkills.push(p);
          }
        }
      }
    }

    const issues = generateMockMatchedIssues(rawUsername, explicitSkills, programParam);
    const limitParam = urlObj.searchParams.get("limit");
    const cursorParam = urlObj.searchParams.get("cursor");
    const limit = limitParam ? Math.max(1, Math.min(100, Number.parseInt(limitParam, 10) || 20)) : 20;
    const cursor = cursorParam ? Math.max(0, Number.parseInt(cursorParam, 10) || 0) : 0;
    const sliced = issues.recommendations.slice(cursor, cursor + limit);
    const nextCursor = cursor + sliced.length < issues.total ? cursor + sliced.length : null;
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: {
        ...issues,
        recommendations: sliced,
        next_cursor: nextCursor,
        limit,
      },
    };
  }

  // 5b. Recommended Repositories: /api/matching/users/:username/repositories
  const matchedReposMatch = pathname.match(/^\/api\/matching\/users\/([^/]+)\/repositories\/?$/);
  if (matchedReposMatch && matchedReposMatch[1]) {
    const rawUsername = decodeURIComponent(matchedReposMatch[1]);
    const mockCheck = checkSpecialMockConditions(rawUsername);
    if (mockCheck) return mockCheck;

    const isEmpty = EMPTY_USERNAMES.has(rawUsername.toLowerCase().trim());
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: {
        username: rawUsername,
        skills: isEmpty ? [] : ["TypeScript", "Python"],
        recommendations: isEmpty
          ? []
          : [
              {
                repository: "vercel/next.js",
                name: "next.js",
                owner: "vercel",
                description: "The React Framework",
                url: "https://github.com/vercel/next.js",
                language: "TypeScript",
                stars: 128000,
                open_issues_count: 1400,
                good_first_issue_count: 18,
                topics: ["react", "nextjs", "typescript"],
                match_score: 94,
                matched_skills: ["TypeScript"],
                match_reasons: ["Matched primary skill: TypeScript"],
                friendliness_score: 88,
                friendliness_label: "Welcoming",
              },
            ],
        total: isEmpty ? 0 : 1,
        next_cursor: null,
      },
    };
  }

  // 6. Contributor Programs: /api/matching/programs or /api/programs
  if (
    pathname === "/api/matching/programs" ||
    pathname === "/api/programs"
  ) {
    return {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: { programs: getProgramsConfig() },
    };
  }

  // Not matched by mock handler
  return null;
}

/**
 * Handles test fixture triggers such as 404, 403 rate limit, and 500 error scenarios.
 */
function checkSpecialMockConditions(username: string): MockResponse | null {
  const norm = username.toLowerCase().trim();

  if (norm === "not-found" || norm === "404" || norm === "invalid-user") {
    return {
      status: 404,
      headers: { "Content-Type": "application/json" },
      body: {
        error: {
          code: "NOT_FOUND",
          message: `GitHub user '${username}' not found.`,
          details: null,
        },
      },
    };
  }

  if (norm === "rate-limited" || norm === "403" || norm === "429") {
    const status = norm === "429" ? 429 : 403;
    const resetTimestamp = Math.floor(Date.now() / 1000) + 3600;
    return {
      status,
      headers: {
        "Content-Type": "application/json",
        "X-RateLimit-Reset": resetTimestamp.toString(),
      },
      body: {
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: "GitHub API rate limit exceeded.",
          reset_at: new Date(resetTimestamp * 1000).toISOString(),
        },
      },
    };
  }

  if (norm === "server-error" || norm === "500") {
    return {
      status: 500,
      headers: { "Content-Type": "application/json" },
      body: {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "Simulated internal server failure in mock backend.",
          details: null,
        },
      },
    };
  }

  return null;
}
