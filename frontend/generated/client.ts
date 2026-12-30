/**
 * AUTO-GENERATED FILE - DO NOT EDIT MANUALLY
 * Generated thin API client from backend OpenAPI schema (Issue #526)
 * Run: npm run codegen:types
 */

import type {
  ApiVersionOverviewSerializer,
  AuthSessionSerializer,
  ContributionRequirementsResponseSerializer,
  DiscoveredRepositoriesResponseSerializer,
  ExtendedGitHubUserProfileSerializer,
  HealthDiagnosticsSerializer,
  HealthResponseSerializer,
  IssueAnalysisRequestSerializer,
  IssueSearchResponseSerializer,
  PastedTextAnalysisRequest,
  PastedTextAnalysisResponse,
  ReadinessResponseSerializer,
  RepositoryDetailsSerializer,
  RepositoryListSerializer,
  TopRepositoriesResponseSerializer,
  UserSkillsSerializer,
} from "./api-types";
export interface GeneratedRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

export type ApiRequestExecutor = <T>(
  endpoint: string,
  options?: GeneratedRequestOptions
) => Promise<T>;

export interface GeneratedClientConfig {
  /** Override "/api/v1" route prefix (e.g. "/api" for legacy-compatible paths). */
  v1Prefix?: string;
}

function normalizeV1Path(routePath: string, v1Prefix: string): string {
  if (routePath === "/api/v1") return v1Prefix;
  if (routePath.startsWith("/api/v1/")) {
    return `${v1Prefix}${routePath.slice("/api/v1".length)}`;
  }
  return routePath;
}

function buildQueryString(params?: Record<string, unknown>): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      if (value.length === 0) {
        search.append(key, "");
      } else {
        for (const item of value) {
          if (item !== undefined && item !== null) {
            search.append(key, String(item));
          }
        }
      }
    } else {
      search.append(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export function createGeneratedApiClient(
  execute: ApiRequestExecutor,
  config: GeneratedClientConfig = {}
) {
  const v1Prefix = (config.v1Prefix ?? "/api/v1").replace(/\/+$/, "");

  return {
    getApi(options: { signal?: AbortSignal } = {}): Promise<ApiVersionOverviewSerializer> {
      return execute<ApiVersionOverviewSerializer>(`${normalizeV1Path("/api", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiHealth(options: { signal?: AbortSignal } = {}): Promise<HealthResponseSerializer> {
      return execute<HealthResponseSerializer>(`${normalizeV1Path("/api/health", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiHealthDiagnostics(options: { signal?: AbortSignal } = {}): Promise<HealthDiagnosticsSerializer> {
      return execute<HealthDiagnosticsSerializer>(`${normalizeV1Path("/api/health/diagnostics", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiMetrics(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/metrics", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiPrograms(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/programs", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiReady(options: { signal?: AbortSignal } = {}): Promise<ReadinessResponseSerializer> {
      return execute<ReadinessResponseSerializer>(`${normalizeV1Path("/api/ready", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1(options: { signal?: AbortSignal } = {}): Promise<ApiVersionOverviewSerializer> {
      return execute<ApiVersionOverviewSerializer>(`${normalizeV1Path("/api/v1", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    postApiV1AiAnalyzeIssue(options: { body: IssueAnalysisRequestSerializer; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/ai/analyze-issue", v1Prefix)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
        signal: options.signal,
      });
    },
    getApiV1AuthCallback(options: { query: { code: string; state: string }; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/auth/callback", v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1AuthGithubCallback(options: { query?: { code?: string | null; state?: string | null; error?: string | null }; signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/auth/github/callback", v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1AuthGithubLogin(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/auth/github/login", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1AuthLogin(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/auth/login", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    postApiV1AuthLogout(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/auth/logout", v1Prefix)}`, {
        method: "POST",
        signal: options.signal,
      });
    },
    getApiV1AuthMe(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/auth/me", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1AuthSession(options: { signal?: AbortSignal } = {}): Promise<AuthSessionSerializer> {
      return execute<AuthSessionSerializer>(`${normalizeV1Path("/api/v1/auth/session", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1BadgeUsernameSvg(options: { path: { username: string }; query?: { theme?: string; refresh?: boolean }; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path(`/api/v1/badge/${encodeURIComponent(String(options.path.username))}.svg`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1GithubReposByOwnerByRepo(options: { path: { owner: string; repo: string }; query?: { refresh?: boolean }; signal?: AbortSignal }): Promise<RepositoryDetailsSerializer> {
      return execute<RepositoryDetailsSerializer>(`${normalizeV1Path(`/api/v1/github/repos/${encodeURIComponent(String(options.path.owner))}/${encodeURIComponent(String(options.path.repo))}`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1GithubUsersAutocomplete(options: { query: { q: string; limit?: number }; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/github/users/autocomplete", v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1GithubUsersByUsername(options: { path: { username: string }; query?: { refresh?: boolean }; signal?: AbortSignal }): Promise<ExtendedGitHubUserProfileSerializer> {
      return execute<ExtendedGitHubUserProfileSerializer>(`${normalizeV1Path(`/api/v1/github/users/${encodeURIComponent(String(options.path.username))}`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1GithubUsersByUsernameExternalPrs(options: { path: { username: string }; query?: { limit?: number; refresh?: boolean }; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path(`/api/v1/github/users/${encodeURIComponent(String(options.path.username))}/external-prs`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1GithubUsersByUsernameRepositories(options: { path: { username: string }; query?: { refresh?: boolean }; signal?: AbortSignal }): Promise<RepositoryListSerializer> {
      return execute<RepositoryListSerializer>(`${normalizeV1Path(`/api/v1/github/users/${encodeURIComponent(String(options.path.username))}/repositories`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1GithubUsersByUsernameSkills(options: { path: { username: string }; query?: { include_forks?: boolean; ignore_noise?: boolean; group_related?: boolean; include_proficiency?: boolean; refresh?: boolean }; signal?: AbortSignal }): Promise<UserSkillsSerializer> {
      return execute<UserSkillsSerializer>(`${normalizeV1Path(`/api/v1/github/users/${encodeURIComponent(String(options.path.username))}/skills`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1GithubUsersByUsernameStarredInterests(options: { path: { username: string }; query?: { limit?: number; refresh?: boolean }; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path(`/api/v1/github/users/${encodeURIComponent(String(options.path.username))}/starred-interests`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1GithubUsersByUsernameTopRepositories(options: { path: { username: string }; query?: { exclude_forks?: boolean; refresh?: boolean }; signal?: AbortSignal }): Promise<TopRepositoriesResponseSerializer> {
      return execute<TopRepositoriesResponseSerializer>(`${normalizeV1Path(`/api/v1/github/users/${encodeURIComponent(String(options.path.username))}/top-repositories`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1Health(options: { signal?: AbortSignal } = {}): Promise<HealthResponseSerializer> {
      return execute<HealthResponseSerializer>(`${normalizeV1Path("/api/v1/health", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1HealthDiagnostics(options: { signal?: AbortSignal } = {}): Promise<HealthDiagnosticsSerializer> {
      return execute<HealthDiagnosticsSerializer>(`${normalizeV1Path("/api/v1/health/diagnostics", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1IssuesSearch(options: { query?: { language?: string | null; label?: string | null; keyword?: string | null; per_page?: number }; signal?: AbortSignal } = {}): Promise<IssueSearchResponseSerializer> {
      return execute<IssueSearchResponseSerializer>(`${normalizeV1Path("/api/v1/issues/search", v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    postApiV1IssuesSimilar(options: { query?: { limit?: number; refresh?: boolean }; body: Record<string, unknown>; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/issues/similar", v1Prefix)}${buildQueryString(options.query)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
        signal: options.signal,
      });
    },
    postApiV1MatchingExplain(options: { body: Record<string, unknown>; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/matching/explain", v1Prefix)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
        signal: options.signal,
      });
    },
    getApiV1MatchingPrograms(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/matching/programs", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1MatchingUsersByUsernameFeedAtom(options: { path: { username: string }; query?: { skills?: string[] | null; program?: string | null }; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path(`/api/v1/matching/users/${encodeURIComponent(String(options.path.username))}/feed.atom`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1MatchingUsersByUsernameIssues(options: { path: { username: string }; query?: { exclude_stale?: boolean; skills?: string[] | null; program?: string | null; max_per_repo?: number; limit?: number; cursor?: number }; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path(`/api/v1/matching/users/${encodeURIComponent(String(options.path.username))}/issues`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1MatchingUsersByUsernameRepositories(options: { path: { username: string }; query?: { skills?: string[] | null; limit?: number; cursor?: number; refresh?: boolean }; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path(`/api/v1/matching/users/${encodeURIComponent(String(options.path.username))}/repositories`, v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    postApiV1MatchingWhyNot(options: { body: Record<string, unknown>; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/matching/why-not", v1Prefix)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
        signal: options.signal,
      });
    },
    getApiV1Metrics(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/metrics", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1Programs(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/programs", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1Ready(options: { signal?: AbortSignal } = {}): Promise<ReadinessResponseSerializer> {
      return execute<ReadinessResponseSerializer>(`${normalizeV1Path("/api/v1/ready", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1RepositoriesDiscover(options: { query?: { language?: string | null; languages?: string | null; username?: string | null; min_stars?: number; max_stars?: number | null; limit?: number }; signal?: AbortSignal } = {}): Promise<DiscoveredRepositoriesResponseSerializer> {
      return execute<DiscoveredRepositoriesResponseSerializer>(`${normalizeV1Path("/api/v1/repositories/discover", v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1RepositoriesFriendliness(options: { query: { repo: string }; signal?: AbortSignal }): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/api/v1/repositories/friendliness", v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getApiV1RepositoriesRequirements(options: { query: { repo: string }; signal?: AbortSignal }): Promise<ContributionRequirementsResponseSerializer> {
      return execute<ContributionRequirementsResponseSerializer>(`${normalizeV1Path("/api/v1/repositories/requirements", v1Prefix)}${buildQueryString(options.query)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    postApiV1SkillsAnalyzeText(options: { body: PastedTextAnalysisRequest; signal?: AbortSignal }): Promise<PastedTextAnalysisResponse> {
      return execute<PastedTextAnalysisResponse>(`${normalizeV1Path("/api/v1/skills/analyze-text", v1Prefix)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
        signal: options.signal,
      });
    },
    getHealth(options: { signal?: AbortSignal } = {}): Promise<HealthResponseSerializer> {
      return execute<HealthResponseSerializer>(`${normalizeV1Path("/health", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getMetrics(options: { signal?: AbortSignal } = {}): Promise<Record<string, unknown>> {
      return execute<Record<string, unknown>>(`${normalizeV1Path("/metrics", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
    getReady(options: { signal?: AbortSignal } = {}): Promise<ReadinessResponseSerializer> {
      return execute<ReadinessResponseSerializer>(`${normalizeV1Path("/ready", v1Prefix)}`, {
        method: "GET",
        signal: options.signal,
      });
    },
  };
}
