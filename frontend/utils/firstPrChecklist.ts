export interface FirstPrStep {
  id: string;
  title: string;
  description: string;
  linkLabel?: string;
  linkUrl?: string;
  command?: string;
}

export interface FirstPrLinks {
  contributingUrl: string | null;
  forkUrl: string;
  issueUrl: string;
  issueCommentUrl: string;
  openPrUrl?: string;
}

export interface FirstPrGitCommands {
  cloneAndBranch: string;
  commitAndPush: string;
  clone?: string;
  branch?: string;
  commit?: string;
  push?: string;
}

/**
 * Extracts the GitHub issue number from an issue URL, falling back to fallbackId.
 * Gracefully handles null, undefined, and non-standard issue URLs without throwing.
 */
export function extractIssueNumber(
  issueUrl?: string | null,
  fallbackId?: number | string
): number | string {
  if (!issueUrl || typeof issueUrl !== "string") {
    return fallbackId ?? "issue";
  }
  const match = issueUrl.match(/\/issues\/(\d+)/);
  if (match && match[1]) {
    return Number(match[1]);
  }
  return fallbackId ?? "issue";
}

/**
 * Builds repository and issue links for the How to Contribute panel.
 * Omits contributingUrl when hasContributing is false, null, or undefined.
 * Safely guards against missing or malformed repository and URL parameters.
 */
export function buildChecklistLinks(
  repository?: string | null,
  issueUrl?: string | null,
  hasContributing?: boolean | null
): FirstPrLinks {
  const cleanRepo = (repository || "").trim().replace(/^\/+|\/+$/g, "");
  const cleanIssueUrl = (issueUrl || "").trim().replace(/#.*$/, "");

  return {
    contributingUrl:
      Boolean(hasContributing) && cleanRepo
        ? `https://github.com/${cleanRepo}/blob/HEAD/CONTRIBUTING.md`
        : null,
    forkUrl: cleanRepo ? `https://github.com/${cleanRepo}/fork` : "https://github.com",
    issueUrl:
      cleanIssueUrl ||
      (cleanRepo ? `https://github.com/${cleanRepo}/issues` : "https://github.com"),
    issueCommentUrl: cleanIssueUrl
      ? `${cleanIssueUrl}#new_comment_field`
      : cleanRepo
        ? `https://github.com/${cleanRepo}/issues#new_comment_field`
        : "https://github.com",
    openPrUrl: cleanRepo ? `https://github.com/${cleanRepo}/compare` : "https://github.com",
  };
}

/**
 * Generates copyable git commands pre-filled with the repository name and issue number.
 */
export function buildGitCommands(
  repository?: string | null,
  issueNumber: number | string = "issue"
): FirstPrGitCommands {
  const repoParts = (repository || "").trim().split("/").filter(Boolean);
  const repoName = repoParts[1] || repoParts[0] || "repo";
  const branchName = `fix/issue-${issueNumber}`;

  const cloneCmd = `git clone https://github.com/<your-username>/${repoName}.git && cd ${repoName}`;
  const branchCmd = `git checkout -b ${branchName}`;
  const commitCmd = `git commit -m "fix: resolve #${issueNumber}"`;
  const pushCmd = `git push -u origin ${branchName}`;

  return {
    clone: cloneCmd,
    branch: branchCmd,
    commit: commitCmd,
    push: pushCmd,
    cloneAndBranch: `${cloneCmd} && ${branchCmd}`,
    commitAndPush: `git add . && ${commitCmd} && ${pushCmd}`,
  };
}

/**
 * Builds the applicable How to Contribute checklist steps for an issue.
 * Hides the CONTRIBUTING step when the repository has no CONTRIBUTING file.
 */
export function buildFirstPrSteps(options: {
  repository?: string | null;
  issueUrl?: string | null;
  issueId?: number | string;
  hasContributing?: boolean | null;
}): FirstPrStep[] {
  const issueNumber = extractIssueNumber(options.issueUrl, options.issueId);
  const links = buildChecklistLinks(options.repository, options.issueUrl, options.hasContributing);
  const commands = buildGitCommands(options.repository, issueNumber);

  const steps: FirstPrStep[] = [];

  if (links.contributingUrl) {
    steps.push({
      id: "read-contributing",
      title: "Read the CONTRIBUTING guide",
      description: "Check setup instructions, coding conventions, and PR guidelines.",
      linkLabel: "Open CONTRIBUTING.md ↗",
      linkUrl: links.contributingUrl,
    });
  }

  steps.push(
    {
      id: "ask-assigned",
      title: "Ask to be assigned",
      description:
        "Leave a short, polite comment on the issue letting maintainers know you'd like to work on it, and wait for assignment where the project asks for it to prevent duplicate effort.",
      linkLabel: "Comment on issue ↗",
      linkUrl: links.issueCommentUrl,
    },
    {
      id: "fork-and-branch",
      title: "Fork repository & create a branch",
      description:
        "Fork the repository to your GitHub account, clone it locally, and create a feature branch.",
      linkLabel: "Fork repository ↗",
      linkUrl: links.forkUrl,
      command: commands.cloneAndBranch,
    },
    {
      id: "run-tests",
      title: "Implement fix & run tests locally",
      description: "Verify existing tests pass and add tests covering your changes.",
    },
    {
      id: "open-pr",
      title: `Commit, push & open a PR referencing #${issueNumber}`,
      description: `Commit your changes, push your branch, and open a pull request mentioning "Closes #${issueNumber}".`,
      linkLabel: "Open pull request ↗",
      linkUrl: links.openPrUrl || links.issueUrl,
      command: commands.commitAndPush,
    }
  );

  return steps;
}

export function getChecklistStorageKey(repository: string, issueId: number | string): string {
  return `opensourcemate_first_pr_checklist:${repository}:${issueId}`;
}

export function loadChecklistProgress(
  repository: string,
  issueId: number | string
): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(getChecklistStorageKey(repository, issueId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function saveChecklistProgress(
  repository: string,
  issueId: number | string,
  progress: Record<string, boolean>
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getChecklistStorageKey(repository, issueId),
      JSON.stringify(progress)
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
