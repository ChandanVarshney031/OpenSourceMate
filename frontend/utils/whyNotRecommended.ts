export interface UrlValidationResult {
  isValid: boolean;
  normalizedUrl?: string;
  kind?: "repository" | "issue";
  repository?: string;
  issueNumber?: number;
  error?: string;
}

const USERNAME_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;
const REPO_NAME_REGEX = /^[a-zA-Z0-9._-]{1,100}$/;
const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const RESERVED_GITHUB_PATHS = new Set([
  "about",
  "account",
  "collections",
  "contact",
  "customer-stories",
  "enterprise",
  "events",
  "explore",
  "features",
  "issues",
  "join",
  "login",
  "marketplace",
  "notifications",
  "organizations",
  "orgs",
  "pricing",
  "pulls",
  "readme",
  "search",
  "security",
  "session",
  "sessions",
  "settings",
  "site",
  "sponsors",
  "team",
  "topics",
  "trending",
]);

/**
 * Strictly validates that user input is a GitHub repository or issue URL on github.com.
 */
export function validateGitHubIssueOrRepoUrl(rawUrl: string): UrlValidationResult {
  const clean = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!clean) {
    return {
      isValid: false,
      error: "Please enter a GitHub repository or issue URL.",
    };
  }

  if (!/^https?:\/\//i.test(clean)) {
    return {
      isValid: false,
      error:
        "Invalid URL format. Include https:// (e.g. https://github.com/owner/repo or https://github.com/owner/repo/issues/123).",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return {
      isValid: false,
      error: "Invalid URL format. Please enter a valid GitHub URL.",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      isValid: false,
      error: "URL must not contain credentials.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    return {
      isValid: false,
      error: "Only github.com repository or issue URLs are supported.",
    };
  }

  const segments = parsed.pathname
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length < 2) {
    return {
      isValid: false,
      error:
        "URL must point to a repository (github.com/owner/repo) or issue (github.com/owner/repo/issues/123).",
    };
  }

  const owner = segments[0] ?? "";
  const repo = segments[1] ?? "";

  if (RESERVED_GITHUB_PATHS.has(owner.toLowerCase())) {
    return {
      isValid: false,
      error: `The path '/${owner}' is a reserved GitHub page, not a repository owner.`,
    };
  }

  if (!USERNAME_REGEX.test(owner)) {
    return {
      isValid: false,
      error: `Invalid GitHub owner '${owner}' in URL.`,
    };
  }

  if (repo === "." || repo === ".." || !REPO_NAME_REGEX.test(repo)) {
    return {
      isValid: false,
      error: `Invalid GitHub repository name '${repo}' in URL.`,
    };
  }

  const repository = `${owner}/${repo}`;
  const canonicalRepo = `https://github.com/${repository}`;

  if (segments.length === 2) {
    return {
      isValid: true,
      normalizedUrl: canonicalRepo,
      kind: "repository",
      repository,
    };
  }

  if (segments.length === 4 && segments[2]?.toLowerCase() === "issues") {
    const numSegment = segments[3] ?? "";
    if (!POSITIVE_INT_REGEX.test(numSegment)) {
      return {
        isValid: false,
        error: "Invalid issue number in URL. Expected /issues/<positive-number>.",
      };
    }
    const issueNumber = Number(numSegment);
    return {
      isValid: true,
      normalizedUrl: `${canonicalRepo}/issues/${issueNumber}`,
      kind: "issue",
      repository,
      issueNumber,
    };
  }

  if (segments[2] && ["pull", "pulls"].includes(segments[2].toLowerCase())) {
    return {
      isValid: false,
      error: "Pull request URLs are not supported. Paste a repository or issue URL.",
    };
  }

  return {
    isValid: false,
    error:
      "Unsupported GitHub path. Only repository (github.com/owner/repo) and issue (github.com/owner/repo/issues/123) URLs are supported.",
  };
}
