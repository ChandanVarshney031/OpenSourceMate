/**
 * Strongly-typed API interface definitions for OpenSourceMate.
 * Covers all endpoints exposed by the FastAPI backend server.
 */

export interface GitHubUserProfile {
  username: string;
  name: string | null;
  bio: string | null;
  avatar_url: string;
  public_repositories: number;
  followers: number;
  following: number;
  profile_url: string;
  location?: string | null;
  company?: string | null;
  blog?: string | null;
  twitter_username?: string | null;
  created_at?: string;
  public_gists?: number;
  fetched_at?: string;
}

export type ProficiencyLevel = "Learning" | "Comfortable" | "Strong";

export interface SkillEvidenceRepository {
  name: string;
  url?: string | null;
  bytes?: number | null;
  share?: number | null;
  last_updated?: string | null;
}

export interface SkillItem {
  name: string;
  repository_count: number;
  percentage: number;
  type?: string | null;
  weight?: number | null;
  proficiency?: ProficiencyLevel;
  proficiency_score?: number;
  proficiency_reason?: string;
  group?: string | null;
  evidence?: SkillEvidenceRepository[];
}

export interface UserSkillsResponse {
  username: string;
  skills: SkillItem[];
  total_repositories_analyzed: number;
  analyzed_at?: string;
}

export interface ContributorProgram {
  id: string;
  name: string;
  description?: string;
  labels: string[];
  topics: string[];
  website?: string;
}

export interface ProgramsResponse {
  programs: ContributorProgram[];
}

export type IssueClarityLabel = "Clear" | "OK" | "Vague";

export interface IssueClaritySummary {
  label: IssueClarityLabel;
  score: number;
  max_score: number;
  signals: string[];
  ranking_bonus: number;
  summary: string;
}

export interface IssueRecommendation {
  id: number;
  title: string;
  repository: string;
  url: string;
  state: string;
  labels: string[];
  comments: number;
  created_at: string;
  updated_at: string;
  body?: string;
  author?: string;
  number?: number;
  language?: string;
  match_score?: number;
  score?: number;
  match_reasons?: string[];
  reasons?: string[];
  explanation?: string;
  is_ai_generated?: boolean;
  difficulty?: string;
  clarity?: IssueClaritySummary;
  is_mock?: boolean;
  is_learning_mode?: boolean;
  learning_skill?: string;
  repository_health?: RepositoryHealthResult;
  topics?: string[];
  programs?: string[];
}

export type HealthStatus = "Active" | "Slow" | "Inactive" | "Unknown";

export interface RepositoryHealthSignals {
  daysSinceLastCommit?: number | null;
  mergedPrShare?: number | null;
  medianResponseHours?: number | null;
  sampleCount?: number;
}

export interface RepositoryHealthResult {
  repository: string;
  status: HealthStatus;
  daysSinceLastCommit: number | null;
  mergedPrShare: number | null;
  medianResponseHours: number | null;
  sampleCount: number;
  tooltipText: string;
  ruleExplanation: string;
  cachedAt: number;
}

export interface AuthUserStatus {
  authenticated: boolean;
  username?: string | null;
  avatar_url?: string | null;
  using_visitor_token: boolean;
}

export interface MatchedIssuesResponse {
  username: string;
  skills?: string[];
  program?: string;
  recommendations: IssueRecommendation[];
  hidden_recommendations?: IssueRecommendation[];
  repo_cap?: number;
  total?: number;
  next_cursor?: number | null;
  limit?: number;
}

export interface SimilarIssueRecommendation extends IssueRecommendation {
  similarity_score: number;
  shared_traits: string[];
  shared_traits_summary: string;
}

export interface SimilarIssuesResponse {
  source_issue_id: number | string;
  similar_issues: SimilarIssueRecommendation[];
  total: number;
  limit: number;
  cached?: boolean;
}

export interface WhyNotExclusion {
  filter: "language" | "age" | "assigned" | "closed" | "archived" | "preferences" | string;
  message: string;
}

export interface WhyNotScoreComponents {
  language_points: number;
  keyword_points: number;
  good_first_issue_points: number;
  help_wanted_points: number;
  recency_points: number;
  comments_points: number;
}

export interface WhyNotScoreBreakdown {
  total_score: number;
  raw_score: number;
  matched_skills: string[];
  reasons: string[];
  components: WhyNotScoreComponents;
}

export interface WhyNotRecommendedRequest {
  url: string;
  username?: string;
  skills?: string[];
  language_filter?: string;
  label_filter?: string;
  program?: string;
  min_score?: number;
  limit?: number;
}

export interface WhyNotRecommendedResponse {
  status: "excluded" | "ranked" | "not_found";
  target_type: "issue" | "repository";
  url: string;
  repository: string;
  issue_title?: string | null;
  summary: string;
  exclusions: WhyNotExclusion[];
  score_breakdown: WhyNotScoreBreakdown | null;
  rank_position: number | null;
  total_compared: number;
  cached?: boolean;
}

export interface RecommendedRepositoryIssueSummary {
  id: number;
  title: string;
  url: string;
  labels: string[];
  updated_at?: string | null;
}

export interface RecommendedRepository {
  repository: string;
  url: string;
  issues_url: string;
  description?: string | null;
  primary_language?: string | null;
  good_first_issue_count: number;
  last_activity?: string | null;
  last_activity_label?: string;
  matched_skills: string[];
  skill_overlap_count: number;
  overlap_score: number;
  stars?: number | null;
  archived?: boolean;
  matching_issues?: RecommendedRepositoryIssueSummary[];
}

export interface MatchedRepositoriesResponse {
  username: string;
  skills: string[];
  repositories: RecommendedRepository[];
  total: number;
  next_cursor?: number | null;
  limit: number;
}

export interface RepositoryItem {
  name: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  is_fork: boolean;
  url: string;
  updated_at: string;
}

export interface DiscoveredRepoScoreBreakdown {
  beginner_issues_points: number;
  recent_activity_points: number;
  contributing_points: number;
  code_of_conduct_points: number;
  total_score: number;
}

export interface DiscoveredRepository {
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  stars: number;
  forks: number;
  language: string | null;
  open_issues_count: number;
  good_first_issues_count: number;
  has_contributing: boolean;
  has_code_of_conduct: boolean;
  last_activity_at: string | null;
  newcomer_friendliness_score: number;
  newcomer_friendliness_tier: "Very Welcoming" | "Welcoming" | "Moderate" | "Challenging" | string;
  score_breakdown: DiscoveredRepoScoreBreakdown;
}

export interface DiscoveredRepositoriesResponse {
  repositories: DiscoveredRepository[];
  total_count: number;
  languages: string[];
  selected_language?: string | null;
  stars_filter?: {
    min_stars: number;
    max_stars?: number | null;
  };
}

export interface UserRepositoriesResponse {
  username: string;
  repository_count: number;
  repositories: RepositoryItem[];
}

export interface RepositoryLanguageBreakdown {
  name: string;
  percentage: number;
}

export interface RepositoryDetails {
  repository: string;
  owner: string;
  name: string;
  description: string | null;
  url: string;
  stars: number;
  forks: number;
  open_issues_count: number;
  languages: string[];
  language_breakdown?: RepositoryLanguageBreakdown[];
  last_commit_date: string | null;
  contributing_url: string | null;
  default_branch?: string | null;
  license?: string | null;
  topics?: string[];
  cached?: boolean;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  timestamp?: string;
}

export interface ExternalPrItem {
  id: number;
  title: string;
  html_url: string;
  repository: string;
  created_at?: string;
  closed_at?: string;
}

export interface ExternalPrHistory {
  username: string;
  total_merged_prs: number;
  repositories_count: number;
  top_repositories: Array<{ repository: string; count: number }>;
  recent_prs: ExternalPrItem[];
  first_contribution_date?: string | null;
  contributor_tier?: "newcomer" | "experienced" | string;
}

export interface ApiErrorDetail {
  code?: string;
  message?: string;
  details?: unknown;
}

export interface ApiErrorResponse {
  error?: ApiErrorDetail;
  detail?: string;
  reset_at?: string | null;
  status_code?: number;
}

export interface CompleteAnalysisResult {
  profile: GitHubUserProfile;
  skills: UserSkillsResponse;
  issues?: MatchedIssuesResponse;
  externalPrs?: ExternalPrHistory;
}

/**
 * Type-level utility guards and assertion helpers for strict typing (Issue #139).
 */

export type Nullable<T> = T | null;
export type Optional<T> = T | undefined;
export type Maybe<T> = T | null | undefined;

/**
 * Asserts that a value is non-null and non-undefined.
 */
export function assertNonNull<T>(
  val: Maybe<T>,
  message = "Value cannot be null or undefined"
): asserts val is T {
  if (val === null || val === undefined) {
    throw new TypeError(message);
  }
}

/**
 * Non-throwing check if a value is defined and non-null.
 */
export function isDefined<T>(val: Maybe<T>): val is T {
  return val !== null && val !== undefined;
}

/**
 * Strict key lookup safe from prototype poisoning and unchecked index access.
 */
export function hasProperty<K extends string>(obj: unknown, key: K): obj is Record<K, unknown> {
  return typeof obj === "object" && obj !== null && Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Safe integer parser returning a fallback instead of NaN.
 */
export function safeParseInt(value: string | number | null | undefined, fallback = 0): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.floor(value) : fallback;
  }
  if (!value) return fallback;
  const parsed = parseInt(String(value), 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

/**
 * Safe string trimmer returning empty string for nullish values.
 */
export function safeTrim(value: Maybe<string>): string {
  return value ? value.trim() : "";
}

/**
 * Discriminated union for asynchronous operation state machines.
 */
export type AsyncState<T, E = Error> =
  | { status: "idle"; data?: undefined; error?: undefined }
  | { status: "loading"; data?: undefined; error?: undefined }
  | { status: "success"; data: T; error?: undefined }
  | { status: "error"; data?: undefined; error: E };

/**
 * Paginated API envelope format.
 */
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  per_page: number;
  has_more: boolean;
}
