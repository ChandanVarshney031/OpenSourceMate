/**
 * Maps frontend errors and empty states to specific answers in the Help & FAQ page (/faq#<id>).
 */

export type FaqErrorTopic =
  | "user-not-found"
  | "private-profile"
  | "rate-limit-reached"
  | "no-issues-found"
  | "how-scoring-works"
  | "how-to-report-problem";

export interface FaqLinkInfo {
  topic: FaqErrorTopic;
  href: string;
  label: string;
}

export const FAQ_PAGE_PATH = "/faq";

export function getFaqTopicHref(topic: FaqErrorTopic): string {
  return `${FAQ_PAGE_PATH}#${topic}`;
}

export function resolveFaqLinkForError(context: {
  status?: number;
  code?: string;
  message?: string;
}): FaqLinkInfo {
  const status = context.status;
  const code = (context.code || "").toUpperCase();
  const msg = (context.message || "").toLowerCase();

  if (
    status === 429 ||
    code === "RATE_LIMIT_EXCEEDED" ||
    msg.includes("rate limit") ||
    msg.includes("too many requests")
  ) {
    return {
      topic: "rate-limit-reached",
      href: getFaqTopicHref("rate-limit-reached"),
      label: "Why did I hit a rate limit? →",
    };
  }

  if (
    status === 422 ||
    status === 403 ||
    code === "ORGANIZATION_ACCOUNT" ||
    code === "ACCOUNT_SUSPENDED" ||
    msg.includes("organization") ||
    msg.includes("suspended") ||
    msg.includes("private")
  ) {
    return {
      topic: "private-profile",
      href: getFaqTopicHref("private-profile"),
      label: "About private & org accounts →",
    };
  }

  if (
    status === 404 ||
    code === "NOT_FOUND" ||
    code === "INVALID_USERNAME" ||
    code === "ACCOUNT_RENAMED" ||
    code === "EMPTY" ||
    code === "TOO_LONG" ||
    code === "STARTS_WITH_HYPHEN" ||
    code === "ENDS_WITH_HYPHEN" ||
    code === "CONSECUTIVE_HYPHENS" ||
    code === "INVALID_CHARACTERS" ||
    msg.includes("not found") ||
    msg.includes("username") ||
    msg.includes("hyphen") ||
    msg.includes("renamed")
  ) {
    return {
      topic: "user-not-found",
      href: getFaqTopicHref("user-not-found"),
      label: "Troubleshoot username & 404 errors →",
    };
  }

  if (
    msg.includes("no matching") ||
    msg.includes("no issues") ||
    msg.includes("empty")
  ) {
    return {
      topic: "no-issues-found",
      href: getFaqTopicHref("no-issues-found"),
      label: "Why were no issues found? →",
    };
  }

  return {
    topic: "how-to-report-problem",
    href: getFaqTopicHref("how-to-report-problem"),
    label: "Troubleshooting & how to report →",
  };
}
