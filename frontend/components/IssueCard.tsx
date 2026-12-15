"use client";

import React, { useEffect, useRef, useState } from "react";
import type { IssueRecommendation, SimilarIssuesResponse } from "../types/api";
import { inferIssueDifficulty, type IssueDifficulty } from "../data/mockIssues";
import { getLabelExplanation, LABEL_GLOSSARY } from "../data/labelGlossary";
import { fetchSimilarIssues } from "../utils/apiClient";
import ResponsivenessBadge from "./ResponsivenessBadge";
import FriendlinessBadge from "./FriendlinessBadge";
import { useSavedIssues } from "../hooks/useSavedIssues";
import IssueClarityBadge from "./IssueClarityBadge";
import FirstPrChecklistPanel from "./FirstPrChecklistPanel";
import TimeAgo from "./TimeAgo";
import { KNOWN_REPO_FRIENDLINESS } from "../utils/repoFriendliness";

export interface IssueCardProps {
  issue: IssueRecommendation;
  theme?: "dark" | "light";
  isMock?: boolean;
  username?: string;
  isHidden?: boolean;
  isSelected?: boolean;
  onHide?: () => void;
  onRestore?: () => void;
  isSaved?: boolean;
  onToggleSave?: () => void;
  isFocused?: boolean;
  issueIndex?: number;
  onSelect?: (issue: IssueRecommendation) => void;
  onOpenRepoDetails?: (repository: string, triggerElement: HTMLElement) => void;
  onFindSimilar?: (issue: IssueRecommendation) => Promise<SimilarIssuesResponse>;
}

export default function IssueCard({
  issue,
  theme = "dark",
  isMock = false,
  username = "",
  isHidden = false,
  isSelected = false,
  onHide,
  onRestore,
  isSaved: propIsSaved,
  onToggleSave: propOnToggleSave,
  isFocused = false,
  issueIndex,
  onSelect,
  onOpenRepoDetails,
  onFindSimilar,
}: IssueCardProps) {
  const isDark = theme === "dark";
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (isSelected && cardRef.current && typeof cardRef.current.scrollIntoView === "function") {
      cardRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [isSelected]);
  const [showLabelHelp, setShowLabelHelp] = useState(false);
  const [showSimilar, setShowSimilar] = useState(false);
  const [loadingSimilar, setLoadingSimilar] = useState(false);
  const [similarError, setSimilarError] = useState<string | null>(null);
  const [similarResult, setSimilarResult] = useState<SimilarIssuesResponse | null>(null);

  useEffect(() => {
    setShowSimilar(false);
    setSimilarError(null);
    setSimilarResult(null);
  }, [issue.id]);

  const handleMoreLikeThisClick = async () => {
    const nextOpen = !showSimilar;
    setShowSimilar(nextOpen);
    if (!nextOpen || similarResult || loadingSimilar) return;

    setLoadingSimilar(true);
    setSimilarError(null);
    try {
      const response = onFindSimilar
        ? await onFindSimilar(issue)
        : await fetchSimilarIssues(issue);
      setSimilarResult(response);
    } catch {
      setSimilarError("Unable to load similar issues right now. Please try again.");
    } finally {
      setLoadingSimilar(false);
    }
  };

  const { isSaved: checkSaved, toggleSave } = useSavedIssues();
  const isSaved = propIsSaved !== undefined ? propIsSaved : checkSaved(issue.id);

  const handleToggleSave = () => {
    if (propOnToggleSave) {
      propOnToggleSave();
      return;
    }
    toggleSave({
      id: issue.id,
      title: issue.title,
      repository: issue.repository,
      url: issue.url,
      language: issue.language,
      labels: issue.labels,
      comments: issue.comments,
      match_score: issue.match_score ?? issue.score,
      difficulty: issue.difficulty,
    });
  };

  const isGoodFirst = issue.labels?.some((l) => l.toLowerCase().includes("good first"));
  const isHelpWanted = issue.labels?.some((l) => l.toLowerCase().includes("help wanted"));

  const score = Math.round(issue.match_score ?? issue.score ?? 0);
  const feedbackUrl = `https://github.com/Muskankr/OpenSourceMate/issues/new?${new URLSearchParams({
    template: "wrong_match.yml",
    username: username.trim(),
    issue_url: issue.url,
    match_score: String(score),
  })}`;
  const reasons = issue.match_reasons ?? issue.reasons ?? [];

  // Determine difficulty
  const difficulty: IssueDifficulty = issue.difficulty || inferIssueDifficulty(issue.labels);

  const getDifficultyBadge = (diff: IssueDifficulty) => {
    switch (diff) {
      case "Beginner":
        return isDark
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-emerald-200 bg-emerald-50 text-emerald-800";
      case "Intermediate":
        return isDark
          ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
          : "border-blue-200 bg-blue-50 text-blue-800";
      case "Advanced":
        return isDark
          ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
          : "border-amber-200 bg-amber-50 text-amber-800";
    }
  };

  const getScoreBadgeStyle = (val: number) => {
    if (val >= 80)
      return isDark
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
        : "border-emerald-300 bg-emerald-50 text-emerald-700";
    if (val >= 60)
      return isDark
        ? "border-blue-500/30 bg-blue-500/10 text-blue-400"
        : "border-blue-300 bg-blue-50 text-blue-700";
    return isDark
      ? "border-purple-500/30 bg-purple-500/10 text-purple-400"
      : "border-purple-300 bg-purple-50 text-purple-700";
  };

  const showMockBadge = isMock || issue.is_mock;

  return (
    <article
      ref={cardRef}
      data-selected={isSelected ? "true" : "false"}
      aria-selected={isSelected}
      data-testid="issue-card"
      aria-label={`${issue.title} in ${issue.repository}`}
      aria-current={isFocused ? "true" : undefined}
      data-issue-index={issueIndex}
      data-focused={isFocused ? "true" : undefined}
      tabIndex={isFocused ? 0 : undefined}
      className={`rounded-2xl border p-5 transition-all duration-200 hover:border-purple-500/40 ${
        isFocused || isSelected
          ? isDark
            ? "border-purple-400 bg-purple-500/10 ring-2 ring-purple-400 ring-offset-2 ring-offset-slate-950 shadow-lg shadow-purple-500/20"
            : "border-purple-500 bg-purple-50 ring-2 ring-purple-500 ring-offset-2 ring-offset-white shadow-md shadow-purple-500/20"
          : isDark
            ? "border-white/10 bg-white/[0.025] hover:bg-white/[0.04]"
            : "border-gray-200 bg-white shadow-sm hover:shadow-md"
      }`}
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        {/* Main Issue Information */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Repository Name */}
            <span className={`font-semibold ${isDark ? "text-purple-400" : "text-purple-600"}`}>
              {issue.repository}
            </span>

            {/* Responsiveness Signal Label */}
            <ResponsivenessBadge repository={issue.repository} theme={theme} />

            {/* Friendliness Score Badge */}
            <FriendlinessBadge repository={issue.repository} theme={theme} />

            {/* Language */}
            {issue.language && (
              <>
                <span className="text-gray-500" aria-hidden="true">
                  •
                </span>
                <span className={isDark ? "text-gray-400" : "text-gray-600"}>{issue.language}</span>
              </>
            )}

            {/* Comments Count */}
            {issue.comments > 0 && (
              <>
                <span className="text-gray-500" aria-hidden="true">
                  •
                </span>
                <span className={isDark ? "text-gray-400" : "text-gray-600"}>
                  {issue.comments} comments
                </span>
              </>
            )}

            {/* Created / Age TimeAgo */}
            {issue.created_at && (
              <>
                <span className="text-gray-500" aria-hidden="true">
                  •
                </span>
                <span className={isDark ? "text-gray-400" : "text-gray-600"}>
                  <TimeAgo
                    date={issue.created_at}
                    prefix="opened"
                    className="underline decoration-dotted decoration-gray-500/50 underline-offset-2"
                  />
                </span>
              </>
            )}

            {/* Updated TimeAgo if different from created */}
            {issue.updated_at && issue.updated_at !== issue.created_at && (
              <>
                <span className="text-gray-500 hidden sm:inline" aria-hidden="true">
                  •
                </span>
                <span className={`${isDark ? "text-gray-500" : "text-gray-500"} hidden sm:inline text-[11px]`}>
                  <TimeAgo
                    date={issue.updated_at}
                    prefix="updated"
                    className="underline decoration-dotted decoration-gray-500/40 underline-offset-2"
                  />
                </span>
              </>
            )}

            {/* Difficulty Badge */}
            <span
              data-testid="difficulty-badge"
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${getDifficultyBadge(
                difficulty
              )}`}
            >
              {difficulty}
            </span>

            {/* Deterministic Body Clarity Badge (Issue #520) */}
            <IssueClarityBadge issue={issue} theme={theme} />

            {/* Learning Mode Badge */}
            {issue.is_learning_mode && (
              <span
                data-testid="learning-mode-badge"
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${
                  isDark
                    ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                    : "border-emerald-300 bg-emerald-50 text-emerald-800"
                }`}
                title={`Picked for target learning skill: ${issue.learning_skill || issue.language || "Skill"}`}
              >
                🌱 Learning: {issue.learning_skill || issue.language || "Target Skill"}
              </span>
            )}

            {/* Demo / Coming Soon indicator */}
            {showMockBadge && (
              <span
                data-testid="demo-data-badge"
                className={`rounded-md border px-1.5 py-0.2 text-[10px] font-bold tracking-wider uppercase ${
                  isDark
                    ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-300"
                    : "border-cyan-300 bg-cyan-50 text-cyan-800"
                }`}
                title="This is realistic demo data because matching endpoint is in preview"
              >
                Demo Data
              </span>
            )}
          </div>

          {/* Issue Title Heading with Link */}
          <h4 className="mt-2 text-base font-semibold leading-snug">
            <a
              href={issue.url}
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
            >
              {issue.title}
            </a>
          </h4>

          {/* Labels List with Accessible Newcomer Tooltips (Issue #476) */}
          {issue.labels && issue.labels.length > 0 && (
            <div className="mt-3">
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Issue labels">
                {issue.labels.slice(0, 6).map((label, idx) => {
                  const explanation = getLabelExplanation(label);
                  const tooltipId = `label-tooltip-${issue.id}-${idx}`;
                  const badgeClasses = `rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    isGoodFirst && label.toLowerCase().includes("good first")
                      ? "border border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                      : isHelpWanted && label.toLowerCase().includes("help wanted")
                        ? "border border-amber-400/30 bg-amber-400/10 text-amber-300"
                        : isDark
                          ? "border border-white/10 bg-white/5 text-gray-300"
                          : "border border-gray-300 bg-white text-gray-700"
                  }`;

                  if (!explanation) {
                    return (
                      <span key={idx} className={badgeClasses}>
                        {label}
                      </span>
                    );
                  }

                  return (
                    <span key={idx} className="group relative inline-flex">
                      <button
                        type="button"
                        aria-describedby={tooltipId}
                        title={explanation}
                        className={`${badgeClasses} cursor-help focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400`}
                      >
                        {label}
                      </button>
                      <span
                        id={tooltipId}
                        role="tooltip"
                        className={`pointer-events-none absolute bottom-full left-0 z-40 mb-1.5 hidden w-60 rounded-lg border p-2 text-[11px] leading-snug shadow-lg group-hover:block group-focus-within:block ${
                          isDark
                            ? "border-white/15 bg-slate-900 text-gray-200"
                            : "border-gray-200 bg-white text-gray-800"
                        }`}
                      >
                        {explanation}
                      </span>
                    </span>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowLabelHelp((prev) => !prev)}
                  data-testid="label-glossary-help-link"
                  aria-expanded={showLabelHelp}
                  className={`ml-1 text-[11px] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded ${
                    isDark
                      ? "text-gray-400 hover:text-purple-300"
                      : "text-gray-500 hover:text-purple-700"
                  }`}
                >
                  What do these labels mean?
                </button>
              </div>

              {showLabelHelp && (
                <div
                  data-testid="label-glossary-help-section"
                  className={`mt-2.5 rounded-xl border p-3 text-[11px] ${
                    isDark
                      ? "border-white/10 bg-black/25 text-gray-300"
                      : "border-gray-200 bg-gray-50 text-gray-700"
                  }`}
                >
                  <p className="font-semibold text-purple-400">Common GitHub Labels</p>
                  <ul className="mt-1.5 space-y-1">
                    {LABEL_GLOSSARY.slice(0, 6).map((entry) => (
                      <li key={entry.label}>
                        <span className="font-semibold">{entry.label}:</span> {entry.explanation}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Explanation if present */}
          {issue.explanation && (
            <div
              data-testid="issue-explanation"
              className={`mt-4 rounded-xl border p-3.5 text-xs ${
                issue.is_learning_mode
                  ? isDark
                    ? "border-emerald-500/30 bg-emerald-500/5 text-gray-200"
                    : "border-emerald-300 bg-emerald-50/70 text-gray-800"
                  : isDark
                    ? "border-purple-500/20 bg-purple-500/5 text-gray-200"
                    : "border-purple-200 bg-purple-50 text-gray-800"
              }`}
            >
              <div
                className={`flex items-center gap-1.5 font-semibold ${
                  issue.is_learning_mode ? "text-emerald-400" : "text-purple-400"
                }`}
              >
                <span aria-hidden="true">{issue.is_learning_mode ? "🌱" : "✦"}</span>
                <span>
                  {issue.is_learning_mode
                    ? "Why this is recommended for you (Learning Mode)"
                    : "Why this is recommended for you"}
                </span>
                {issue.is_ai_generated && (
                  <span
                    className={`ml-1.5 rounded-full px-1.5 py-0.2 text-[9px] uppercase tracking-wider font-bold ${
                      isDark ? "bg-purple-400/20 text-purple-300" : "bg-purple-200 text-purple-800"
                    }`}
                  >
                    AI MATCH
                  </span>
                )}
              </div>
              <p className={`mt-1 leading-relaxed ${isDark ? "text-gray-300" : "text-gray-700"}`}>
                {issue.explanation}
              </p>
            </div>
          )}

          {/* Match Reasons */}
          {reasons.length > 0 && (
            <div
              className={`mt-4 rounded-xl border p-3 text-xs ${
                isDark
                  ? "border-white/5 bg-white/[0.02] text-gray-300"
                  : "border-gray-200 bg-white text-gray-700"
              }`}
            >
              <p className="font-semibold text-purple-400">Why this matches:</p>
              <ul className="mt-1.5 space-y-1">
                {reasons.map((reason, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    <span className="text-purple-400" aria-hidden="true">
                      ✓
                    </span>
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* How to Contribute / First Pull Request Checklist (Issue #400 / #475) */}
          <HowToContributePanel
            issue={issue}
            theme={theme}
            hasContributing={
              (issue as any).hasContributing ??
              (issue as any).has_contributing ??
              KNOWN_REPO_FRIENDLINESS[issue.repository]?.hasContributing !== false
            }
          />

          {/* More Like This Similar Open Issues Panel (Issue #519) */}
          {showSimilar && (
            <div
              data-testid="similar-issues-panel"
              className={`mt-4 rounded-xl border p-3.5 text-xs ${
                isDark
                  ? "border-sky-500/25 bg-sky-500/[0.05] text-gray-200"
                  : "border-sky-200 bg-sky-50/70 text-gray-800"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-sky-400">Similar open issues</p>
                {similarResult?.cached && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      isDark ? "bg-white/10 text-gray-300" : "bg-white text-gray-600"
                    }`}
                  >
                    Cached
                  </span>
                )}
              </div>

              {loadingSimilar && (
                <p className="mt-2 text-gray-400">Finding similar open issues...</p>
              )}

              {similarError && (
                <p role="alert" className="mt-2 text-red-400">
                  {similarError}
                </p>
              )}

              {!loadingSimilar &&
                !similarError &&
                similarResult &&
                similarResult.similar_issues.length === 0 && (
                  <p className="mt-2 text-gray-400">
                    No similar open issues found with shared traits right now.
                  </p>
                )}

              {!loadingSimilar &&
                !similarError &&
                similarResult &&
                similarResult.similar_issues.length > 0 && (
                  <ul className="mt-2.5 space-y-2">
                    {similarResult.similar_issues.map((sim) => {
                      const traitsText =
                        sim.shared_traits_summary || sim.shared_traits.join(", ");
                      return (
                        <li
                          key={sim.id}
                          className={`rounded-lg border p-2.5 ${
                            isDark
                              ? "border-white/10 bg-black/25"
                              : "border-gray-200 bg-white"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <a
                              href={sim.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium hover:text-purple-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
                            >
                              {sim.title}
                            </a>
                            <span
                              className={isDark ? "text-gray-400" : "text-gray-600"}
                            >
                              {sim.repository}
                            </span>
                          </div>
                          {traitsText && (
                            <p
                              data-testid="similar-issue-traits"
                              className={`mt-1 text-[11px] ${
                                isDark ? "text-sky-300" : "text-sky-700"
                              }`}
                            >
                              Shared traits: {traitsText}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
            </div>
          )}
        </div>

        {/* Right Action / Score Column */}
        <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
          {/* Match Score Badge */}
          <div
            data-testid="match-score-badge"
            className={`rounded-xl border px-3 py-1.5 text-center text-xs font-semibold ${getScoreBadgeStyle(
              score
            )}`}
          >
            <span className="text-sm font-bold sm:text-base">{score}%</span>
            <span className="block text-[10px] uppercase tracking-wider text-gray-400">Match</span>
          </div>

          {/* Save Button (Issue #419) */}
          <button
            type="button"
            data-testid="save-issue-button"
            onClick={handleToggleSave}
            aria-label={
              isSaved
                ? `Remove "${issue.title}" from saved issues`
                : `Save "${issue.title}" to personal list`
            }
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
              isSaved
                ? isDark
                  ? "border-amber-400/40 bg-amber-400/15 text-amber-300 hover:bg-amber-400/25"
                  : "border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100"
                : isDark
                  ? "border-white/10 bg-white/5 text-gray-300 hover:border-white/20 hover:text-white"
                  : "border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
            }`}
          >
            <span aria-hidden="true" className={isSaved ? "text-amber-400" : ""}>
              {isSaved ? "★" : "☆"}
            </span>
            <span data-testid="save-button-label">{isSaved ? "Saved" : "Save"}</span>
          </button>

          {/* View Details Button (Issue #340 Drawer) */}
          {onSelect && (
            <button
              type="button"
              onClick={() => onSelect(issue)}
              data-testid="view-details-button"
              aria-label={`View details for "${issue.title}"`}
              className={`w-full sm:w-auto rounded-xl border px-4 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                isDark
                  ? "border-purple-500/30 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20"
                  : "border-purple-300 bg-purple-50 text-purple-700 hover:bg-purple-100"
              }`}
            >
              View details
            </button>
          )}

          {/* More Like This Button (Issue #519) */}
          <button
            type="button"
            onClick={handleMoreLikeThisClick}
            data-testid="more-like-this-button"
            aria-expanded={showSimilar}
            aria-label={`More like this for "${issue.title}"`}
            className={`w-full sm:w-auto rounded-xl border px-4 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
              isDark
                ? "border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20"
                : "border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100"
            }`}
          >
            More like this
          </button>

          {/* Repository Details Drawer Trigger (Issue #444) */}
          {onOpenRepoDetails && (
            <button
              type="button"
              onClick={(e) => onOpenRepoDetails(issue.repository, e.currentTarget)}
              data-testid="repo-details-button"
              aria-label={`View repository details for ${issue.repository}`}
              className={`rounded-xl border px-4 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                isDark
                  ? "border-purple-500/30 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20"
                  : "border-purple-300 bg-purple-50 text-purple-700 hover:bg-purple-100"
              }`}
            >
              Repo details
            </button>
          )}

          {/* Link to GitHub */}
          <a
            href={issue.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open issue "${issue.title}" on GitHub in a new tab`}
            className={`rounded-xl border px-4 py-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
              isDark
                ? "border-white/10 bg-white/5 text-gray-200 hover:bg-white hover:text-black"
                : "border-gray-300 bg-gray-50 text-gray-800 hover:bg-gray-900 hover:text-white"
            }`}
          >
            View on GitHub ↗
          </a>
          <a
            href={feedbackUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Report wrong match for "${issue.title}" on GitHub in a new tab`}
            className={`rounded text-xs underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
              isDark ? "text-gray-400 hover:text-white" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Wrong match?
          </a>
          {(isHidden ? onRestore : onHide) && (
            <button
              type="button"
              data-testid={isHidden ? "restore-issue-button" : "not-interested-button"}
              aria-label={isHidden ? "Undo" : "Not interested"}
              onClick={isHidden ? onRestore : onHide}
              className={`rounded text-xs underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                isDark ? "text-gray-400 hover:text-white" : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {isHidden ? "Undo" : "Not interested"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
