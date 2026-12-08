"use client";

import React, { useId } from "react";
import type { IssueRecommendation } from "../types/api";
import { formatClarityTooltip, resolveIssueClarity } from "../utils/issueClarity";

export interface IssueClarityBadgeProps {
  issue: Pick<IssueRecommendation, "id" | "body" | "clarity">;
  theme?: "dark" | "light";
  className?: string;
}

/**
 * Compact pill badge classifying issue description clarity ('Clear', 'OK', 'Vague')
 * with an accessible tooltip listing all detected deterministic signals.
 */
export default function IssueClarityBadge({
  issue,
  theme = "dark",
  className = "",
}: IssueClarityBadgeProps) {
  const isDark = theme === "dark";
  const clarity = resolveIssueClarity(issue);
  const tooltipText = formatClarityTooltip(clarity);
  const tooltipId = useId();

  const badgeStyle = (() => {
    switch (clarity.label) {
      case "Clear":
        return isDark
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-emerald-300 bg-emerald-50 text-emerald-800";
      case "OK":
        return isDark
          ? "border-sky-500/30 bg-sky-500/10 text-sky-300"
          : "border-sky-300 bg-sky-50 text-sky-800";
      case "Vague":
      default:
        return isDark
          ? "border-slate-600/60 bg-slate-800/70 text-slate-300"
          : "border-gray-300 bg-gray-100 text-gray-700";
    }
  })();

  return (
    <span className={`group relative inline-flex items-center ${className}`}>
      <button
        type="button"
        data-testid="issue-clarity-badge"
        title={tooltipText}
        aria-label={tooltipText}
        aria-describedby={tooltipId}
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight transition focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-1 ${badgeStyle}`}
      >
        <span>Clarity: {clarity.label}</span>
      </button>

      <span
        id={tooltipId}
        role="tooltip"
        data-testid="issue-clarity-tooltip"
        className={`pointer-events-none invisible absolute left-0 top-full z-20 mt-1.5 w-64 rounded-lg border p-2.5 text-left text-[11px] leading-snug opacity-0 shadow-lg transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 ${
          isDark
            ? "border-white/15 bg-[#0b1020] text-gray-200"
            : "border-gray-200 bg-white text-gray-700"
        }`}
      >
        {clarity.signals.length > 0 ? (
          <>
            <span className="block font-semibold">
              Detected signals ({clarity.score}/{clarity.max_score})
            </span>
            <span className="mt-1 block">{clarity.signals.join(", ")}</span>
          </>
        ) : (
          <span>No clarity signals detected (empty or brief description).</span>
        )}
      </span>
    </span>
  );
}
