import { validateGitHubUsername } from "../utils/validation";

export type ExampleProfileKind = "developer" | "organization";

export interface ExampleProfile {
  /** Valid public GitHub username or organization login (without leading @). */
  username: string;
  /** Human-readable display label for screen readers and tooltips. */
  label: string;
  /** Distinguishes individual developer accounts from public organizations. */
  kind: ExampleProfileKind;
  /** Concise description shown in tooltips and accessible labels. */
  description: string;
}

/**
 * Curated public GitHub developers and organizations displayed under the landing search box
 * so first-time visitors can try OpenSourceMate in one click.
 *
 * Maintainers: append or update entries below using public accounts only.
 * The list is validated by `frontend/__tests__/exampleProfiles.test.ts`.
 */
export const EXAMPLE_PROFILES: readonly ExampleProfile[] = [
  {
    username: "octocat",
    label: "The Octocat",
    kind: "developer",
    description: "GitHub's public mascot profile with starter repositories",
  },
  {
    username: "torvalds",
    label: "Linus Torvalds",
    kind: "developer",
    description: "Creator of Linux and Git with C and systems repositories",
  },
  {
    username: "gaearon",
    label: "Dan Abramov",
    kind: "developer",
    description: "React core contributor focused on JavaScript and TypeScript",
  },
  {
    username: "vercel",
    label: "Vercel",
    kind: "organization",
    description: "Public organization maintaining Next.js and frontend tooling",
  },
];

/**
 * Validates a list of curated example profiles for completeness, uniqueness,
 * and strict GitHub username syntax compliance.
 */
export function validateExampleProfiles(profiles: readonly ExampleProfile[]): string[] {
  const errors: string[] = [];

  if (!Array.isArray(profiles) || profiles.length === 0) {
    return ["EXAMPLE_PROFILES must contain at least one example entry."];
  }

  const seen = new Set<string>();
  profiles.forEach((profile, index) => {
    const rawUsername = profile.username?.trim() ?? "";
    const normalized = rawUsername.toLowerCase();

    if (!rawUsername) {
      errors.push(`Entry #${index + 1} is missing a username.`);
    } else if (rawUsername.startsWith("@")) {
      errors.push(`Entry "${rawUsername}" must not include a leading '@'.`);
    } else {
      const result = validateGitHubUsername(rawUsername);
      if (!result.isValid) {
        errors.push(`Entry "${rawUsername}" has invalid GitHub username syntax: ${result.error}`);
      }
      if (seen.has(normalized)) {
        errors.push(`Duplicate example username "${rawUsername}".`);
      }
      seen.add(normalized);
    }

    if (!profile.label || !profile.label.trim()) {
      errors.push(`Entry "${rawUsername || `#${index + 1}`}" must include a non-empty label.`);
    }

    if (profile.kind !== "developer" && profile.kind !== "organization") {
      errors.push(`Entry "${rawUsername || `#${index + 1}`}" must have kind "developer" or "organization".`);
    }

    if (!profile.description || !profile.description.trim()) {
      errors.push(
        `Entry "${rawUsername || `#${index + 1}`}" must include a short description.`
      );
    }
  });

  return errors;
}
