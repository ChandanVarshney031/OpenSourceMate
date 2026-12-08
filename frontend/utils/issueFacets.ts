import type { IssueRecommendation } from "../types/api";
import { inferIssueDifficulty, type IssueDifficulty } from "../data/mockIssues";
import { issueMatchesProgram } from "./programs";

export interface FacetOption {
  value: string;
  label: string;
  count: number;
  disabled: boolean;
}

export interface IssueFacetFilterState {
  languageFilter?: string;
  labelFilter?: string;
  starRangeFilter?: string;
  activityFilter?: string;
  difficultyFilter?: string;
  programFilter?: string;
  minScoreFilter?: number;
  searchQuery?: string;
  showHidden?: boolean;
  hiddenIds?: string[];
  getIssueId?: (issue: IssueRecommendation) => string;
}

export interface ComputeIssueFacetsOptions {
  languages?: string[];
  customLabels?: string[];
  now?: number;
}

export interface IssueFacetsResult {
  languageAllCount: number;
  languageOptions: FacetOption[];
  languageCountByValue: Record<string, number>;
  labelAllCount: number;
  labelOptions: FacetOption[];
  labelCountByValue: Record<string, number>;
  announcement: string;
}

type IssueWithOptionalStars = IssueRecommendation & {
  stars?: number;
  repository_stars?: number;
};

/**
 * Returns the repository star count from an issue recommendation record.
 */
export function getIssueStars(issue: IssueRecommendation): number {
  const withStars = issue as IssueWithOptionalStars;
  return withStars.stars ?? withStars.repository_stars ?? 0;
}

/**
 * Checks whether an issue matches the selected repository star range bucket.
 */
export function matchesStarRange(issue: IssueRecommendation, range: string): boolean {
  if (!range || range === "all") return true;
  const stars = getIssueStars(issue);
  switch (range) {
    case "under-1k":
      return stars < 1000;
    case "1k-10k":
      return stars >= 1000 && stars <= 10000;
    case "10k-50k":
      return stars > 10000 && stars <= 50000;
    case "50k-plus":
      return stars > 50000;
    default:
      return true;
  }
}

/**
 * Checks whether an issue matches the selected last-activity time window.
 */
export function matchesActivity(
  issue: IssueRecommendation,
  range: string,
  now: number = Date.now()
): boolean {
  if (!range || range === "all") return true;
  const dateStr = issue.updated_at || issue.created_at;
  if (!dateStr) return true;
  const issueDate = new Date(dateStr).getTime();
  if (isNaN(issueDate)) return true;
  const diffDays = (now - issueDate) / (1000 * 60 * 60 * 24);
  switch (range) {
    case "7d":
      return diffDays <= 7;
    case "30d":
      return diffDays <= 30;
    case "90d":
      return diffDays <= 90;
    default:
      return true;
  }
}

export function hasGoodFirstIssueLabel(issue: IssueRecommendation): boolean {
  return Boolean(
    issue.labels?.some((label) => {
      const lower = label.toLowerCase();
      return lower.includes("good first") || lower.includes("good-first-issue");
    })
  );
}

export function hasHelpWantedLabel(issue: IssueRecommendation): boolean {
  return Boolean(
    issue.labels?.some((label) => {
      const lower = label.toLowerCase();
      return lower.includes("help wanted") || lower.includes("help-wanted");
    })
  );
}

export function matchesLanguageFilter(
  issue: IssueRecommendation,
  languageFilter?: string
): boolean {
  if (!languageFilter || languageFilter === "all") return true;
  return issue.language?.toLowerCase() === languageFilter.toLowerCase();
}

export function matchesLabelFilter(issue: IssueRecommendation, labelFilter?: string): boolean {
  if (!labelFilter || labelFilter === "all") return true;
  if (labelFilter === "good-first-issue") {
    return hasGoodFirstIssueLabel(issue);
  }
  if (labelFilter === "help-wanted") {
    return hasHelpWantedLabel(issue);
  }
  return Boolean(issue.labels?.some((l) => l.toLowerCase() === labelFilter.toLowerCase()));
}

export function matchesDifficultyFilter(
  issue: IssueRecommendation,
  difficultyFilter?: string
): boolean {
  if (!difficultyFilter || difficultyFilter === "all") return true;
  const diff: IssueDifficulty = (issue.difficulty ||
    inferIssueDifficulty(issue.labels)) as IssueDifficulty;
  return diff.toLowerCase() === difficultyFilter.toLowerCase();
}

export function matchesSearchQuery(issue: IssueRecommendation, searchQuery?: string): boolean {
  const trimmed = searchQuery?.trim();
  if (!trimmed) return true;
  const q = trimmed.toLowerCase();
  const matchesTitle = issue.title?.toLowerCase().includes(q);
  const matchesRepo = issue.repository?.toLowerCase().includes(q);
  const matchesLabel = issue.labels?.some((l) => l.toLowerCase().includes(q));
  return Boolean(matchesTitle || matchesRepo || matchesLabel);
}

/**
 * Extracts unique non-empty languages sorted alphabetically from loaded issues.
 */
export function extractAvailableLanguages(issues: IssueRecommendation[]): string[] {
  const seen = new Map<string, string>();
  for (const issue of issues) {
    if (!issue.language) continue;
    const trimmed = issue.language.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return Array.from(seen.values()).sort();
}

/**
 * Extracts unique non-built-in custom labels sorted alphabetically from loaded issues.
 */
export function extractAvailableCustomLabels(issues: IssueRecommendation[]): string[] {
  const seen = new Map<string, string>();
  for (const issue of issues) {
    for (const label of issue.labels ?? []) {
      const trimmed = label.trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (
        lower.includes("good first") ||
        lower.includes("good-first-issue") ||
        lower.includes("help wanted") ||
        lower.includes("help-wanted")
      ) {
        continue;
      }
      if (!seen.has(lower)) {
        seen.set(lower, trimmed);
      }
    }
  }
  return Array.from(seen.values()).sort();
}

function matchesFiltersExcept(
  issue: IssueRecommendation,
  filters: IssueFacetFilterState,
  excludedFacet: "language" | "label" | "none",
  hiddenSet: Set<string>,
  now: number
): boolean {
  if (!filters.showHidden && filters.getIssueId && hiddenSet.has(filters.getIssueId(issue))) {
    return false;
  }
  if (excludedFacet !== "language" && !matchesLanguageFilter(issue, filters.languageFilter)) {
    return false;
  }
  if (excludedFacet !== "label" && !matchesLabelFilter(issue, filters.labelFilter)) {
    return false;
  }
  if (filters.starRangeFilter && !matchesStarRange(issue, filters.starRangeFilter)) {
    return false;
  }
  if (filters.activityFilter && !matchesActivity(issue, filters.activityFilter, now)) {
    return false;
  }
  if (!matchesDifficultyFilter(issue, filters.difficultyFilter)) {
    return false;
  }
  if (filters.programFilter && !issueMatchesProgram(issue, filters.programFilter)) {
    return false;
  }
  if (filters.minScoreFilter && filters.minScoreFilter > 0) {
    const score = Math.round(issue.match_score ?? issue.score ?? 0);
    if (score < filters.minScoreFilter) {
      return false;
    }
  }
  if (!matchesSearchQuery(issue, filters.searchQuery)) {
    return false;
  }
  return true;
}

/**
 * Computes disjunctive facet counts for language and issue-type/label filters
 * purely on the client from already loaded issues.
 */
export function computeIssueFacets(
  issues: IssueRecommendation[],
  filters: IssueFacetFilterState = {},
  options: ComputeIssueFacetsOptions = {}
): IssueFacetsResult {
  const now = options.now ?? Date.now();
  const hiddenSet = new Set<string>(filters.hiddenIds ?? []);

  const allLanguages =
    options.languages && options.languages.length > 0
      ? options.languages
      : extractAvailableLanguages(issues);
  const customLabels =
    options.customLabels !== undefined
      ? options.customLabels
      : extractAvailableCustomLabels(issues);

  const languageCandidates = issues.filter((issue) =>
    matchesFiltersExcept(issue, filters, "language", hiddenSet, now)
  );
  const labelCandidates = issues.filter((issue) =>
    matchesFiltersExcept(issue, filters, "label", hiddenSet, now)
  );
  const visibleCandidates = issues.filter((issue) =>
    matchesFiltersExcept(issue, filters, "none", hiddenSet, now)
  );

  const languageCountByValue: Record<string, number> = {};
  for (const lang of allLanguages) {
    const count = languageCandidates.filter((issue) => matchesLanguageFilter(issue, lang)).length;
    languageCountByValue[lang] = count;
  }

  const languageOptions: FacetOption[] = allLanguages.map((lang) => {
    const count = languageCountByValue[lang] ?? 0;
    return {
      value: lang,
      label: lang,
      count,
      disabled: count === 0,
    };
  });

  const labelDefs: Array<{ value: string; label: string }> = [
    { value: "good-first-issue", label: "Good First Issue" },
    { value: "help-wanted", label: "Help Wanted" },
    ...customLabels.map((lbl) => ({ value: lbl, label: lbl })),
  ];

  const labelCountByValue: Record<string, number> = {};
  for (const def of labelDefs) {
    const count = labelCandidates.filter((issue) => matchesLabelFilter(issue, def.value)).length;
    labelCountByValue[def.value] = count;
  }

  const labelOptions: FacetOption[] = labelDefs.map((def) => {
    const count = labelCountByValue[def.value] ?? 0;
    return {
      value: def.value,
      label: def.label,
      count,
      disabled: count === 0,
    };
  });

  const enabledLanguages = languageOptions.filter((opt) => !opt.disabled).length;
  const zeroLanguages = languageOptions.length - enabledLanguages;
  const enabledLabels = labelOptions.filter((opt) => !opt.disabled).length;
  const zeroLabels = labelOptions.length - enabledLabels;

  const announcement =
    issues.length === 0
      ? "No issue filters available."
      : `Showing ${visibleCandidates.length} matching ${visibleCandidates.length === 1 ? "issue" : "issues"}. ${enabledLanguages} of ${languageOptions.length} language options available${zeroLanguages > 0 ? ` (${zeroLanguages} disabled)` : ""}; ${enabledLabels} of ${labelOptions.length} label options available${zeroLabels > 0 ? ` (${zeroLabels} disabled)` : ""}.`;

  return {
    languageAllCount: languageCandidates.length,
    languageOptions,
    languageCountByValue,
    labelAllCount: labelCandidates.length,
    labelOptions,
    labelCountByValue,
    announcement,
  };
}
