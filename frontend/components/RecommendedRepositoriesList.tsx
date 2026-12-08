"use client";

import React from "react";
import type { RecommendedRepository } from "../types/api";
import TimeAgo from "./TimeAgo";

export interface RecommendedRepositoriesListProps {
  repositories: RecommendedRepository[];
  theme?: "dark" | "light";
  onSelectRepository?: (repository: string) => void;
}

export default function RecommendedRepositoriesList({
  repositories,
  theme = "dark",
  onSelectRepository,
}: RecommendedRepositoriesListProps) {
  const isDark = theme === "dark";

  // Double-check at render time: archived repositories are never shown
  const activeRepositories = repositories.filter((repo) => !repo.archived);

  if (activeRepositories.length === 0) {
    return null;
  }

  return (
    <section
      id="recommended-repositories"
      aria-label="Recommended repositories"
      data-testid="recommended-repositories-section"
      className="mt-10"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wider uppercase ${
              isDark
                ? "border-purple-500/30 bg-purple-500/10 text-purple-300"
                : "border-purple-200 bg-purple-50 text-purple-700"
            }`}
          >
            WELCOMING PROJECTS
          </span>
          <h3 className="mt-2 text-lg font-bold sm:text-xl">
            Recommended repositories to contribute to
          </h3>
          <p className={`mt-1 text-xs ${isDark ? "text-gray-400" : "text-gray-600"}`}>
            Ranked by overlap with your skills, open good first issues, and recent activity.
          </p>
        </div>
        <span className={`text-xs font-medium ${isDark ? "text-gray-400" : "text-gray-600"}`}>
          {activeRepositories.length}{" "}
          {activeRepositories.length === 1 ? "repository" : "repositories"}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {activeRepositories.map((repo) => (
          <article
            key={repo.repository}
            data-testid={`repo-rec-card-${repo.repository}`}
            className={`flex flex-col justify-between rounded-2xl border p-4 transition-all duration-200 ${
              isDark
                ? "border-white/10 bg-white/[0.025] hover:border-purple-500/40 hover:bg-white/[0.04]"
                : "border-gray-200 bg-white shadow-sm hover:border-purple-300 hover:shadow-md"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <a
                  href={repo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`text-sm font-bold break-all hover:underline ${
                    isDark ? "text-purple-300 hover:text-purple-200" : "text-purple-700"
                  }`}
                >
                  {repo.repository}
                </a>
                <span
                  data-testid={`repo-score-${repo.repository}`}
                  className={`shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                    isDark
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {repo.overlap_score}% match
                </span>
              </div>

              {repo.description && (
                <p
                  className={`mt-2 line-clamp-2 text-xs leading-relaxed ${
                    isDark ? "text-gray-400" : "text-gray-600"
                  }`}
                >
                  {repo.description}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                {repo.primary_language && (
                  <span
                    data-testid={`repo-lang-${repo.repository}`}
                    className={`rounded-md border px-2 py-0.5 font-medium ${
                      isDark
                        ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
                        : "border-blue-200 bg-blue-50 text-blue-800"
                    }`}
                  >
                    {repo.primary_language}
                  </span>
                )}

                <span
                  data-testid={`repo-gfi-count-${repo.repository}`}
                  className={`rounded-md border px-2 py-0.5 font-medium ${
                    isDark
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {repo.good_first_issue_count}{" "}
                  {repo.good_first_issue_count === 1 ? "good first issue" : "good first issues"}
                </span>

                <span
                  data-testid={`repo-activity-${repo.repository}`}
                  className={isDark ? "text-gray-400" : "text-gray-600"}
                >
                  {repo.last_activity ? (
                    <>
                      Active <TimeAgo timestamp={repo.last_activity} />
                    </>
                  ) : (
                    repo.last_activity_label || "Unknown activity"
                  )}
                </span>
              </div>

              {repo.matched_skills && repo.matched_skills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {repo.matched_skills.slice(0, 4).map((skill) => (
                    <span
                      key={skill}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        isDark ? "bg-white/5 text-gray-300" : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs">
              <a
                href={repo.issues_url}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`repo-issues-link-${repo.repository}`}
                className={`font-semibold underline underline-offset-2 ${
                  isDark
                    ? "text-purple-300 hover:text-purple-200"
                    : "text-purple-700 hover:text-purple-900"
                }`}
              >
                Browse matching issues ↗
              </a>

              {onSelectRepository && (
                <button
                  type="button"
                  onClick={() => onSelectRepository(repo.repository)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    isDark
                      ? "border-white/10 bg-white/5 text-gray-200 hover:bg-white/10"
                      : "border-gray-300 bg-gray-50 text-gray-800 hover:bg-gray-100"
                  }`}
                >
                  Filter below
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
