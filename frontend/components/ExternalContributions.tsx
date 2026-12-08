"use client";

import { memo } from "react";
import TimeAgo from "./TimeAgo";
import type { ExternalPrHistory } from "../types/api";

export type { ExternalPrHistory };

export interface ExternalContributionsProps {
  data: ExternalPrHistory | null;
  loading?: boolean;
  theme?: "dark" | "light";
  className?: string;
}

export const ExternalContributions = memo(function ExternalContributions({
  data,
  loading = false,
  theme = "dark",
  className = "",
}: ExternalContributionsProps) {
  const isDark = theme === "dark";

  if (loading) {
    return (
      <div
        data-testid="external-contributions-loading"
        className={`rounded-2xl border p-5 sm:p-6 animate-pulse ${
          isDark ? "border-white/10 bg-white/[0.02]" : "border-gray-200 bg-white shadow-sm"
        } ${className}`}
      >
        <div className="h-5 w-48 rounded bg-white/10 mb-4" />
        <div className="h-12 w-full rounded-xl bg-white/5" />
      </div>
    );
  }

  // Handle users with zero activity / no contributions with a friendly, encouraging message (Issue #436)
  if (!data || data.total_merged_prs === 0) {
    return (
      <div
        data-testid="external-contributions-zero-state"
        className={`rounded-2xl border p-5 sm:p-6 transition-colors ${
          isDark ? "border-white/10 bg-white/[0.02]" : "border-gray-200 bg-white shadow-sm"
        } ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight sm:text-base">
              Open-Source Contributions
            </h3>
            <span
              data-testid="contributor-tier-badge"
              className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300"
            >
              🌱 Newcomer
            </span>
          </div>
          <span className="rounded-full border border-purple-500/20 bg-purple-500/10 px-2.5 py-0.5 text-xs text-purple-300">
            0 Merged PRs
          </span>
        </div>
        <p className={`text-xs ${isDark ? "text-gray-400" : "text-gray-600"}`}>
          No merged pull requests detected in external repositories yet. OpenSourceMate can help you
          find beginner-friendly issues to make your very first open-source contribution!
        </p>
      </div>
    );
  }

  const isExperienced = (data.contributor_tier === "experienced") || data.total_merged_prs >= 3;

  return (
    <div
      data-testid="external-contributions-container"
      className={`rounded-2xl border p-5 sm:p-6 transition-colors ${
        isDark ? "border-white/10 bg-white/[0.02]" : "border-gray-200 bg-white shadow-sm"
      } ${className}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight sm:text-base">
              External Open-Source Impact
            </h3>
            {/* Contributor Tier Badge: Newcomer vs Experienced Contributor (Issue #436) */}
            <span
              data-testid="contributor-tier-badge"
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${
                isExperienced
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-blue-500/30 bg-blue-500/10 text-blue-300"
              }`}
            >
              {isExperienced ? "⭐ Experienced Contributor" : "🌱 Newcomer"}
            </span>
          </div>

          <p className={`text-xs mt-1 ${isDark ? "text-gray-400" : "text-gray-600"}`}>
            Merged pull requests authored in external repositories
            {data.first_contribution_date && (
              <>
                {" • "}
                <span>
                  First contribution:{" "}
                  <TimeAgo
                    date={data.first_contribution_date}
                    className="font-medium underline decoration-dotted decoration-gray-500/50 underline-offset-2"
                  />
                </span>
              </>
            )}
          </p>
        </div>

        {/* Counts match public GitHub data */}
        <div className="flex items-center gap-4 sm:gap-6 self-start sm:self-auto">
          <div className="text-left sm:text-right">
            <span
              data-testid="merged-prs-count"
              className="text-2xl font-bold tracking-tight text-purple-400"
            >
              {data.total_merged_prs}
            </span>
            <div className="text-[10px] uppercase font-semibold opacity-70">Merged PRs</div>
          </div>

          <div className="text-left sm:text-right">
            <span
              data-testid="repositories-contributed-count"
              className="text-2xl font-bold tracking-tight text-blue-400"
            >
              {data.repositories_count}
            </span>
            <div className="text-[10px] uppercase font-semibold opacity-70">Repositories</div>
          </div>
        </div>
      </div>

      {data.top_repositories && data.top_repositories.length > 0 && (
        <div className="mt-3 pt-3 border-t border-white/5">
          <div className="text-xs font-semibold uppercase tracking-wider opacity-80 mb-2">
            Contributed Repositories
          </div>
          <div className="flex flex-wrap gap-1.5">
            {data.top_repositories.map((repo) => (
              <a
                key={repo.repository}
                href={`https://github.com/${repo.repository}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`rounded-lg px-2.5 py-1 text-xs font-mono border transition hover:underline ${
                  isDark
                    ? "border-white/10 bg-white/5 hover:bg-white/10 text-gray-200"
                    : "border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-800"
                }`}
              >
                {repo.repository}{" "}
                <span className="text-[10px] text-purple-400 font-bold ml-1">({repo.count})</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

export default ExternalContributions;
