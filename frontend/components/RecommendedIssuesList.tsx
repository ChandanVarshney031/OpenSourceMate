"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { IssueRecommendation } from "../types/api";
import IssueCard from "./IssueCard";
import IssueDetailDrawer from "./IssueDetailDrawer";
import RepositoryDetailsDrawer from "./RepositoryDetailsDrawer";
import { hiddenIssueId, useHiddenIssues } from "../hooks/useHiddenIssues";
import {
  rankIssuesForLearningMode,
  filterAndRankByLearningGoal,
  COMMON_TARGET_SKILLS,
} from "../utils/learningMode";
import { issueMatchesProgram } from "../utils/programs";
import {
  computeIssueFacets,
  extractAvailableCustomLabels,
  extractAvailableLanguages,
  getIssueStars,
  matchesActivity,
  matchesDifficultyFilter,
  matchesLabelFilter,
  matchesLanguageFilter,
  matchesSearchQuery,
  matchesStarRange,
} from "../utils/issueFacets";
import ProgramSelector from "./ProgramSelector";
import {
  applyRepoDiversityCap,
  DEFAULT_REPO_CAP,
  normalizeRepoName,
} from "../utils/repoDiversity";
import { useIssueKeyboardNavigation } from "../hooks/useIssueKeyboardNavigation";
import KeyboardShortcutsDialog from "./KeyboardShortcutsDialog";
import ExportMenu from "./ExportMenu";
import PrintReportButton from "./PrintReportButton";
import {
  exportRecommendationsData,
  type ExportFormat as RecExportFormat,
  type ActiveFilters,
} from "../utils/exportRecommendations";

export interface RecommendedIssuesListProps {
  issues: IssueRecommendation[];
  theme?: "dark" | "light";
  isMock?: boolean;
  username?: string;
  initialLearningMode?: boolean;
  initialTargetSkills?: string[];
  initialLearningGoal?: string;
  onLearningGoalChange?: (goal: string) => void;
  selectedProgram?: string;
  onProgramChange?: (programId: string) => void;
  initialRepoCap?: number;
}

export { getIssueStars, matchesStarRange, matchesActivity };

export default function RecommendedIssuesList({
  issues,
  theme = "dark",
  isMock = false,
  username = "",
  initialLearningMode = false,
  initialTargetSkills = [],
  initialLearningGoal = "",
  onLearningGoalChange,
  selectedProgram,
  onProgramChange,
  initialRepoCap,
}: RecommendedIssuesListProps) {
  const isDark = theme === "dark";

  // Learning goal states (Issue #418)
  const [learningGoal, setLearningGoal] = useState<string>(initialLearningGoal);

  // Learning mode states
  const [isLearningMode, setIsLearningMode] = useState<boolean>(initialLearningMode);
  const [targetSkills, setTargetSkills] = useState<string[]>(initialTargetSkills);

  // Selected issue for detail drawer (Issue #340)
  const [selectedIssue, setSelectedIssue] = useState<IssueRecommendation | null>(null);

  // Repository details drawer state (Issue #444)
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [drawerTrigger, setDrawerTrigger] = useState<HTMLElement | null>(null);

  // Filter states (restore keyword search from URL ?q= on mount)
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("q") || "";
  });

  // Debounced URL query string sync (?q=...) without triggering network requests
  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      const trimmed = searchQuery.trim();
      if (trimmed) {
        url.searchParams.set("q", trimmed);
      } else {
        url.searchParams.delete("q");
      }
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(null, "", nextUrl);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const [languageFilter, setLanguageFilter] = useState("all");
  const [labelFilter, setLabelFilter] = useState("all");
  const [starRangeFilter, setStarRangeFilter] = useState("all");
  const [activityFilter, setActivityFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"match_score" | "newest" | "recently_updated">(
    "match_score"
  );
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const [minScoreFilter, setMinScoreFilter] = useState(0);
  const [showHidden, setShowHidden] = useState(false);
  const [repoCap, setRepoCap] = useState<number>(
    initialRepoCap !== undefined ? initialRepoCap : DEFAULT_REPO_CAP
  );
  const [expandedRepos, setExpandedRepos] = useState<Set<string>>(new Set());

  const toggleRepoExpand = (repo: string) => {
    const normalized = normalizeRepoName(repo);
    setExpandedRepos((prev) => {
      const next = new Set(prev);
      if (next.has(normalized)) {
        next.delete(normalized);
      } else {
        next.add(normalized);
      }
      return next;
    });
  };

  const [internalProgram, setInternalProgram] = useState<string>(selectedProgram || "");
  const activeProgram = selectedProgram !== undefined ? selectedProgram : internalProgram;

  const handleProgramSelect = (prog: string) => {
    setInternalProgram(prog);
    onProgramChange?.(prog);
  };
  const { hiddenIds, isHidden, hideIssue, restoreIssue, clearAll } = useHiddenIssues();
  const hiddenCount = issues.filter((issue) => hiddenIds.includes(hiddenIssueId(issue))).length;

  // Extract available languages dynamically
  const availableLanguages = useMemo(() => extractAvailableLanguages(issues), [issues]);

  // Extract available custom labels dynamically
  const availableLabels = useMemo(() => extractAvailableCustomLabels(issues), [issues]);

  // Dynamic set of selectable target skills for learning mode
  const selectableSkills = useMemo(() => {
    const set = new Set<string>(COMMON_TARGET_SKILLS);
    issues.forEach((i) => {
      if (i.language) set.add(i.language);
    });
    return Array.from(set).sort();
  }, [issues]);

  // Re-rank issues when Learning Goal or Learning Mode is active
  const rankedIssues = useMemo(() => {
    if (learningGoal && learningGoal.trim()) {
      return filterAndRankByLearningGoal(issues, learningGoal);
    }
    return rankIssuesForLearningMode(issues, targetSkills, isLearningMode);
  }, [issues, targetSkills, isLearningMode, learningGoal]);

  // Filtering and sorting logic
  const filteredIssues = useMemo(() => {
    const filtered = rankedIssues.filter((issue) => {
      if (!showHidden && hiddenIds.includes(hiddenIssueId(issue))) return false;
      if (!matchesLanguageFilter(issue, languageFilter)) return false;
      if (!matchesLabelFilter(issue, labelFilter)) return false;
      if (!matchesStarRange(issue, starRangeFilter)) return false;
      if (!matchesActivity(issue, activityFilter)) return false;
      if (!matchesDifficultyFilter(issue, difficultyFilter)) return false;
      if (activeProgram && !issueMatchesProgram(issue, activeProgram)) return false;

      // Score filter
      const score = Math.round(issue.match_score ?? issue.score ?? 0);
      if (score < minScoreFilter) {
        return false;
      }

      if (!matchesSearchQuery(issue, searchQuery)) return false;

      return true;
    });

    // Sorting
    return [...filtered].sort((a, b) => {
      if (sortBy === "newest") {
        const dateA = new Date(a.created_at || 0).getTime();
        const dateB = new Date(b.created_at || 0).getTime();
        return dateB - dateA;
      }
      if (sortBy === "recently_updated") {
        const dateA = new Date(a.updated_at || a.created_at || 0).getTime();
        const dateB = new Date(b.updated_at || b.created_at || 0).getTime();
        return dateB - dateA;
      }
      // Default: match_score
      const scoreA = a.match_score ?? a.score ?? 0;
      const scoreB = b.match_score ?? b.score ?? 0;
      return scoreB - scoreA;
    });
  }, [
    rankedIssues,
    hiddenIds,
    showHidden,
    languageFilter,
    labelFilter,
    starRangeFilter,
    activityFilter,
    difficultyFilter,
    activeProgram,
    minScoreFilter,
    searchQuery,
    sortBy,
  ]);

  // Keyboard navigation for results list (j/k to move, o/Enter to open, ? for help) (Issue #449)
  const { focusedIndex, isHelpOpen, setIsHelpOpen } = useIssueKeyboardNavigation({
    issues: filteredIssues,
    enabled: filteredIssues.length > 0,
  });

  const filterFacets = useMemo(
    () =>
      computeIssueFacets(
        rankedIssues,
        {
          languageFilter,
          labelFilter,
          starRangeFilter,
          activityFilter,
          difficultyFilter,
          programFilter: activeProgram,
          minScoreFilter,
          searchQuery,
          showHidden,
          hiddenIds,
          getIssueId: hiddenIssueId,
        },
        {
          languages: availableLanguages,
          customLabels: availableLabels,
        }
      ),
    [
      rankedIssues,
      languageFilter,
      labelFilter,
      starRangeFilter,
      activityFilter,
      difficultyFilter,
      activeProgram,
      minScoreFilter,
      searchQuery,
      showHidden,
      hiddenIds,
      availableLanguages,
      availableLabels,
    ]
  );

  const hasActiveFilters =
    activeProgram !== "" ||
    languageFilter !== "all" ||
    labelFilter !== "all" ||
    starRangeFilter !== "all" ||
    activityFilter !== "all" ||
    difficultyFilter !== "all" ||
    minScoreFilter > 0 ||
    sortBy !== "match_score" ||
    searchQuery.trim().length > 0 ||
    repoCap !== DEFAULT_REPO_CAP ||
    expandedRepos.size > 0;

  const resetFilters = () => {
    handleProgramSelect("");
    setLanguageFilter("all");
    setLabelFilter("all");
    setStarRangeFilter("all");
    setActivityFilter("all");
    setDifficultyFilter("all");
    setMinScoreFilter(0);
    setSortBy("match_score");
    setSearchQuery("");
    setRepoCap(DEFAULT_REPO_CAP);
    setExpandedRepos(new Set());
  };

  // Apply diversity cap per repository
  const { visibleIssues } = useMemo(() => {
    return applyRepoDiversityCap(filteredIssues, repoCap, expandedRepos);
  }, [filteredIssues, repoCap, expandedRepos]);

  // Total issues count per repository before cap
  const repoTotalCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredIssues.forEach((issue) => {
      const r = normalizeRepoName(issue.repository);
      counts[r] = (counts[r] || 0) + 1;
    });
    return counts;
  }, [filteredIssues]);

  // Find the index of the last rendered issue for each repository in visibleIssues
  const lastRepoIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    visibleIssues.forEach((issue, index) => {
      map.set(normalizeRepoName(issue.repository), index);
    });
    return map;
  }, [visibleIssues]);

  const handleExport = (format: IssueExportFormat) => {
    if (onExport) {
      onExport(format, filteredIssues);
    } else {
      exportRecommendedIssues(filteredIssues, format, { username });
    }
  };

  const hasIssues = issues.length > 0;
  const isDemo = isMock || issues.some((i) => i.is_mock);

  return (
    <section
      id="recommendations"
      aria-label="Recommended open-source issues"
      className={`mt-6 rounded-3xl border p-5 sm:p-8 transition-all duration-300 ${
        isDark ? "border-white/10 bg-white/[0.035]" : "border-gray-200 bg-white shadow-sm"
      }`}
    >
      {/* Header section */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-purple-400 sm:text-sm">
              OPPORTUNITIES
            </p>
            {isDemo && (
              <span
                data-testid="coming-soon-banner-badge"
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  isDark
                    ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-300"
                    : "border-cyan-300 bg-cyan-50 text-cyan-800"
                }`}
              >
                Demo Data • Coming Soon
              </span>
            )}
          </div>

          <h3 className="mt-2 text-2xl font-bold">Recommended open-source issues</h3>

          <p className={`mt-2 text-sm ${isDark ? "text-gray-300" : "text-gray-600"}`}>
            Hand-picked issues ranked by relevance to your technical skills.
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu
              onExport={(fmt) => {
                const activeFilters: ActiveFilters = {
                  language: languageFilter,
                  label: labelFilter,
                  difficulty: difficultyFilter,
                  minScore: minScoreFilter,
                  program: activeProgram,
                  searchQuery: searchQuery,
                  learningMode: isLearningMode,
                  targetSkills: targetSkills,
                };
                exportRecommendationsData(
                  {
                    username,
                    filters: activeFilters,
                    issues: filteredIssues,
                  },
                  fmt as RecExportFormat
                );
              }}
              disabled={filteredIssues.length === 0}
              label="Export Issues"
              ariaLabel="Export recommendations as CSV, Markdown or JSON"
            />
            <PrintReportButton
              theme={theme}
              reportTitle={`OpenSourceMate Recommendations - @${username || "user"}`}
            />
          </div>
          {hasIssues && (
            <div className={`text-xs sm:text-sm ${isDark ? "text-gray-400" : "text-gray-500"}`}>
              Showing {visibleIssues.length} of {issues.length} issues
            </div>
          )}
        </div>
      </div>

      {hiddenCount > 0 && (
        <div
          data-testid="hidden-issues-control-bar"
          className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs transition-colors ${
            isDark
              ? "border-purple-500/20 bg-purple-500/5 text-purple-200"
              : "border-purple-200 bg-purple-50/70 text-purple-900"
          }`}
        >
          <button
            type="button"
            onClick={() => setShowHidden((value) => !value)}
            aria-expanded={showHidden}
            className="inline-flex items-center gap-1.5 font-semibold text-purple-400 hover:text-purple-300 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            {showHidden ? "Hide hidden" : `Hidden (${hiddenCount})`}
          </button>

          <button
            type="button"
            onClick={clearAll}
            className={`font-semibold transition-colors hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${
              isDark ? "text-gray-400" : "text-gray-600"
            }`}
          >
            Clear all
          </button>
        </div>
      )}

      {/* Subtle Demo data indicator banner */}
      {isDemo && (
        <div
          role="note"
          className={`mt-4 flex items-start gap-3 rounded-2xl border p-4 text-xs ${
            isDark
              ? "border-cyan-500/20 bg-cyan-500/5 text-cyan-200"
              : "border-cyan-200 bg-cyan-50 text-cyan-900"
          }`}
        >
          <span className="text-base leading-none" aria-hidden="true">
            ℹ️
          </span>
          <div>
            <p className="font-semibold">Live matching service is currently in preview</p>
            <p className="mt-0.5 text-[11px] opacity-85">
              Displaying realistic open-source issues matched to{" "}
              {username ? `@${username}'s` : "your"} technical skill set. You can filter by
              difficulty, language, and keywords below.
            </p>
          </div>
        </div>
      )}

      {/* "I want to learn" Selector (Issue #418) */}
      {hasIssues && (
        <div
          data-testid="learning-goal-section"
          className={`mt-4 rounded-2xl border p-4 transition-all duration-200 ${
            learningGoal
              ? isDark
                ? "border-amber-500/30 bg-amber-500/5 shadow-sm"
                : "border-amber-200 bg-amber-50/70 shadow-sm"
              : isDark
                ? "border-white/5 bg-white/[0.02]"
                : "border-gray-200 bg-gray-50/50"
          }`}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  🌱 I want to learn
                </span>
                {learningGoal && (
                  <span
                    data-testid="learning-goal-active-badge"
                    className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300"
                  >
                    Stretch: {learningGoal}
                  </span>
                )}
              </div>
              <p className={`text-xs ${isDark ? "text-gray-300" : "text-gray-600"}`}>
                Return beginner issues in a new language or framework, ranked by approachability instead of skill overlap.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="results-learning-goal-select" className="sr-only">
                I want to learn (language or framework)
              </label>
              <select
                id="results-learning-goal-select"
                data-testid="results-learning-goal-selector"
                value={learningGoal}
                onChange={(e) => {
                  const nextGoal = e.target.value;
                  setLearningGoal(nextGoal);
                  onLearningGoalChange?.(nextGoal);
                }}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium outline-none transition ${
                  isDark
                    ? "border-white/10 bg-[#0c101d] text-white focus:border-amber-400"
                    : "border-gray-300 bg-white text-gray-900 focus:border-amber-500"
                }`}
              >
                <option value="">None (Skill matching only)</option>
                {selectableSkills.map((tech) => (
                  <option key={tech} value={tech}>
                    {tech}
                  </option>
                ))}
              </select>

              {learningGoal && (
                <button
                  type="button"
                  data-testid="clear-learning-goal-button"
                  onClick={() => {
                    setLearningGoal("");
                    onLearningGoalChange?.("");
                  }}
                  className="text-xs text-gray-400 hover:text-white underline"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Learning Mode Toggle & Target Skills Picker */}
      {hasIssues && (
        <div
          data-testid="learning-mode-container"
          className={`mt-4 rounded-2xl border p-4 transition-all duration-200 ${
            isLearningMode
              ? isDark
                ? "border-emerald-500/30 bg-emerald-500/5 shadow-sm"
                : "border-emerald-200 bg-emerald-50/70 shadow-sm"
              : isDark
                ? "border-white/5 bg-white/[0.02]"
                : "border-gray-200 bg-gray-50/50"
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <label
                htmlFor="learning-mode-toggle"
                className="relative inline-flex cursor-pointer items-center"
              >
                <input
                  id="learning-mode-toggle"
                  type="checkbox"
                  data-testid="learning-mode-toggle"
                  checked={isLearningMode}
                  onChange={(e) => setIsLearningMode(e.target.checked)}
                  className="peer sr-only"
                  aria-label="Toggle learning mode"
                />
                <div className="peer h-6 w-11 rounded-full bg-gray-700 peer-checked:bg-emerald-500 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-emerald-400 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
              </label>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    🌱 Learning Mode
                  </span>
                  {isLearningMode && (
                    <span
                      data-testid="learning-mode-active-indicator"
                      className="rounded-full bg-emerald-500/20 px-2 py-0.2 text-[10px] font-semibold text-emerald-300"
                    >
                      Active
                    </span>
                  )}
                </div>
                <p className={`text-xs ${isDark ? "text-gray-300" : "text-gray-600"}`}>
                  Prioritize beginner-friendly issues in target skills you want to learn.
                </p>
              </div>
            </div>

            {isLearningMode && targetSkills.length > 0 && (
              <button
                type="button"
                onClick={() => setTargetSkills([])}
                className="self-start text-xs text-gray-400 hover:text-white underline sm:self-auto"
              >
                Clear target skills
              </button>
            )}
          </div>

          {/* Target Skills Picker */}
          {isLearningMode && (
            <div data-testid="target-skills-picker" className="mt-3.5 border-t border-white/5 pt-3">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs font-semibold text-gray-300">
                  Select target technologies to learn:
                </span>
                {targetSkills.length > 0 && (
                  <span className="text-xs font-medium text-emerald-400">
                    {targetSkills.length} selected: {targetSkills.join(", ")}
                  </span>
                )}
              </div>

              <div
                className="mt-2.5 flex flex-wrap gap-1.5"
                role="group"
                aria-label="Target skills picker"
              >
                {selectableSkills.map((skill) => {
                  const isSelected = targetSkills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      data-testid={`target-skill-chip-${skill}`}
                      aria-pressed={isSelected}
                      onClick={() => {
                        setTargetSkills((prev) =>
                          isSelected ? prev.filter((s) => s !== skill) : [...prev, skill]
                        );
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        isSelected
                          ? "border border-emerald-400 bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/50"
                          : isDark
                            ? "border border-white/10 bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white"
                            : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
                      }`}
                    >
                      {isSelected ? "✓ " : "+ "}
                      {skill}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filter Toolbar */}
      {hasIssues && (
        <div
          className={`mt-6 rounded-2xl border p-4 ${
            isDark ? "border-white/5 bg-white/[0.02]" : "border-gray-200 bg-gray-50/50"
          }`}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {/* Search filter */}
            <div>
              <label
                htmlFor="issue-search-filter"
                className="block text-xs font-semibold text-gray-400"
              >
                Search
              </label>
              <div className="relative mt-1.5">
                <input
                  id="issue-search-filter"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Title, repo, or label..."
                  aria-label="Filter issues by title, repository, or labels"
                  className={`w-full rounded-xl border px-3 py-2 pr-8 text-xs outline-none transition ${
                    isDark
                      ? "border-white/10 bg-white/5 text-white placeholder:text-gray-500 focus:border-purple-400"
                      : "border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:border-purple-600"
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    data-testid="clear-issue-search-button"
                    aria-label="Clear issue keyword search"
                    className={`absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-xs transition ${
                      isDark
                        ? "text-gray-400 hover:text-white"
                        : "text-gray-500 hover:text-gray-900"
                    }`}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Language filter */}
            <div>
              <label
                htmlFor="issue-lang-filter"
                className="block text-xs font-semibold text-gray-400"
              >
                Language
              </label>
              <select
                id="issue-lang-filter"
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value)}
                aria-label="Filter issues by programming language"
                className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                  isDark
                    ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                    : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                }`}
              >
                <option value="all">All Languages ({filterFacets.languageAllCount})</option>
                {filterFacets.languageOptions.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label} ({opt.count})
                  </option>
                ))}
              </select>
            </div>

            {/* Program selector */}
            <ProgramSelector
              value={activeProgram}
              onChange={handleProgramSelect}
              theme={theme}
              showBadge={false}
            />

            {/* Difficulty filter */}
            <div>
              <label
                htmlFor="issue-label-filter"
                className="block text-xs font-semibold text-gray-400"
              >
                Label Type
              </label>
              <select
                id="issue-label-filter"
                value={labelFilter}
                onChange={(e) => setLabelFilter(e.target.value)}
                aria-label="Filter issues by label type"
                className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                  isDark
                    ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                    : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                }`}
              >
                <option value="all">All Labels ({filterFacets.labelAllCount})</option>
                {filterFacets.labelOptions.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label} ({opt.count})
                  </option>
                ))}
              </select>
            </div>

            {/* Repository star range filter */}
            <div>
              <label
                htmlFor="issue-stars-filter"
                className="block text-xs font-semibold text-gray-400"
              >
                Stars
              </label>
              <select
                id="issue-stars-filter"
                value={starRangeFilter}
                onChange={(e) => setStarRangeFilter(e.target.value)}
                aria-label="Filter issues by repository star range"
                className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                  isDark
                    ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                    : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                }`}
              >
                <option value="all">All Star Counts</option>
                <option value="under-1k">&lt; 1,000 stars</option>
                <option value="1k-10k">1,000 - 10,000 stars</option>
                <option value="10k-50k">10,000 - 50,000 stars</option>
                <option value="50k-plus">50,000+ stars</option>
              </select>
            </div>

            {/* Last activity filter */}
            <div>
              <label
                htmlFor="issue-activity-filter"
                className="block text-xs font-semibold text-gray-400"
              >
                Last Activity
              </label>
              <select
                id="issue-activity-filter"
                value={activityFilter}
                onChange={(e) => setActivityFilter(e.target.value)}
                aria-label="Filter issues by last activity"
                className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                  isDark
                    ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                    : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                }`}
              >
                <option value="all">Any time</option>
                <option value="7d">Past 7 days</option>
                <option value="30d">Past 30 days</option>
                <option value="90d">Past 90 days</option>
              </select>
            </div>

            {/* Sort by filter */}
            <div>
              <label htmlFor="issue-sort-by" className="block text-xs font-semibold text-gray-400">
                Sort By
              </label>
              <select
                id="issue-sort-by"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "match_score" | "newest" | "recently_updated")
                }
                aria-label="Sort recommendations"
                className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                  isDark
                    ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                    : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                }`}
              >
                <option value="match_score">Match Score (Highest)</option>
                <option value="newest">Newest</option>
                <option value="recently_updated">Recently Updated</option>
              </select>
            </div>

            {/* Difficulty filter */}
            <div>
              <label
                htmlFor="issue-difficulty-filter"
                className="block text-xs font-semibold text-gray-400"
              >
                Difficulty
              </label>
              <select
                id="issue-difficulty-filter"
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                aria-label="Filter issues by difficulty"
                className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                  isDark
                    ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                    : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                }`}
              >
                <option value="all">All Levels</option>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            {/* Repo diversity cap filter */}
            <div>
              <label
                htmlFor="repo-diversity-cap-filter"
                className="block text-xs font-semibold text-gray-400"
              >
                Max Per Repo
              </label>
              <select
                id="repo-diversity-cap-filter"
                data-testid="repo-diversity-cap-filter"
                value={repoCap}
                onChange={(e) => setRepoCap(Number(e.target.value))}
                aria-label="Filter maximum issues per repository"
                className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                  isDark
                    ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                    : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                }`}
              >
                <option value={1}>1 issue</option>
                <option value={2}>2 issues</option>
                <option value={3}>3 issues (default)</option>
                <option value={5}>5 issues</option>
                <option value={10}>10 issues</option>
                <option value={0}>No limit</option>
              </select>
            </div>
            {/* Min match score slider */}
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="issue-score-filter"
                  className="block text-xs font-semibold text-gray-400"
                >
                  Min Match
                </label>
                <span className="text-xs font-bold text-purple-400">{minScoreFilter}%</span>
              </div>
              <input
                id="issue-score-filter"
                type="range"
                min="0"
                max="90"
                step="10"
                value={minScoreFilter}
                onChange={(e) => setMinScoreFilter(Number(e.target.value))}
                aria-label="Filter issues by minimum match score"
                className="mt-2.5 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-gray-700 accent-purple-500"
              />
            </div>
          </div>

          <p
            role="status"
            aria-live="polite"
            aria-atomic="true"
            data-testid="filter-facet-announcement"
            className="sr-only"
          >
            {filterFacets.announcement}
          </p>

          {hasActiveFilters && (
            <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-3 text-xs">
              <span className={isDark ? "text-gray-400" : "text-gray-500"}>
                Active filters applied
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="font-medium text-purple-400 hover:text-purple-300 hover:underline"
              >
                Reset all filters
              </button>
            </div>
          )}
        </div>
      )}

      {/* Learning Goal Empty State */}
      {learningGoal && filteredIssues.length === 0 && (
        <div
          data-testid="learning-goal-empty"
          className={`mt-8 rounded-2xl border border-dashed p-8 text-center ${
            isDark
              ? "border-amber-500/20 bg-amber-500/5 text-amber-200"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <div className="mx-auto mb-2 text-2xl" aria-hidden="true">
            🌱
          </div>
          <p className="text-sm font-semibold">
            No beginner issues found for &quot;{learningGoal}&quot;
          </p>
          <p className={`mt-1 text-xs ${isDark ? "text-amber-300/70" : "text-amber-800/80"}`}>
            Try selecting a different language or framework, or switch back to skill matching.
          </p>
          <button
            type="button"
            data-testid="reset-learning-goal-button"
            onClick={() => {
              setLearningGoal("");
              onLearningGoalChange?.("");
            }}
            className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20"
          >
            Clear Learning Goal
          </button>
        </div>
      )}

      {/* Filtered Empty State */}
      {hasIssues && !learningGoal && filteredIssues.length === 0 && (
        <div
          data-testid="filter-empty-state"
          className={`mt-8 rounded-2xl border border-dashed p-8 text-center ${
            isDark ? "border-white/10 bg-white/[0.01]" : "border-gray-200 bg-gray-50"
          }`}
        >
          <p className="text-sm font-semibold">No issues match your filters</p>
          <p className={`mt-1 text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>
            Try adjusting your filters, star range, or search terms to see more recommendations.
          </p>
          <button
            type="button"
            data-testid="clear-filters-button"
            onClick={resetFilters}
            className="mt-4 rounded-xl border border-purple-500/30 bg-purple-500/10 px-4 py-2 text-xs font-semibold text-purple-400 transition hover:bg-purple-500/20"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Overall Empty State (no issues at all) */}
      {!hasIssues && (
        <div
          data-testid="no-issues-empty-state"
          className={`mt-8 rounded-2xl border border-dashed p-10 text-center ${
            isDark ? "border-white/10 bg-white/[0.01]" : "border-gray-200 bg-gray-50"
          }`}
        >
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-2xl">
            🔍
          </div>
          <h4 className="text-base font-semibold">No issues found</h4>
          <p
            className={`mt-1.5 text-xs ${
              isDark ? "text-gray-400" : "text-gray-500"
            } max-w-md mx-auto`}
          >
            We couldn&apos;t find matching open-source issues for your analyzed skills at this time.
            Check back soon as new repository issues are indexed continuously.
          </p>
        </div>
      )}

      {/* Render list of cards */}
      {visibleIssues.length > 0 && (
        <div className="mt-6 space-y-4" role="feed" aria-label="Issue list">
          {visibleIssues.map((issue, index) => {
            const repoKey = normalizeRepoName(issue.repository);
            const totalInRepo = repoTotalCounts[repoKey] || 0;
            const isLastVisibleForRepo = lastRepoIndexMap.get(repoKey) === index;
            const hasHiddenIssues = totalInRepo > repoCap && repoCap > 0;
            const isExpanded = expandedRepos.has(repoKey);
            const hiddenCountForRepo = totalInRepo - repoCap;

            return (
              <React.Fragment key={issue.id}>
                <IssueCard
                  issue={issue}
                  theme={theme}
                  isMock={isDemo}
                  username={username}
                  isHidden={isHidden(issue)}
                  onHide={() => hideIssue(issue)}
                  onRestore={() => restoreIssue(issue)}
                  isFocused={focusedIndex === index}
                  issueIndex={index}
                  onSelect={(selected) => setSelectedIssue(selected)}
                  onOpenRepoDetails={(repo, trigger) => {
                    setDrawerTrigger(trigger);
                    setSelectedRepo(repo);
                  }}
                />
                {isLastVisibleForRepo && hasHiddenIssues && (
                  <div
                    className="mt-2 pl-4 border-l-2 border-purple-500/40 py-1"
                    data-testid={`repo-diversity-container-${repoKey.replace(/[^a-z0-9]/g, "-")}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleRepoExpand(issue.repository)}
                      aria-expanded={isExpanded}
                      data-testid={`more-from-repo-${repoKey.replace(/[^a-z0-9]/g, "-")}`}
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold rounded px-2.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                        isDark
                          ? "text-purple-400 hover:text-purple-300 hover:bg-white/5"
                          : "text-purple-600 hover:text-purple-700 hover:bg-gray-100"
                      }`}
                    >
                      <span>
                        {isExpanded
                          ? `Show fewer from ${issue.repository}`
                          : `more from this repository (${hiddenCountForRepo} more)`}
                      </span>
                      <span aria-hidden="true">{isExpanded ? "▲" : "▼"}</span>
                    </button>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Screen reader live announcement for keyboard navigation */}
      {focusedIndex >= 0 && focusedIndex < filteredIssues.length && (
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          Selected issue {focusedIndex + 1} of {filteredIssues.length}:{" "}
          {filteredIssues[focusedIndex].title} in {filteredIssues[focusedIndex].repository}
        </div>
      )}

      {/* Keyboard Shortcuts Help Dialog */}
      <KeyboardShortcutsDialog
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        theme={theme}
      />

      {/* Issue Detail Drawer (Issue #340) */}
      <IssueDetailDrawer
        issue={selectedIssue}
        isOpen={!!selectedIssue}
        onClose={() => setSelectedIssue(null)}
        theme={theme}
      />

      {/* Repository Details Side Drawer (Issue #444) */}
      <RepositoryDetailsDrawer
        repository={selectedRepo}
        isOpen={Boolean(selectedRepo)}
        onClose={() => setSelectedRepo(null)}
        theme={theme}
        triggerElement={drawerTrigger}
      />
    </section>
  );
}
