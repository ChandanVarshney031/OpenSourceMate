import type { IssueRecommendation } from "../types/api";
import {
  evaluateIssueClarity,
  formatClarityTooltip,
  MAX_CLARITY_BONUS,
  MIN_CLARITY_BODY_LENGTH,
  resolveIssueClarity,
} from "../utils/issueClarity";

describe("issueClarity deterministic analyzer", () => {
  it("handles empty, whitespace-only, null, and undefined bodies safely", () => {
    for (const emptyBody of [undefined, null, "", "   \n\t  "]) {
      const result = evaluateIssueClarity(emptyBody);
      expect(result.label).toBe("Vague");
      expect(result.score).toBe(0);
      expect(result.signals).toEqual([]);
      expect(result.ranking_bonus).toBe(0);
      expect(formatClarityTooltip(result)).toContain("No signals found");
    }
  });

  it("classifies a brief one-liner as Vague", () => {
    const result = evaluateIssueClarity("Please fix the typo on homepage");
    expect(result.label).toBe("Vague");
    expect(result.ranking_bonus).toBe(0);
  });

  it("classifies a moderately structured issue (2-3 signals) as OK", () => {
    const body =
      "When filtering results in frontend/components/IssueCard.tsx, the list jumps unexpectedly. " +
      "Expected behaviour: preserve scroll position when toggling filters.";
    expect(body.length).toBeGreaterThanOrEqual(MIN_CLARITY_BODY_LENGTH);

    const result = evaluateIssueClarity(body);
    expect(result.label).toBe("OK");
    expect(result.signals).toEqual(
      expect.arrayContaining([
        "Expected behaviour",
        "File paths or code blocks",
        "Minimum body length",
      ])
    );
    expect(result.ranking_bonus).toBe(2);
    expect(result.ranking_bonus).toBeLessThanOrEqual(MAX_CLARITY_BONUS);
  });

  it("classifies a detailed issue as Clear, detects all 6 signals, and formats tooltip", () => {
    const body = [
      "### Steps to reproduce",
      "1. Edit `backend/app/services/matching_service.py`.",
      "2. Run the unit suite with empty input.",
      "",
      "### Expected behaviour",
      "Empty descriptions stay safe per [Contributing docs](https://example.org/docs/guide).",
      "",
      "### Checklist",
      "- [ ] Add deterministic clarity badge",
      "- [x] Document ranking weight",
    ].join("\n");

    const result = evaluateIssueClarity(body);
    expect(result.label).toBe("Clear");
    expect(result.score).toBe(6);
    expect(result.signals).toEqual([
      "Checklists",
      "Steps to reproduce",
      "Expected behaviour",
      "File paths or code blocks",
      "Links to relevant docs",
      "Minimum body length",
    ]);
    expect(result.ranking_bonus).toBe(MAX_CLARITY_BONUS);

    const tooltip = formatClarityTooltip(result);
    expect(tooltip).toContain("Clarity: Clear (6/6)");
    expect(tooltip).toContain("Checklists");
    expect(tooltip).toContain("Steps to reproduce");
    expect(tooltip).toContain("Expected behaviour");
    expect(tooltip).toContain("File paths or code blocks");
    expect(tooltip).toContain("Links to relevant docs");
    expect(tooltip).toContain("Minimum body length");
  });

  it("prefers pre-computed backend clarity metadata in resolveIssueClarity when available", () => {
    const precomputed: IssueRecommendation = {
      id: 99,
      title: "Sample",
      repository: "acme/repo",
      url: "https://github.com/acme/repo/issues/99",
      state: "open",
      labels: ["good first issue"],
      comments: 0,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
      body: "short",
      clarity: {
        label: "Clear",
        score: 4,
        max_score: 6,
        signals: ["Checklists", "Expected behaviour", "File paths or code blocks", "Minimum body length"],
        ranking_bonus: 4,
        summary: "Clear (4/6)",
      },
    };

    const resolved = resolveIssueClarity(precomputed);
    expect(resolved.label).toBe("Clear");
    expect(resolved.signals).toHaveLength(4);
  });
});
