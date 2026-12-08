"use client";

import React, { useState } from "react";
import type { WhyNotRecommendedRequest, WhyNotRecommendedResponse } from "../types/api";
import { ApiClientError, checkWhyNotRecommended } from "../utils/apiClient";
import { validateGitHubIssueOrRepoUrl } from "../utils/whyNotRecommended";

export interface WhyNotRecommendedCheckerProps {
  username?: string;
  skills?: string[];
  languageFilter?: string;
  labelFilter?: string;
  selectedProgram?: string;
  minScore?: number;
  limit?: number;
  theme?: "dark" | "light";
  className?: string;
  onCheckUrl?: (payload: WhyNotRecommendedRequest) => Promise<WhyNotRecommendedResponse>;
}

/**
 * Allows users to paste a GitHub issue or repository URL and inspect whether it was
 * excluded by filters or how its compatibility score and rank breakdown are computed.
 */
export default function WhyNotRecommendedChecker({
  username,
  skills = [],
  languageFilter,
  labelFilter,
  selectedProgram,
  minScore,
  limit = 20,
  theme = "dark",
  className = "",
  onCheckUrl,
}: WhyNotRecommendedCheckerProps) {
  const isDark = theme === "dark";
  const [isOpen, setIsOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [result, setResult] = useState<WhyNotRecommendedResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isChecking) return;

    const validation = validateGitHubIssueOrRepoUrl(urlInput);
    if (!validation.isValid || !validation.normalizedUrl) {
      setValidationError(validation.error || "Please enter a valid github.com URL.");
      setResult(null);
      return;
    }

    setValidationError(null);
    setIsChecking(true);

    const payload: WhyNotRecommendedRequest = {
      url: validation.normalizedUrl,
      username: username || undefined,
      skills,
      language_filter: languageFilter,
      label_filter: labelFilter,
      program: selectedProgram || undefined,
      min_score: minScore,
      limit,
    };

    try {
      const response = onCheckUrl
        ? await onCheckUrl(payload)
        : await checkWhyNotRecommended(payload);
      setResult(response);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiClientError && err.message
          ? err.message
          : "Unable to check that URL right now. Please verify the link and try again.";
      setValidationError(msg);
      setResult(null);
    } finally {
      setIsChecking(false);
    }
  };

  const statusBadgeStyle = (status: WhyNotRecommendedResponse["status"]) => {
    switch (status) {
      case "ranked":
        return isDark
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-emerald-300 bg-emerald-50 text-emerald-800";
      case "excluded":
        return isDark
          ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
          : "border-amber-300 bg-amber-50 text-amber-800";
      case "not_found":
      default:
        return isDark
          ? "border-red-500/30 bg-red-500/10 text-red-300"
          : "border-red-300 bg-red-50 text-red-800";
    }
  };

  return (
    <section
      aria-label="Why isn't this recommended checker"
      className={`mt-4 rounded-2xl border p-4 ${
        isDark ? "border-white/10 bg-white/[0.02]" : "border-gray-200 bg-gray-50/70"
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-purple-400">
            Why isn&apos;t this recommended?
          </h4>
          <p className={`mt-0.5 text-xs ${isDark ? "text-gray-400" : "text-gray-600"}`}>
            Paste a GitHub issue or repository URL to see which filters applied or its score
            breakdown.
          </p>
        </div>

        <button
          type="button"
          data-testid="why-not-toggle-button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
            isDark
              ? "border-purple-500/30 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20"
              : "border-purple-300 bg-white text-purple-700 hover:bg-purple-50"
          }`}
        >
          {isOpen ? "Hide URL checker" : "Check a GitHub URL"}
        </button>
      </div>

      {isOpen && (
        <div className="mt-3.5 border-t border-white/10 pt-3.5">
          <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="why-not-url-input" className="sr-only">
              GitHub issue or repository URL
            </label>
            <input
              id="why-not-url-input"
              data-testid="why-not-url-input"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://github.com/owner/repo/issues/123"
              aria-label="GitHub issue or repository URL"
              className={`flex-1 rounded-xl border px-3 py-2 text-xs outline-none transition ${
                isDark
                  ? "border-white/15 bg-[#0c101d] text-white placeholder:text-gray-500 focus:border-purple-400"
                  : "border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:border-purple-600"
              }`}
            />
            <button
              type="submit"
              disabled={isChecking}
              data-testid="why-not-submit-button"
              className="rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isChecking ? "Checking..." : "Check URL"}
            </button>
          </form>

          {validationError && (
            <p
              role="alert"
              data-testid="why-not-error"
              className={`mt-2.5 rounded-lg border px-3 py-2 text-xs ${
                isDark
                  ? "border-red-400/30 bg-red-500/10 text-red-200"
                  : "border-red-300 bg-red-50 text-red-700"
              }`}
            >
              {validationError}
            </p>
          )}

          {result && (
            <div
              data-testid="why-not-result"
              className={`mt-3 rounded-xl border p-3.5 text-xs ${
                isDark ? "border-white/10 bg-black/25" : "border-gray-200 bg-white"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid="why-not-status-badge"
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeStyle(
                      result.status
                    )}`}
                  >
                    {result.status === "ranked"
                      ? `Eligible • Rank #${result.rank_position ?? 1} of ${result.total_compared}`
                      : result.status === "excluded"
                        ? "Excluded"
                        : "Not found"}
                  </span>
                  {result.cached && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        isDark ? "bg-white/10 text-gray-300" : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      Cached
                    </span>
                  )}
                </div>
                <span className={isDark ? "text-gray-400" : "text-gray-600"}>
                  {result.repository}
                </span>
              </div>

              {result.issue_title && (
                <p className="mt-2 font-semibold">{result.issue_title}</p>
              )}

              <p className={`mt-1.5 ${isDark ? "text-gray-300" : "text-gray-700"}`}>
                {result.summary}
              </p>

              {result.exclusions.length > 0 && (
                <ul data-testid="why-not-exclusions" className="mt-2.5 space-y-1.5">
                  {result.exclusions.map((exc, idx) => (
                    <li
                      key={`${exc.filter}-${idx}`}
                      className="flex items-start gap-2"
                    >
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          isDark
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {exc.filter}
                      </span>
                      <span className={isDark ? "text-gray-300" : "text-gray-700"}>
                        {exc.message}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {result.score_breakdown && (
                <div
                  data-testid="why-not-score-breakdown"
                  className={`mt-3 rounded-lg border p-2.5 ${
                    isDark ? "border-white/10 bg-white/[0.02]" : "border-gray-200 bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>Score Breakdown</span>
                    <span>{result.score_breakdown.total_score}%</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-3">
                    <span>Language: +{result.score_breakdown.components.language_points}</span>
                    <span>Keywords: +{result.score_breakdown.components.keyword_points}</span>
                    <span>
                      Good First Issue: +{result.score_breakdown.components.good_first_issue_points}
                    </span>
                    <span>Help Wanted: +{result.score_breakdown.components.help_wanted_points}</span>
                    <span>Recency: +{result.score_breakdown.components.recency_points}</span>
                    <span>Comments: +{result.score_breakdown.components.comments_points}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
