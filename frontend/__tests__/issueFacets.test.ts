import type { IssueRecommendation } from "../types/api";
import {
  computeIssueFacets,
  extractAvailableCustomLabels,
  extractAvailableLanguages,
} from "../utils/issueFacets";

const SAMPLE_ISSUES: IssueRecommendation[] = [
  {
    id: 1,
    title: "Fix TypeScript parser edge case",
    repository: "org/ts-lib",
    url: "https://github.com/org/ts-lib/issues/1",
    state: "open",
    labels: ["good first issue", "bug"],
    comments: 2,
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-04T10:00:00Z",
    language: "TypeScript",
    match_score: 92,
    difficulty: "beginner",
  },
  {
    id: 2,
    title: "Add async Python endpoint test",
    repository: "org/py-api",
    url: "https://github.com/org/py-api/issues/2",
    state: "open",
    labels: ["help wanted", "testing"],
    comments: 1,
    created_at: "2026-11-28T10:00:00Z",
    updated_at: "2026-12-03T10:00:00Z",
    language: "Python",
    match_score: 84,
    difficulty: "intermediate",
  },
  {
    id: 3,
    title: "Improve Python docs examples",
    repository: "org/py-docs",
    url: "https://github.com/org/py-docs/issues/3",
    state: "open",
    labels: ["good first issue", "documentation"],
    comments: 0,
    created_at: "2026-10-15T10:00:00Z",
    updated_at: "2026-10-20T10:00:00Z",
    language: "Python",
    match_score: 75,
    difficulty: "beginner",
  },
  {
    id: 4,
    title: "Optimize Rust CLI flag handling",
    repository: "org/rust-cli",
    url: "https://github.com/org/rust-cli/issues/4",
    state: "open",
    labels: ["bug", "performance"],
    comments: 4,
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-10T10:00:00Z",
    language: "Rust",
    match_score: 65,
    difficulty: "advanced",
  },
];

describe("issueFacets helper", () => {
  it("extracts sorted unique languages and non-builtin custom labels", () => {
    expect(extractAvailableLanguages(SAMPLE_ISSUES)).toEqual(["Python", "Rust", "TypeScript"]);
    expect(extractAvailableCustomLabels(SAMPLE_ISSUES)).toEqual([
      "bug",
      "documentation",
      "performance",
      "testing",
    ]);
  });

  it("computes counts per language and per issue type with no active filters", () => {
    const facets = computeIssueFacets(SAMPLE_ISSUES);

    expect(facets.languageAllCount).toBe(4);
    expect(facets.languageCountByValue).toEqual({
      Python: 2,
      Rust: 1,
      TypeScript: 1,
    });
    expect(facets.languageOptions.every((opt) => !opt.disabled)).toBe(true);

    expect(facets.labelAllCount).toBe(4);
    expect(facets.labelCountByValue).toEqual({
      "good-first-issue": 2,
      "help-wanted": 1,
      bug: 2,
      documentation: 1,
      performance: 1,
      testing: 1,
    });
    expect(facets.announcement).toContain("Showing 4 matching issues");
  });

  it("updates label counts and disables zero-result labels when language filter changes", () => {
    const facets = computeIssueFacets(SAMPLE_ISSUES, {
      languageFilter: "Rust",
    });

    // Disjunctive language counts allow switching back cleanly
    expect(facets.languageAllCount).toBe(4);
    expect(facets.languageCountByValue).toEqual({
      Python: 2,
      Rust: 1,
      TypeScript: 1,
    });

    // Label counts narrow strictly to Rust issues
    expect(facets.labelAllCount).toBe(1);
    expect(facets.labelCountByValue["good-first-issue"]).toBe(0);
    expect(facets.labelCountByValue["help-wanted"]).toBe(0);
    expect(facets.labelCountByValue.bug).toBe(1);
    expect(facets.labelCountByValue.performance).toBe(1);
    expect(facets.labelCountByValue.testing).toBe(0);

    const gfiOpt = facets.labelOptions.find((o) => o.value === "good-first-issue");
    const bugOpt = facets.labelOptions.find((o) => o.value === "bug");
    expect(gfiOpt?.disabled).toBe(true);
    expect(bugOpt?.disabled).toBe(false);
    expect(facets.announcement).toContain("Showing 1 matching issue");
    expect(facets.announcement).toContain("disabled");
  });

  it("updates language counts and disables zero-result languages when label or search changes", () => {
    const facetsByLabel = computeIssueFacets(SAMPLE_ISSUES, {
      labelFilter: "good-first-issue",
    });

    expect(facetsByLabel.languageAllCount).toBe(2);
    expect(facetsByLabel.languageCountByValue).toEqual({
      Python: 1,
      Rust: 0,
      TypeScript: 1,
    });
    expect(facetsByLabel.languageOptions.find((o) => o.value === "Rust")?.disabled).toBe(true);
    expect(facetsByLabel.languageOptions.find((o) => o.value === "Python")?.disabled).toBe(false);

    const facetsBySearch = computeIssueFacets(SAMPLE_ISSUES, {
      searchQuery: "async Python",
    });
    expect(facetsBySearch.languageAllCount).toBe(1);
    expect(facetsBySearch.languageCountByValue).toEqual({
      Python: 1,
      Rust: 0,
      TypeScript: 0,
    });
    expect(facetsBySearch.labelAllCount).toBe(1);
    expect(facetsBySearch.labelCountByValue["help-wanted"]).toBe(1);
    expect(facetsBySearch.labelCountByValue["good-first-issue"]).toBe(0);
  });

  it("updates counts when minScoreFilter, difficultyFilter, or hiddenIds change", () => {
    const facets = computeIssueFacets(SAMPLE_ISSUES, {
      minScoreFilter: 80,
      hiddenIds: ["issue-1"],
      getIssueId: (issue) => `issue-${issue.id}`,
    });

    expect(facets.languageAllCount).toBe(1);
    expect(facets.languageCountByValue).toEqual({
      Python: 1,
      Rust: 0,
      TypeScript: 0,
    });

    const beginnerFacets = computeIssueFacets(SAMPLE_ISSUES, {
      difficultyFilter: "beginner",
    });
    expect(beginnerFacets.languageCountByValue).toEqual({
      Python: 1,
      Rust: 0,
      TypeScript: 1,
    });
  });

  it("handles an empty issue list without errors", () => {
    const facets = computeIssueFacets([]);
    expect(facets.languageAllCount).toBe(0);
    expect(facets.languageOptions).toEqual([]);
    expect(facets.labelAllCount).toBe(0);
    expect(facets.labelOptions.every((o) => o.count === 0 && o.disabled)).toBe(true);
    expect(facets.announcement).toBe("No issue filters available.");
  });
});
