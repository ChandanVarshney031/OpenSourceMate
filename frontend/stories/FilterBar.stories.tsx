import type { Meta, StoryObj } from "@storybook/react";
import React, { useState } from "react";
import ProgramSelector from "../components/ProgramSelector";

export interface FilterBarProps {
  theme?: "dark" | "light";
  initialSearch?: string;
  initialLanguage?: string;
  initialProgram?: string;
  initialLabel?: string;
  initialMinScore?: number;
}

/**
 * FilterBar component encapsulates recommendation search, language selection,
 * contributor program selection, label filter, and minimum score threshold.
 */
export function FilterBar({
  theme = "dark",
  initialSearch = "",
  initialLanguage = "all",
  initialProgram = "all",
  initialLabel = "all",
  initialMinScore = 0,
}: FilterBarProps) {
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [languageFilter, setLanguageFilter] = useState(initialLanguage);
  const [selectedProgram, setSelectedProgram] = useState(initialProgram);
  const [labelFilter, setLabelFilter] = useState(initialLabel);
  const [minScore, setMinScore] = useState(initialMinScore);

  const availableLanguages = ["TypeScript", "Python", "JavaScript", "Rust", "Go", "Markdown"];

  return (
    <div
      className={`rounded-2xl border p-4 max-w-5xl ${
        theme === "dark" ? "border-white/5 bg-black/20" : "border-gray-200 bg-gray-50/50"
      }`}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {/* Search input filter */}
        <div>
          <label htmlFor="filter-search-input" className="block text-xs font-semibold text-gray-400">
            Search issues
          </label>
          <input
            id="filter-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search issues by title or repository..."
            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
              theme === "dark"
                ? "border-white/10 bg-white/5 text-white placeholder:text-gray-500 focus:border-purple-400"
                : "border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:border-purple-600"
            }`}
          />
        </div>

        {/* Language filter dropdown */}
        <div>
          <label htmlFor="filter-lang-select" className="block text-xs font-semibold text-gray-400">
            Language
          </label>
          <select
            id="filter-lang-select"
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
              theme === "dark"
                ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
            }`}
          >
            <option value="all">All Languages</option>
            {availableLanguages.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>

        {/* Contributor Program selector */}
        <ProgramSelector
          value={selectedProgram}
          onChange={setSelectedProgram}
          theme={theme}
          showBadge={false}
        />

        {/* Label type filter dropdown */}
        <div>
          <label htmlFor="filter-label-select" className="block text-xs font-semibold text-gray-400">
            Label
          </label>
          <select
            id="filter-label-select"
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
              theme === "dark"
                ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
            }`}
          >
            <option value="all">All Labels</option>
            <option value="good-first-issue">Good First Issue</option>
            <option value="help-wanted">Help Wanted</option>
          </select>
        </div>

        {/* Minimum match score selector */}
        <div>
          <label htmlFor="filter-score-select" className="block text-xs font-semibold text-gray-400">
            Min Match Score
          </label>
          <select
            id="filter-score-select"
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
              theme === "dark"
                ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
            }`}
          >
            <option value={0}>Any Score</option>
            <option value={50}>50%+</option>
            <option value={70}>70%+</option>
            <option value={85}>85%+</option>
          </select>
        </div>
      </div>
    </div>
  );
}

const meta: Meta<typeof FilterBar> = {
  title: "Components/FilterBar",
  component: FilterBar,
  tags: ["autodocs"],
  argTypes: {
    theme: {
      control: "radio",
      options: ["dark", "light"],
      description: "Color scheme theme",
    },
    initialSearch: {
      control: "text",
      description: "Initial search keyword",
    },
    initialLanguage: {
      control: "select",
      options: ["all", "TypeScript", "Python", "Rust", "Go"],
      description: "Filter by programming language",
    },
    initialProgram: {
      control: "select",
      options: ["all", "nsoc26", "hacktoberfest", "gsoc"],
      description: "Filter by contributor program",
    },
    initialLabel: {
      control: "select",
      options: ["all", "good-first-issue", "help-wanted"],
      description: "Filter by GitHub label",
    },
    initialMinScore: {
      control: "select",
      options: [0, 50, 70, 85],
      description: "Minimum match score threshold",
    },
  },
};

export default meta;
type Story = StoryObj<typeof FilterBar>;

export const DefaultDark: Story = {
  args: {
    theme: "dark",
    initialSearch: "",
    initialLanguage: "all",
    initialProgram: "all",
    initialLabel: "all",
    initialMinScore: 0,
  },
};

export const DefaultLight: Story = {
  args: {
    theme: "light",
    initialSearch: "",
    initialLanguage: "all",
    initialProgram: "all",
    initialLabel: "all",
    initialMinScore: 0,
  },
};

export const FilteredState: Story = {
  args: {
    theme: "dark",
    initialSearch: "docs",
    initialLanguage: "TypeScript",
    initialProgram: "all",
    initialLabel: "good-first-issue",
    initialMinScore: 70,
  },
};
