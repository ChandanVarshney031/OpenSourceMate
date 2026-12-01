"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import FAQ from "../../components/FAQ";
import { useTheme } from "../../hooks/useTheme";
import { ThemeSegmentedToggle } from "../../components/ThemeToggle";

export default function FaqPage() {
  const { theme, themePreference, setThemePreference } = useTheme();
  const [initialHashId, setInitialHashId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash) {
      setInitialHashId(window.location.hash.replace(/^#/, ""));
    }
  }, []);

  const isDark = theme === "dark";

  return (
    <div
      className={`min-h-screen transition-colors duration-200 ${
        isDark ? "bg-[#05070d] text-white" : "bg-gray-50 text-gray-900"
      }`}
    >
      {/* Background decoration */}
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(120,119,198,0.15),rgba(255,255,255,0))]"
        aria-hidden="true"
      />

      {/* Header */}
      <header
        className={`sticky top-0 z-50 border-b backdrop-blur-xl ${
          isDark ? "border-white/5 bg-[#05070d]/80" : "border-gray-200 bg-white/90"
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-lg p-1 font-semibold tracking-tight transition hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600 text-white shadow-lg shadow-purple-600/30"
              aria-hidden="true"
            >
              ✦
            </div>
            <span className="text-lg">OpenSourceMate</span>
          </Link>

          <div className="flex items-center gap-3">
            <ThemeSegmentedToggle
              preference={themePreference}
              resolvedTheme={theme}
              onChangePreference={setThemePreference}
            />
            <Link
              href="/"
              className={`rounded-xl border px-4 py-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:text-sm ${
                isDark
                  ? "border-white/10 bg-white/5 text-gray-200 hover:bg-white/10"
                  : "border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
              }`}
            >
              ← Back to Analyzer
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="relative mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-3.5 py-1 text-xs font-medium text-purple-300">
            Help &amp; Troubleshooting
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl md:text-5xl">
            Frequently Asked Questions
          </h1>
          <p
            className={`mx-auto mt-4 max-w-2xl text-sm sm:text-base ${
              isDark ? "text-gray-400" : "text-gray-600"
            }`}
          >
            Answers for common errors, GitHub rate limits, empty issue recommendations, compatibility
            scoring, and privacy. Prefer reading in Markdown?{" "}
            <a
              href="https://github.com/Muskankr/OpenSourceMate/blob/main/docs/FAQ.md"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-purple-400 underline underline-offset-2 hover:text-purple-300"
            >
              View docs/FAQ.md on GitHub ↗
            </a>
          </p>
        </div>

        <FAQ theme={theme} initialOpenId={initialHashId} />
      </main>
    </div>
  );
}
