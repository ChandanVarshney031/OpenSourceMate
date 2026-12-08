import type { IssueClaritySummary, IssueRecommendation } from "../types/api";

export const MIN_CLARITY_BODY_LENGTH = 120;
export const MAX_CLARITY_BONUS = 4;
export const MAX_CLARITY_SIGNALS = 6;

const CHECKLIST_RE = /(?:^|\r?\n)\s*(?:[-*+]|\d+\.)\s+\[[ xX]\]/;
const STEPS_TO_REPRODUCE_RE =
  /\b(?:steps?\s+to\s+reproduce|how\s+to\s+reproduce|reproduction\s+steps?|repro\s+steps?|to\s+reproduce)\b/i;
const EXPECTED_BEHAVIOR_RE =
  /\b(?:expected\s+beha(?:viour|vior)|expected\s+(?:output|result|outcome)|acceptance\s+criteria)\b/i;
const CODE_FENCE_RE = /```[\s\S]*?```/;
const INLINE_CODE_RE = /`[^`\n]{2,}`/;
const FILE_PATH_RE =
  /(?:^|[\s(`"'])(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+\.[A-Za-z0-9]{1,8}\b|\b[A-Za-z0-9_-]+\.(?:py|ts|tsx|js|jsx|rs|go|java|rb|md|json|yml|yaml|css|scss|html|sql|sh)\b/;
const MARKDOWN_LINK_RE = /\[[^\]]+\]\((?:https?:\/\/|\/|#|\.)[^)]+\)/;
const DOC_URL_RE =
  /https?:\/\/\S*(?:docs|documentation|readme|contributing|wiki|guide|manual|mdn|react\.dev|fastapi|nextjs|python\.org)\S*/i;
const DOC_PATH_RE = /\b(?:README\.md|CONTRIBUTING\.md|docs\/[A-Za-z0-9_./-]+)\b/i;

/**
 * Deterministically evaluates an issue body for beginner-friendly clarity signals
 * without invoking any AI or external network service.
 *
 * Signals checked (max 6):
 * 1. Checklists (- [ ] / - [x])
 * 2. Steps to reproduce
 * 3. Expected behaviour / acceptance criteria
 * 4. File paths or code blocks
 * 5. Links to relevant docs
 * 6. Minimum body length (>= 120 non-whitespace-trimmed characters)
 *
 * Ranking bonus is capped at MAX_CLARITY_BONUS (4 points):
 * - Clear (>= 4 signals): +4
 * - OK (2-3 signals): +2
 * - Vague (0-1 signals or empty body): 0
 */
export function evaluateIssueClarity(body?: string | null): IssueClaritySummary {
  const text = typeof body === "string" ? body.trim() : "";
  if (!text) {
    return {
      label: "Vague",
      score: 0,
      max_score: MAX_CLARITY_SIGNALS,
      signals: [],
      ranking_bonus: 0,
      summary: "No clarity signals detected (empty or brief description).",
    };
  }

  const signals: string[] = [];

  if (CHECKLIST_RE.test(text)) {
    signals.push("Checklists");
  }
  if (STEPS_TO_REPRODUCE_RE.test(text)) {
    signals.push("Steps to reproduce");
  }
  if (EXPECTED_BEHAVIOR_RE.test(text)) {
    signals.push("Expected behaviour");
  }
  if (CODE_FENCE_RE.test(text) || INLINE_CODE_RE.test(text) || FILE_PATH_RE.test(text)) {
    signals.push("File paths or code blocks");
  }
  if (MARKDOWN_LINK_RE.test(text) || DOC_URL_RE.test(text) || DOC_PATH_RE.test(text)) {
    signals.push("Links to relevant docs");
  }
  if (text.length >= MIN_CLARITY_BODY_LENGTH) {
    signals.push("Minimum body length");
  }

  const count = signals.length;
  let label: IssueClaritySummary["label"] = "Vague";
  let rawBonus = 0;

  if (count >= 4) {
    label = "Clear";
    rawBonus = 4;
  } else if (count >= 2) {
    label = "OK";
    rawBonus = 2;
  }

  const rankingBonus = Math.min(rawBonus, MAX_CLARITY_BONUS);
  const summary =
    signals.length > 0
      ? `${label} (${count}/${MAX_CLARITY_SIGNALS} signals: ${signals.join(", ")})`
      : "No clarity signals detected (empty or brief description).";

  return {
    label,
    score: count,
    max_score: MAX_CLARITY_SIGNALS,
    signals,
    ranking_bonus: rankingBonus,
    summary,
  };
}

/**
 * Resolves clarity metadata from an issue, preferring pre-computed backend clarity
 * when present and falling back to deterministic client evaluation of issue.body.
 */
export function resolveIssueClarity(issue: Pick<IssueRecommendation, "body" | "clarity">): IssueClaritySummary {
  if (
    issue.clarity &&
    typeof issue.clarity.label === "string" &&
    Array.isArray(issue.clarity.signals)
  ) {
    return issue.clarity;
  }
  return evaluateIssueClarity(issue.body);
}

/**
 * Formats a concise human- and screen-reader-friendly tooltip listing detected signals.
 */
export function formatClarityTooltip(clarity: IssueClaritySummary): string {
  if (!clarity.signals || clarity.signals.length === 0) {
    return `Clarity: ${clarity.label} — No signals found (empty or brief issue description).`;
  }
  return `Clarity: ${clarity.label} (${clarity.score}/${clarity.max_score}) — Signals found: ${clarity.signals.join(", ")}.`;
}
