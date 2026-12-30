/**
 * AUTO-GENERATED FILE - DO NOT EDIT MANUALLY
 * Generated from OpenAPI Specification (Issue #526)
 * Run: npm run codegen:types
 */

export interface ApiEndpointInfoSerializer {
  is_default: boolean;
  prefix: string;
  resources: string[];
  status: string;
}

export interface ApiVersionOverviewSerializer {
  available_versions: ApiEndpointInfoSerializer[];
  current_version: string;
  documentation: OpenApiMetadataSerializer;
  service: string;
}

export interface AuthSessionSerializer {
  authenticated: boolean;
  avatar_url?: string | null;
  username?: string | null;
}

export interface ContributionRequirementsResponseSerializer {
  cla_dco: RequirementItemSerializer;
  code_of_conduct: RequirementItemSerializer;
  contributing: RequirementItemSerializer;
  license: RequirementItemSerializer;
  /** Repository full name, e.g. owner/repo */
  repository: string;
}

/**
 * Breakdown of points contributing to the newcomer-friendliness score.
 */
export interface DiscoveredRepoScoreBreakdownSerializer {
  /** Points awarded for open beginner issues (max 30) */
  beginner_issues_points: number;
  /** Points awarded for Code of Conduct (max 20) */
  code_of_conduct_points: number;
  /** Points awarded for CONTRIBUTING guide (max 25) */
  contributing_points: number;
  /** Points awarded for recent activity (max 25) */
  recent_activity_points: number;
  /** Sum of newcomer-friendliness points (0-100) */
  total_score: number;
}

/**
 * Response envelope for discovered welcoming repositories.
 */
export interface DiscoveredRepositoriesResponseSerializer {
  /** Target languages evaluated */
  languages?: string[];
  /** Ranked list of welcoming repositories */
  repositories?: DiscoveredRepositorySerializer[];
  /** Active language filter if any */
  selected_language?: string | null;
  /** Active stars filter criteria */
  stars_filter?: Record<string, unknown>;
  /** Total count of discovered repositories */
  total_count?: number;
}

/**
 * Discovered repository item with newcomer-friendliness ranking.
 */
export interface DiscoveredRepositorySerializer {
  /** Project description */
  description?: string | null;
  /** Forks count */
  forks?: number;
  /** Repository full slug (owner/repo) */
  full_name: string;
  /** Count of open beginner/good first issues */
  good_first_issues_count?: number;
  /** Whether repository has CODE_OF_CONDUCT */
  has_code_of_conduct?: boolean;
  /** Whether repository has CONTRIBUTING guidelines */
  has_contributing?: boolean;
  /** Web URL to repository */
  html_url: string;
  /** Primary repository language */
  language?: string | null;
  /** ISO timestamp of most recent activity */
  last_activity_at?: string | null;
  /** Repository short name */
  name: string;
  /** Calculated newcomer friendliness score (0-100) */
  newcomer_friendliness_score?: number;
  /** Friendliness tier classification */
  newcomer_friendliness_tier?: string;
  /** Total count of open issues */
  open_issues_count?: number;
  score_breakdown: DiscoveredRepoScoreBreakdownSerializer;
  /** Stargazer count */
  stars?: number;
}

export interface ErrorDetailSerializer {
  /** Unique machine-readable error code */
  code: string;
  /** Optional diagnostic details or validation error list */
  details?: unknown;
  /** Human-readable error description */
  message: string;
}

export interface ErrorResponseSerializer {
  /** Legacy error message or list of request validation errors */
  detail: string | Record<string, unknown>[];
  error: ErrorDetailSerializer;
  reset_at?: string | null;
}

export interface ExtendedGitHubUserProfileSerializer {
  /** URL to avatar image */
  avatar_url: string;
  bio?: string | null;
  blog?: string | null;
  company?: string | null;
  created_at?: string | null;
  fetched_at?: string | null;
  /** Follower count */
  followers: number;
  /** Following count */
  following: number;
  location?: string | null;
  name?: string | null;
  /** Public GitHub profile URL */
  profile_url: string;
  /** Public gist count */
  public_gists?: number;
  /** Number of public repositories */
  public_repositories: number;
  twitter_username?: string | null;
  /** GitHub handle/login */
  username: string;
}

export interface ExtractedSkillItem {
  category: string;
  confidence: number;
  occurrences: number;
  skill: string;
}

export interface HealthDiagnosticsSerializer {
  /** In-memory cache metrics */
  cache: Record<string, unknown>;
  /** GitHub API connectivity and rate limit stats */
  github: Record<string, unknown>;
  service?: string;
  /** Overall health status */
  status: string;
  version?: string;
}

export interface HealthResponseSerializer {
  /** Service identifier */
  service?: string;
  /** Current service health status */
  status?: string;
  /** API semantic version */
  version?: string;
}

export interface IssueAnalysisRequestSerializer {
  /** Raw or parsed GitHub issue dictionary */
  issue: Record<string, unknown>;
  user_skills?: string[];
}

export interface IssueSearchResponseSerializer {
  issues?: Record<string, unknown>[];
  /** Total count of matching issues */
  total_count: number;
}

export interface OpenApiMetadataSerializer {
  docs_url: string | null;
  enabled: boolean;
  openapi_url: string | null;
  redoc_url: string | null;
  tags: string[];
  title: string;
  version: string;
}

export interface PastedTextAnalysisRequest {
  text: string;
}

export interface PastedTextAnalysisResponse {
  categories: Record<string, number>;
  character_count: number;
  skills: ExtractedSkillItem[];
  total_extracted: number;
}

export interface ReadinessResponseSerializer {
  /** Optional diagnostic or error details */
  details?: unknown;
  /** Whether upstream GitHub API is reachable within short timeout */
  github_reachable: boolean;
  service?: string;
  /** Current service readiness status: ready or not_ready */
  status: string;
  version?: string;
}

export interface RepositoryDetailsSerializer {
  cached?: boolean;
  contributing_url?: string | null;
  default_branch?: string | null;
  description?: string | null;
  forks?: number;
  language_breakdown?: RepositoryLanguageBreakdownSerializer[];
  languages?: string[];
  last_commit_date?: string | null;
  license?: string | null;
  /** Repository name */
  name: string;
  open_issues_count?: number;
  /** Repository owner login */
  owner: string;
  /** Full repository slug (owner/repo) */
  repository: string;
  stars?: number;
  topics?: string[];
  /** HTML URL to the repository on GitHub */
  url: string;
}

export interface RepositoryItemSerializer {
  description?: string | null;
  forks?: number;
  is_fork?: boolean;
  language?: string | null;
  /** Repository name */
  name: string;
  stars?: number;
  updated_at?: string | null;
  /** HTML URL to repository */
  url: string;
}

export interface RepositoryLanguageBreakdownSerializer {
  /** Programming language name */
  name: string;
  percentage: number;
}

export interface RepositoryListSerializer {
  fetched_at?: string | null;
  has_more?: boolean;
  repositories?: RepositoryItemSerializer[];
  /** Total repository count returned */
  repository_count: number;
  total_pages_fetched?: number;
  /** Target GitHub username */
  username: string;
}

export interface RequirementItemSerializer {
  /** Whether the requirement file or signal was detected */
  detected: boolean;
  name?: string | null;
  /** Status: 'present' or 'unknown' */
  status?: string;
  type?: string | null;
  url?: string | null;
}

export interface SkillEvidenceRepository {
  bytes?: number | null;
  last_updated?: string | null;
  /** Repository full name or name */
  name: string;
  share?: number | null;
  url?: string | null;
}

export interface SkillItemSerializer {
  evidence?: SkillEvidenceRepository[];
  group?: string | null;
  /** Skill / technology name */
  name: string;
  /** Skill percentage weight */
  percentage: number;
  proficiency?: string | null;
  proficiency_reason?: string | null;
  proficiency_score?: number | null;
  /** Number of repositories using this skill */
  repository_count: number;
  subskills?: string[] | null;
  type?: string | null;
  weight?: number | null;
}

export interface TopRepositoriesResponseSerializer {
  exclude_forks?: boolean;
  most_recent?: RepositoryItemSerializer[];
  top_by_stars?: RepositoryItemSerializer[];
  /** GitHub username */
  username: string;
}

export interface UserSkillsSerializer {
  analyzed_at?: string | null;
  groups?: Record<string, string[]> | null;
  skills?: SkillItemSerializer[];
  /** Total count of analyzed repositories */
  total_repositories_analyzed: number;
  /** GitHub username analyzed */
  username: string;
}

export interface ApiComponents {
  schemas: {
    ApiEndpointInfoSerializer: ApiEndpointInfoSerializer;
    ApiVersionOverviewSerializer: ApiVersionOverviewSerializer;
    AuthSessionSerializer: AuthSessionSerializer;
    ContributionRequirementsResponseSerializer: ContributionRequirementsResponseSerializer;
    DiscoveredRepoScoreBreakdownSerializer: DiscoveredRepoScoreBreakdownSerializer;
    DiscoveredRepositoriesResponseSerializer: DiscoveredRepositoriesResponseSerializer;
    DiscoveredRepositorySerializer: DiscoveredRepositorySerializer;
    ErrorDetailSerializer: ErrorDetailSerializer;
    ErrorResponseSerializer: ErrorResponseSerializer;
    ExtendedGitHubUserProfileSerializer: ExtendedGitHubUserProfileSerializer;
    ExtractedSkillItem: ExtractedSkillItem;
    HealthDiagnosticsSerializer: HealthDiagnosticsSerializer;
    HealthResponseSerializer: HealthResponseSerializer;
    IssueAnalysisRequestSerializer: IssueAnalysisRequestSerializer;
    IssueSearchResponseSerializer: IssueSearchResponseSerializer;
    OpenApiMetadataSerializer: OpenApiMetadataSerializer;
    PastedTextAnalysisRequest: PastedTextAnalysisRequest;
    PastedTextAnalysisResponse: PastedTextAnalysisResponse;
    ReadinessResponseSerializer: ReadinessResponseSerializer;
    RepositoryDetailsSerializer: RepositoryDetailsSerializer;
    RepositoryItemSerializer: RepositoryItemSerializer;
    RepositoryLanguageBreakdownSerializer: RepositoryLanguageBreakdownSerializer;
    RepositoryListSerializer: RepositoryListSerializer;
    RequirementItemSerializer: RequirementItemSerializer;
    SkillEvidenceRepository: SkillEvidenceRepository;
    SkillItemSerializer: SkillItemSerializer;
    TopRepositoriesResponseSerializer: TopRepositoriesResponseSerializer;
    UserSkillsSerializer: UserSkillsSerializer;
  };
}

export interface ApiPaths {
  "/api": {
    get: {
      response: ApiVersionOverviewSerializer;
    };
  };
  "/api/health": {
    get: {
      response: HealthResponseSerializer;
    };
  };
  "/api/health/diagnostics": {
    get: {
      response: HealthDiagnosticsSerializer;
    };
  };
  "/api/metrics": {
    get: {
      response: Record<string, unknown>;
    };
  };
  "/api/programs": {
    get: {
      response: Record<string, unknown>;
    };
  };
  "/api/ready": {
    get: {
      response: ReadinessResponseSerializer;
    };
  };
  "/api/v1": {
    get: {
      response: ApiVersionOverviewSerializer;
    };
  };
  "/api/v1/ai/analyze-issue": {
    post: {
      body: IssueAnalysisRequestSerializer;
      response: Record<string, unknown>;
    };
  };
  "/api/v1/auth/callback": {
    get: {
      query: {
        code: string;
        state: string;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/auth/github/callback": {
    get: {
      query: {
        code?: string | null;
        state?: string | null;
        error?: string | null;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/auth/github/login": {
    get: {
      response: Record<string, unknown>;
    };
  };
  "/api/v1/auth/login": {
    get: {
      response: Record<string, unknown>;
    };
  };
  "/api/v1/auth/logout": {
    post: {
      response: Record<string, unknown>;
    };
  };
  "/api/v1/auth/me": {
    get: {
      response: Record<string, unknown>;
    };
  };
  "/api/v1/auth/session": {
    get: {
      response: AuthSessionSerializer;
    };
  };
  "/api/v1/badge/{username}.svg": {
    get: {
      path: {
        username: string;
      };
      query: {
        theme?: string;
        refresh?: boolean;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/github/repos/{owner}/{repo}": {
    get: {
      path: {
        owner: string;
        repo: string;
      };
      query: {
        refresh?: boolean;
      };
      response: RepositoryDetailsSerializer;
    };
  };
  "/api/v1/github/users/autocomplete": {
    get: {
      query: {
        q: string;
        limit?: number;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/github/users/{username}": {
    get: {
      path: {
        username: string;
      };
      query: {
        refresh?: boolean;
      };
      response: ExtendedGitHubUserProfileSerializer;
    };
  };
  "/api/v1/github/users/{username}/external-prs": {
    get: {
      path: {
        username: string;
      };
      query: {
        limit?: number;
        refresh?: boolean;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/github/users/{username}/repositories": {
    get: {
      path: {
        username: string;
      };
      query: {
        refresh?: boolean;
      };
      response: RepositoryListSerializer;
    };
  };
  "/api/v1/github/users/{username}/skills": {
    get: {
      path: {
        username: string;
      };
      query: {
        include_forks?: boolean;
        ignore_noise?: boolean;
        group_related?: boolean;
        include_proficiency?: boolean;
        refresh?: boolean;
      };
      response: UserSkillsSerializer;
    };
  };
  "/api/v1/github/users/{username}/starred-interests": {
    get: {
      path: {
        username: string;
      };
      query: {
        limit?: number;
        refresh?: boolean;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/github/users/{username}/top-repositories": {
    get: {
      path: {
        username: string;
      };
      query: {
        exclude_forks?: boolean;
        refresh?: boolean;
      };
      response: TopRepositoriesResponseSerializer;
    };
  };
  "/api/v1/health": {
    get: {
      response: HealthResponseSerializer;
    };
  };
  "/api/v1/health/diagnostics": {
    get: {
      response: HealthDiagnosticsSerializer;
    };
  };
  "/api/v1/issues/search": {
    get: {
      query: {
        language?: string | null;
        label?: string | null;
        keyword?: string | null;
        per_page?: number;
      };
      response: IssueSearchResponseSerializer;
    };
  };
  "/api/v1/issues/similar": {
    post: {
      query: {
        limit?: number;
        refresh?: boolean;
      };
      body: Record<string, unknown>;
      response: Record<string, unknown>;
    };
  };
  "/api/v1/matching/explain": {
    post: {
      body: Record<string, unknown>;
      response: Record<string, unknown>;
    };
  };
  "/api/v1/matching/programs": {
    get: {
      response: Record<string, unknown>;
    };
  };
  "/api/v1/matching/users/{username}/feed.atom": {
    get: {
      path: {
        username: string;
      };
      query: {
        skills?: string[] | null;
        program?: string | null;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/matching/users/{username}/issues": {
    get: {
      path: {
        username: string;
      };
      query: {
        exclude_stale?: boolean;
        skills?: string[] | null;
        program?: string | null;
        max_per_repo?: number;
        limit?: number;
        cursor?: number;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/matching/users/{username}/repositories": {
    get: {
      path: {
        username: string;
      };
      query: {
        skills?: string[] | null;
        limit?: number;
        cursor?: number;
        refresh?: boolean;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/matching/why-not": {
    post: {
      body: Record<string, unknown>;
      response: Record<string, unknown>;
    };
  };
  "/api/v1/metrics": {
    get: {
      response: Record<string, unknown>;
    };
  };
  "/api/v1/programs": {
    get: {
      response: Record<string, unknown>;
    };
  };
  "/api/v1/ready": {
    get: {
      response: ReadinessResponseSerializer;
    };
  };
  "/api/v1/repositories/discover": {
    get: {
      query: {
        language?: string | null;
        languages?: string | null;
        username?: string | null;
        min_stars?: number;
        max_stars?: number | null;
        limit?: number;
      };
      response: DiscoveredRepositoriesResponseSerializer;
    };
  };
  "/api/v1/repositories/friendliness": {
    get: {
      query: {
        repo: string;
      };
      response: Record<string, unknown>;
    };
  };
  "/api/v1/repositories/requirements": {
    get: {
      query: {
        repo: string;
      };
      response: ContributionRequirementsResponseSerializer;
    };
  };
  "/api/v1/skills/analyze-text": {
    post: {
      body: PastedTextAnalysisRequest;
      response: PastedTextAnalysisResponse;
    };
  };
  "/health": {
    get: {
      response: HealthResponseSerializer;
    };
  };
  "/metrics": {
    get: {
      response: Record<string, unknown>;
    };
  };
  "/ready": {
    get: {
      response: ReadinessResponseSerializer;
    };
  };
}
