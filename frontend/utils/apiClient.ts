/**
 * Typed API Client for OpenSourceMate.
 * Provides timeout control, request cancellation (aborting in-flight searches),
 * and automatic one-time retry for transient server and network errors.
 */

import {
  type GitHubUserProfile,
  type UserSkillsResponse,
  type MatchedIssuesResponse,
  type MatchedRepositoriesResponse,
  type SimilarIssuesResponse,
  type WhyNotRecommendedRequest,
  type WhyNotRecommendedResponse,
  type HealthResponse,
  type ApiErrorResponse,
  type CompleteAnalysisResult,
  type ProgramsResponse,
  type DiscoveredRepositoriesResponse,
  type RepositoryDetails,
  type AuthUserStatus,
  type ExternalPrHistory,
} from "../types/api";
import {
  createGeneratedApiClient,
  type GeneratedRequestOptions,
} from "../generated/client";

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
}

export interface SearchOptions {
  includeForks?: boolean;
  timeoutMs?: number;
  fetchIssues?: boolean;
  refresh?: boolean;
}

/**
 * Custom error thrown for API client errors with status codes,
 * backend error codes, and rate limit reset headers.
 */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly resetAt?: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    resetAt?: string,
    details?: unknown
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.resetAt = resetAt;
    this.details = details;
    Object.setPrototypeOf(this, ApiClientError.prototype);
  }
}

/**
 * Thrown when an API request exceeds the configured timeout threshold.
 */
export class ApiTimeoutError extends ApiClientError {
  constructor(timeoutMs: number, url?: string) {
    super(`Request timed out after ${timeoutMs}ms${url ? ` (${url})` : ""}`, 408, "TIMEOUT_ERROR");
    this.name = "ApiTimeoutError";
    Object.setPrototypeOf(this, ApiTimeoutError.prototype);
  }
}

/**
 * Returns the base URL for the backend API based on environment configuration,
 * adhering to the convention established in Issue #1.
 */
export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
}

/**
 * Determines whether an error was caused by an aborted/cancelled request.
 */
export function isAbortError(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof DOMException && error.name === "AbortError") {
    return true;
  }
  if (error instanceof Error && (error.name === "AbortError" || error.message.includes("abort"))) {
    return true;
  }
  return false;
}

/**
 * Checks if an HTTP status code or error represents a transient failure eligible for retry.
 */
export function isTransientFailure(statusOrError: number | unknown): boolean {
  if (typeof statusOrError === "number") {
    return [408, 502, 503, 504].includes(statusOrError);
  }
  if (statusOrError instanceof TypeError) {
    // Network failures in Fetch API manifest as TypeError ("Failed to fetch" / "fetch failed")
    return true;
  }
  return false;
}

// In-flight search cancellation controller singleton
let activeSearchAbortController: AbortController | null = null;

/**
 * Cancels any currently pending profile analysis or search requests.
 */
export function cancelPendingSearch(): void {
  if (activeSearchAbortController) {
    activeSearchAbortController.abort();
    activeSearchAbortController = null;
  }
}

/**
 * Cancels any active search and creates a fresh AbortSignal for a new search.
 */
export function createSearchSignal(): AbortSignal {
  cancelPendingSearch();
  activeSearchAbortController = new AbortController();
  return activeSearchAbortController.signal;
}

/**
 * Executes a typed HTTP request with timeout, abort signal chaining,
 * and retry logic for transient errors.
 */
export async function typedRequest<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const {
    timeoutMs = 10000,
    retries = 1,
    retryDelayMs = 300,
    signal: userSignal,
    ...fetchOptions
  } = options;

  const baseUrl = getApiBaseUrl();
  const url =
    endpoint.startsWith("http://") || endpoint.startsWith("https://")
      ? endpoint
      : `${baseUrl}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;

  if (userSignal?.aborted) {
    throw userSignal.reason || new DOMException("The user aborted a request.", "AbortError");
  }

  // Excluded from production builds via compile-time NODE_ENV check.
  if (
    process.env.NODE_ENV !== "production" &&
    (process.env.NEXT_PUBLIC_MOCK_API === "1" ||
      process.env.NEXT_PUBLIC_MOCK_API === "true" ||
      process.env.NEXT_PUBLIC_USE_MOCKS === "1" ||
      process.env.NEXT_PUBLIC_USE_MOCKS === "true")
  ) {
    const { handleMockApiRequest } = await import("../mocks/handlers");
    const mockRes = handleMockApiRequest(url, fetchOptions.method || "GET");
    if (mockRes) {
      if (mockRes.status >= 200 && mockRes.status < 300) {
        return mockRes.body as T;
      }
      const errBody = mockRes.body as ApiErrorResponse | null;
      throw new ApiClientError(
        errBody?.error?.message ||
          errBody?.detail ||
          `Request failed with status ${mockRes.status}`,
        mockRes.status,
        errBody?.error?.code ||
          (mockRes.status === 404
            ? "NOT_FOUND"
            : mockRes.status === 429
              ? "RATE_LIMIT_EXCEEDED"
              : "HTTP_ERROR"),
        errBody?.reset_at || mockRes.headers["X-RateLimit-Reset"] || undefined,
        errBody?.error?.details
      );
    }
  }

  let attemptsLeft = retries;

  while (true) {
    // Combine user signal and timeout signal
    const timeoutController = new AbortController();
    const timeoutId = setTimeout(() => {
      timeoutController.abort(new ApiTimeoutError(timeoutMs, url));
    }, timeoutMs);

    // Chain signals
    const internalController = new AbortController();
    const onUserAbort = () => internalController.abort(userSignal?.reason);
    const onTimeoutAbort = () => internalController.abort(timeoutController.signal.reason);

    if (userSignal) {
      if (userSignal.aborted) {
        clearTimeout(timeoutId);
        throw userSignal.reason || new DOMException("The user aborted a request.", "AbortError");
      }
      userSignal.addEventListener("abort", onUserAbort, { once: true });
    }
    timeoutController.signal.addEventListener("abort", onTimeoutAbort, { once: true });

    try {
      const response = await fetch(url, {
        credentials: "include",
        ...fetchOptions,
        signal: internalController.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        // Parse error response if available
        let errorData: ApiErrorResponse | null = null;
        try {
          errorData = (await response.json()) as ApiErrorResponse;
        } catch {
          // Response body was not JSON
        }

        const resetAt =
          errorData?.reset_at || response.headers?.get?.("X-RateLimit-Reset") || undefined;

        const errorCode =
          errorData?.error?.code ||
          (response.status === 404
            ? "NOT_FOUND"
            : response.status === 429
              ? "RATE_LIMIT_EXCEEDED"
              : "HTTP_ERROR");

        const errorMessage =
          errorData?.error?.message ||
          errorData?.detail ||
          `Request failed with status ${response.status}`;

        // Check if retryable
        if (attemptsLeft > 0 && isTransientFailure(response.status)) {
          attemptsLeft--;
          if (retryDelayMs > 0 && process.env.NODE_ENV !== "test") {
            await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          }
          continue;
        }

        throw new ApiClientError(
          errorMessage,
          response.status,
          errorCode,
          resetAt,
          errorData?.error?.details
        );
      }

      const data = (await response.json()) as T;
      return data;
    } catch (err: unknown) {
      clearTimeout(timeoutId);

      // Check if it was an abort by timeout
      if (
        timeoutController.signal.aborted &&
        timeoutController.signal.reason instanceof ApiTimeoutError
      ) {
        throw timeoutController.signal.reason;
      }

      // If user aborted intentionally, do not retry
      if (userSignal?.aborted || isAbortError(err)) {
        throw err;
      }

      // Check if network error is retryable
      if (attemptsLeft > 0 && isTransientFailure(err)) {
        attemptsLeft--;
        if (retryDelayMs > 0 && process.env.NODE_ENV !== "test") {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        }
        continue;
      }

      if (err instanceof ApiClientError) {
        throw err;
      }

      const message = err instanceof Error ? err.message : "Network error occurred";
      throw new ApiClientError(message, 0, "NETWORK_ERROR");
    } finally {
      clearTimeout(timeoutId);
      if (userSignal) {
        userSignal.removeEventListener("abort", onUserAbort);
      }
      timeoutController.signal.removeEventListener("abort", onTimeoutAbort);
    }
  }
}

function getLegacyGeneratedClient(options?: RequestOptions) {
  return createGeneratedApiClient(
    <T>(endpoint: string, generatedInit?: GeneratedRequestOptions) =>
      typedRequest<T>(endpoint, {
        ...options,
        ...generatedInit,
      }),
    { v1Prefix: "/api" }
  );
}

/**
 * Fetches the GitHub developer profile for a given username via the generated OpenAPI client.
 */
export async function fetchUserProfile(
  username: string,
  options?: RequestOptions & { refresh?: boolean }
): Promise<GitHubUserProfile> {
  const client = getLegacyGeneratedClient(options);
  return client.getApiV1GithubUsersByUsername({
    path: { username: username.trim() },
    query: options?.refresh ? { refresh: true } : undefined,
    signal: options?.signal,
  }) as unknown as Promise<GitHubUserProfile>;
}

/**
 * Fetches the analyzed technical skills for a given username.
 */
export async function fetchUserSkills(
  username: string,
  options?: RequestOptions & { includeForks?: boolean; refresh?: boolean }
): Promise<UserSkillsResponse> {
  const clean = encodeURIComponent(username.trim());
  const params = new URLSearchParams();
  if (options?.includeForks) params.append("include_forks", "true");
  if (options?.refresh) params.append("refresh", "true");
  const query = params.toString() ? `?${params.toString()}` : "";
  return typedRequest<UserSkillsResponse>(`/api/github/users/${clean}/skills${query}`, options);
}

export interface FetchMatchedIssuesOptions extends RequestOptions {
  skills?: string[];
  program?: string;
  maxPerRepo?: number;
  limit?: number;
  cursor?: number;
  preferredLanguages?: string[];
  excludedOrgs?: string[];
  maxAgeDays?: number | null;
  expectedTime?: string | null;
}

/**
 * Fetches open-source issue recommendations matching a user's skills.
 * Optionally accepts an explicit skills array to customize matched technologies,
 * a program identifier to filter for program-specific issues (e.g. NSoC, Hacktoberfest),
 * and pagination parameters (limit, cursor) (Issue #481).
 */
export async function fetchMatchedIssues(
  username: string,
  options?: FetchMatchedIssuesOptions
): Promise<MatchedIssuesResponse> {
  const clean = encodeURIComponent(username.trim());
  const query = new URLSearchParams();
  if (options?.skills !== undefined) {
    if (options.skills.length === 0) {
      query.append("skills", "");
    } else {
      options.skills.forEach((s) => query.append("skills", s));
    }
  }
  if (options?.program) {
    query.append("program", options.program);
  }
  if (options?.maxPerRepo !== undefined) {
    query.append("max_per_repo", options.maxPerRepo.toString());
  }
  if (options?.limit !== undefined) {
    query.append("limit", options.limit.toString());
  }
  if (options?.cursor !== undefined) {
    query.append("cursor", options.cursor.toString());
  }
  if (options?.preferredLanguages && options.preferredLanguages.length > 0) {
    options.preferredLanguages.forEach((l) => query.append("preferred_languages", l));
  }
  if (options?.excludedOrgs && options.excludedOrgs.length > 0) {
    options.excludedOrgs.forEach((o) => query.append("excluded_orgs", o));
  }
  if (options?.maxAgeDays !== undefined && options.maxAgeDays !== null) {
    query.append("max_age_days", String(options.maxAgeDays));
  }
  if (options?.expectedTime) {
    query.append("expected_time", options.expectedTime);
  }
  const queryString = query.toString() ? `?${query.toString()}` : "";
  return typedRequest<MatchedIssuesResponse>(
    `/api/matching/users/${clean}/issues${queryString}`,
    options
  );
}

/**
 * Fetches supported contributor programs configuration.
 */
export async function fetchPrograms(options?: RequestOptions): Promise<ProgramsResponse> {
  return typedRequest<ProgramsResponse>("/api/matching/programs", options);
}

/**
 * Fetches cached repository details (description, stars, languages, last commit, open issues, CONTRIBUTING link)
 * via the generated OpenAPI client.
 */
export async function fetchRepositoryDetails(
  repository: string,
  options?: RequestOptions & { refresh?: boolean }
): Promise<RepositoryDetails> {
  const parts = repository.trim().split("/").filter(Boolean);
  const owner = parts[0];
  const repo = parts[1];
  if (!owner || !repo) {
    throw new ApiClientError(`Invalid repository slug: "${repository}"`, 422, "VALIDATION_ERROR");
  }
  const client = getLegacyGeneratedClient(options);
  return client.getApiV1GithubReposByOwnerByRepo({
    path: { owner, repo },
    query: options?.refresh ? { refresh: true } : undefined,
    signal: options?.signal,
  }) as unknown as Promise<RepositoryDetails>;
}

/**
 * Fetches API health status and version information via the generated OpenAPI client.
 */
export async function fetchHealth(options?: RequestOptions): Promise<HealthResponse> {
  const client = getLegacyGeneratedClient(options);
  return client.getApiHealth({ signal: options?.signal }) as Promise<HealthResponse>;
}

export const checkApiHealth = fetchHealth;

/**
 * Fetches external merged pull request contribution history for an analyzed user (Issues #192, #436).
 */
export async function fetchExternalPrs(
  username: string,
  options?: RequestOptions & { limit?: number; refresh?: boolean }
): Promise<ExternalPrHistory> {
  const clean = encodeURIComponent(username.trim().replace(/^@/, ""));
  const query = new URLSearchParams();
  if (options?.limit !== undefined) {
    query.append("limit", options.limit.toString());
  }
  if (options?.refresh) {
    query.append("refresh", "true");
  }
  const queryString = query.toString() ? `?${query.toString()}` : "";
  return typedRequest<ExternalPrHistory>(
    `/api/github/users/${clean}/external-prs${queryString}`,
    options
  );
}

/**
 * Coordinated search helper that cancels in-flight searches, fetches profile and skills,
 * and optionally fetches recommendations without stale result races.
 */
export async function searchUser(
  username: string,
  options: SearchOptions = {}
): Promise<CompleteAnalysisResult> {
  const signal = createSearchSignal();
  const requestOptions: RequestOptions = {
    signal,
    timeoutMs: options.timeoutMs ?? 10000,
  };

  const [profile, skills] = await Promise.all([
    fetchUserProfile(username, { ...requestOptions, refresh: options.refresh }),
    fetchUserSkills(username, {
      ...requestOptions,
      includeForks: options.includeForks,
      refresh: options.refresh,
    }),
  ]);

  let issues: MatchedIssuesResponse | undefined;
  if (options.fetchIssues !== false) {
    try {
      issues = await fetchMatchedIssues(username, requestOptions);
    } catch (err) {
      if (isAbortError(err)) {
        throw err;
      }
      // Issue matching failures degrade gracefully without blocking profile
    }
  }

  return { profile, skills, issues };
}

export interface FetchDiscoveredRepositoriesOptions extends RequestOptions {
  language?: string;
  languages?: string[];
  username?: string;
  minStars?: number;
  maxStars?: number;
  limit?: number;
}

/**
 * Discovers welcoming open-source repositories matching languages, ranked by newcomer-friendliness (Issue #447).
 */
export async function fetchDiscoveredRepositories(
  options: FetchDiscoveredRepositoriesOptions = {}
): Promise<DiscoveredRepositoriesResponse> {
  const params = new URLSearchParams();
  if (options.language) params.append("language", options.language);
  if (options.languages && options.languages.length > 0) {
    params.append("languages", options.languages.join(","));
  }
  if (options.username) params.append("username", options.username);
  if (typeof options.minStars === "number" && !isNaN(options.minStars)) {
    params.append("min_stars", String(options.minStars));
  }
  if (typeof options.maxStars === "number" && !isNaN(options.maxStars)) {
    params.append("max_stars", String(options.maxStars));
  }
  if (typeof options.limit === "number" && !isNaN(options.limit)) {
    params.append("limit", String(options.limit));
  }

  const query = params.toString() ? `?${params.toString()}` : "";
  return typedRequest<DiscoveredRepositoriesResponse>(`/api/v1/repositories/discover${query}`, options);
}

/**
 * Fetches recommended non-archived repositories ranked by overlap with user skills (Issue #399).
 */
export async function fetchRecommendedRepositories(
  username: string,
  options?: RequestOptions & {
    skills?: string[];
    limit?: number;
    cursor?: number;
    refresh?: boolean;
  }
): Promise<MatchedRepositoriesResponse> {
  const clean = encodeURIComponent(username.trim().replace(/^@/, ""));
  const query = new URLSearchParams();
  if (options?.skills && options.skills.length > 0) {
    options.skills.forEach((s) => query.append("skills", s));
  }
  if (options?.limit !== undefined) {
    query.append("limit", options.limit.toString());
  }
  if (options?.cursor !== undefined) {
    query.append("cursor", options.cursor.toString());
  }
  if (options?.refresh) {
    query.append("refresh", "true");
  }
  const queryString = query.toString() ? `?${query.toString()}` : "";
  return typedRequest<MatchedRepositoriesResponse>(
    `/api/matching/users/${clean}/repositories${queryString}`,
    options
  );
}

/**
 * Fetches capped similar open issues from the backend content-similarity endpoint (Issue #519).
 */
export async function fetchSimilarIssues(
  sourceIssue: {
    id: number;
    title: string;
    repository?: string;
    url?: string;
    state?: string;
    language?: string;
    labels?: string[];
    topics?: string[];
  },
  options?: RequestOptions & { limit?: number; refresh?: boolean }
): Promise<SimilarIssuesResponse> {
  const query = new URLSearchParams();
  if (options?.limit !== undefined) {
    query.append("limit", String(options.limit));
  }
  if (options?.refresh) {
    query.append("refresh", "true");
  }
  const qs = query.toString() ? `?${query.toString()}` : "";
  return typedRequest<SimilarIssuesResponse>(`/api/issues/similar${qs}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: sourceIssue.id,
      title: sourceIssue.title,
      repository: sourceIssue.repository,
      url: sourceIssue.url,
      state: sourceIssue.state || "open",
      language: sourceIssue.language,
      labels: sourceIssue.labels || [],
      topics: sourceIssue.topics || [],
    }),
    signal: options?.signal,
    timeoutMs: options?.timeoutMs,
    retries: options?.retries,
    retryDelayMs: options?.retryDelayMs,
  });
}

/**
 * Diagnoses why a specific GitHub issue or repository URL was excluded or where it ranks (Issue #518).
 */
export async function checkWhyNotRecommended(
  payload: WhyNotRecommendedRequest,
  options?: RequestOptions
): Promise<WhyNotRecommendedResponse> {
  return typedRequest<WhyNotRecommendedResponse>("/api/matching/why-not", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: options?.signal,
    timeoutMs: options?.timeoutMs,
    retries: options?.retries,
    retryDelayMs: options?.retryDelayMs,
  });
}

/**
 * Fetches current OAuth authentication status of the visitor (Issue #482).
 */
export async function fetchAuthStatus(options?: RequestOptions): Promise<AuthUserStatus> {
  return typedRequest<AuthUserStatus>("/api/auth/me", options);
}

/**
 * Signs out of the current visitor session, clearing the HttpOnly cookie (Issue #482).
 */
export async function logoutUser(options?: RequestOptions): Promise<{ authenticated: boolean }> {
  return typedRequest<{ authenticated: boolean }>("/api/auth/logout", {
    method: "POST",
    ...options,
  });
}
