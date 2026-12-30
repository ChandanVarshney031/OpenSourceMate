"use client";

import React, { useMemo, useState } from "react";
import {
  buildShareCardData,
  downloadShareCardPng,
  type ShareCardSkillInput,
  type ShareCardTheme,
} from "../utils/shareCard";

export interface DownloadShareCardButtonProps {
  username: string;
  name?: string | null;
  skills?: ShareCardSkillInput[];
  activeSkillNames?: string[];
  matchCount: number;
  repositoriesCount?: number;
  theme?: ShareCardTheme;
  disabled?: boolean;
  className?: string;
}

const FRIENDLY_RENDER_ERROR =
  "Unable to create your PNG card in this browser. Please try again or use Copy link instead.";

/**
 * Renders a 'Download card' button that exports a compact, theme-aware PNG
 * summary card (username, top skills, match count) directly in the browser.
 */
export default function DownloadShareCardButton({
  username,
  name,
  skills,
  activeSkillNames,
  matchCount,
  repositoriesCount,
  theme = "dark",
  disabled = false,
  className = "",
}: DownloadShareCardButtonProps) {
  const [isRendering, setIsRendering] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadedFilename, setDownloadedFilename] = useState<string | null>(null);

  const isDark = theme !== "light";

  const cardPreviewMeta = useMemo(
    () =>
      buildShareCardData({
        username,
        name,
        skills,
        activeSkillNames,
        matchCount,
        repositoriesCount,
        theme,
      }),
    [username, name, skills, activeSkillNames, matchCount, repositoriesCount, theme]
  );

  const handleDownloadClick = async () => {
    if (isRendering || disabled) return;

    setIsRendering(true);
    setErrorMessage(null);
    setDownloadedFilename(null);

    try {
      const result = await downloadShareCardPng({
        username,
        name,
        skills,
        activeSkillNames,
        matchCount,
        repositoriesCount,
        theme,
      });
      setDownloadedFilename(result.filename);
    } catch {
      setErrorMessage(FRIENDLY_RENDER_ERROR);
    } finally {
      setIsRendering(false);
    }
  };

  return (
    <div className={`inline-flex flex-col items-start gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={handleDownloadClick}
        disabled={disabled || isRendering}
        data-testid="download-card-button"
        aria-label={`Download card: ${cardPreviewMeta.altText}`}
        title={`Download ${cardPreviewMeta.filename}`}
        className={`no-print inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 disabled:cursor-not-allowed disabled:opacity-60 ${
          isDark
            ? "border-white/15 bg-white/5 text-gray-200 hover:bg-white/10"
            : "border-gray-300 bg-white text-gray-800 hover:bg-gray-100"
        }`}
      >
        <svg
          aria-hidden="true"
          className={`h-4 w-4 ${isDark ? "text-purple-300" : "text-purple-700"}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
          />
        </svg>
        <span>{isRendering ? "Rendering..." : "Download card"}</span>
      </button>

      {errorMessage && (
        <p
          role="alert"
          data-testid="download-card-error"
          className={`max-w-xs rounded-lg border px-2.5 py-1.5 text-xs ${
            isDark
              ? "border-red-400/30 bg-red-500/10 text-red-200"
              : "border-red-300 bg-red-50 text-red-700"
          }`}
        >
          {errorMessage}
        </p>
      )}

      {downloadedFilename && !errorMessage && (
        <p
          role="status"
          aria-live="polite"
          data-testid="download-card-status"
          className={`text-xs ${isDark ? "text-emerald-300" : "text-emerald-700"}`}
        >
          Saved {downloadedFilename}
        </p>
      )}
    </div>
  );
}
