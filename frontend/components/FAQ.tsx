"use client";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import faqData from "../data/faq.json";
import { HOW_IT_WORKS_CONTENT, type FAQItem } from "../data/howItWorksContent";

export interface FAQLink {
  label: string;
  appHref: string;
  docHref?: string;
}

export interface FAQEntry {
  id: string;
  question: string;
  answer: string;
  keywords?: string[];
  links?: FAQLink[];
}

export interface FAQCategory {
  id: string;
  title: string;
  description?: string;
  items: FAQEntry[];
}

export interface FAQProps {
  theme: "dark" | "light";
  initialOpenId?: string;
  initialCategory?: string;
  initialQuery?: string;
  idPrefix?: string;
  items?: FAQItem[];
  filterCategory?: string;
}

export const FAQ_CATEGORIES: FAQCategory[] = faqData.categories as FAQCategory[];

function FlatItemsFAQ({
  theme,
  items = HOW_IT_WORKS_CONTENT.faq.items,
  filterCategory,
}: {
  theme: "dark" | "light";
  items?: FAQItem[];
  filterCategory?: string;
}) {
  const baseId = useId();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const displayedItems =
    filterCategory && filterCategory !== "All"
      ? items.filter((item) => item.category === filterCategory)
      : items;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = displayedItems.length - 1;
    let next: number | null = null;

    if (event.key === "ArrowDown") next = index === last ? 0 : index + 1;
    if (event.key === "ArrowUp") next = index === 0 ? last : index - 1;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = last;

    if (next !== null) {
      event.preventDefault();
      buttonRefs.current[next]?.focus();
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-3" data-testid="faq-accordion-container">
      {displayedItems.map((item, index) => {
        const isOpen = openIndex === index;
        const buttonId = `${baseId}-question-${index}`;
        const panelId = `${baseId}-answer-${index}`;

        return (
          <div
            key={item.id || item.question}
            className={`rounded-2xl border transition-colors ${
              theme === "dark"
                ? "border-white/10 bg-white/[0.025]"
                : "border-gray-200 bg-white shadow-sm"
            }`}
          >
            <h3>
              <button
                ref={(element) => {
                  buttonRefs.current[index] = element;
                }}
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : index)}
                onKeyDown={(event) => handleKeyDown(event, index)}
                className={`flex w-full items-center justify-between gap-4 rounded-2xl px-6 py-5 text-left font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                  theme === "dark" ? "hover:bg-white/[0.03]" : "hover:bg-gray-50"
                }`}
                data-testid={`faq-question-btn-${index}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <span>{item.question}</span>
                  {item.category && (
                    <span
                      className={`inline-block w-fit text-[11px] font-medium px-2 py-0.5 rounded-full ${
                        theme === "dark"
                          ? "bg-purple-500/10 text-purple-300 border border-purple-500/20"
                          : "bg-purple-50 text-purple-700 border border-purple-200"
                      }`}
                    >
                      {item.category}
                    </span>
                  )}
                </div>

                <span
                  aria-hidden="true"
                  className={`shrink-0 text-xl font-bold text-purple-400 transition-transform duration-200 ${
                    isOpen ? "rotate-45" : ""
                  }`}
                >
                  +
                </span>
              </button>
            </h3>

            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className={`px-6 pb-5 text-sm leading-6 ${
                theme === "dark" ? "text-gray-300" : "text-gray-600"
              }`}
              data-testid={`faq-answer-panel-${index}`}
            >
              {item.answer}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function FAQ(props: FAQProps) {
  if (props.items !== undefined || props.filterCategory !== undefined) {
    return (
      <FlatItemsFAQ
        theme={props.theme}
        items={props.items}
        filterCategory={props.filterCategory}
      />
    );
  }
  return <SearchableFAQ {...props} />;
}

function SearchableFAQ({
  theme,
  initialOpenId,
  initialCategory = "all",
  initialQuery = "",
  idPrefix = "",
}: FAQProps) {
  const baseId = useId();
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [openId, setOpenId] = useState<string | null>(initialOpenId ?? null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Sync open item with URL hash (e.g., /faq#rate-limit-reached or #user-not-found)
  useEffect(() => {
    const syncFromHash = () => {
      if (typeof window === "undefined") return;
      const rawHash = window.location.hash.replace(/^#/, "").trim();
      if (!rawHash) return;

      const normalized = idPrefix && rawHash.startsWith(idPrefix)
        ? rawHash.slice(idPrefix.length)
        : rawHash;

      const exists = FAQ_CATEGORIES.some((cat) =>
        cat.items.some((item) => item.id === normalized)
      );

      if (exists) {
        setSelectedCategory("all");
        setSearchQuery("");
        setOpenId(normalized);
        const targetEl = document.getElementById(`${idPrefix}${normalized}`);
        if (targetEl && typeof targetEl.scrollIntoView === "function") {
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    };

    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [idPrefix]);

  const filteredCategories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return FAQ_CATEGORIES.filter(
      (cat) => selectedCategory === "all" || cat.id === selectedCategory
    )
      .map((cat) => {
        if (!query) return cat;
        const matchingItems = cat.items.filter((item) => {
          const inQuestion = item.question.toLowerCase().includes(query);
          const inAnswer = item.answer.toLowerCase().includes(query);
          const inKeywords = (item.keywords || []).some((kw) =>
            kw.toLowerCase().includes(query)
          );
          return inQuestion || inAnswer || inKeywords;
        });
        return { ...cat, items: matchingItems };
      })
      .filter((cat) => cat.items.length > 0);
  }, [searchQuery, selectedCategory]);

  const visibleItemIds = useMemo(
    () => filteredCategories.flatMap((cat) => cat.items.map((item) => item.id)),
    [filteredCategories]
  );

  const totalMatches = visibleItemIds.length;
  const totalQuestions = useMemo(
    () => FAQ_CATEGORIES.reduce((sum, cat) => sum + cat.items.length, 0),
    []
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, itemId: string) => {
    const index = visibleItemIds.indexOf(itemId);
    if (index === -1 || visibleItemIds.length === 0) return;

    const last = visibleItemIds.length - 1;
    let nextIdx: number | null = null;

    if (event.key === "ArrowDown") nextIdx = index === last ? 0 : index + 1;
    if (event.key === "ArrowUp") nextIdx = index === 0 ? last : index - 1;
    if (event.key === "Home") nextIdx = 0;
    if (event.key === "End") nextIdx = last;

    if (nextIdx !== null) {
      event.preventDefault();
      const targetId = visibleItemIds[nextIdx];
      buttonRefs.current[targetId]?.focus();
    }
  };

  const isDark = theme === "dark";

  return (
    <div className="mx-auto mt-10 max-w-4xl space-y-6">
      {/* Search & Category Controls */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 ${
          isDark ? "border-white/10 bg-white/[0.025]" : "border-gray-200 bg-white shadow-sm"
        }`}
      >
        <div className="relative">
          <label htmlFor={`${baseId}-faq-search`} className="sr-only">
            Search Help &amp; FAQ
          </label>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm ${
              isDark ? "text-gray-400" : "text-gray-500"
            }`}
          >
            ⌕
          </span>
          <input
            id={`${baseId}-faq-search`}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search help topics (e.g., user not found, rate limit, scoring, private)..."
            aria-label="Search Help and FAQ"
            className={`w-full rounded-xl border py-2.5 pl-9 pr-20 text-sm outline-none transition focus:ring-2 focus:ring-purple-500 ${
              isDark
                ? "border-white/10 bg-black/30 text-white placeholder:text-gray-500"
                : "border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-500"
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className={`absolute inset-y-1.5 right-2 rounded-lg px-2.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                isDark
                  ? "bg-white/10 text-gray-200 hover:bg-white/20"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
              }`}
            >
              Clear
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div
          className="mt-4 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter FAQ by category"
        >
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            aria-pressed={selectedCategory === "all"}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
              selectedCategory === "all"
                ? "bg-purple-600 text-white"
                : isDark
                  ? "border border-white/10 bg-white/5 text-gray-300 hover:bg-white/10"
                  : "border border-gray-200 bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            All Topics ({totalQuestions})
          </button>

          {FAQ_CATEGORIES.map((category) => {
            const active = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setSelectedCategory(category.id)}
                aria-pressed={active}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                  active
                    ? "bg-purple-600 text-white"
                    : isDark
                      ? "border border-white/10 bg-white/5 text-gray-300 hover:bg-white/10"
                      : "border border-gray-200 bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {category.title} ({category.items.length})
              </button>
            );
          })}
        </div>

        {searchQuery.trim() && (
          <p
            aria-live="polite"
            className={`mt-3 text-xs ${isDark ? "text-gray-400" : "text-gray-600"}`}
          >
            Showing {totalMatches} {totalMatches === 1 ? "result" : "results"} for &ldquo;
            {searchQuery.trim()}&rdquo;
          </p>
        )}
      </div>

      {/* Empty Search State */}
      {filteredCategories.length === 0 && (
        <div
          className={`rounded-2xl border border-dashed p-8 text-center ${
            isDark ? "border-white/15 bg-white/[0.02]" : "border-gray-300 bg-white"
          }`}
        >
          <p className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>
            No FAQ entries matched &ldquo;{searchQuery.trim()}&rdquo;.
          </p>
          <p className={`mt-1 text-xs ${isDark ? "text-gray-500" : "text-gray-500"}`}>
            Try a different keyword or reset filters to browse all troubleshooting guides.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("all");
            }}
            className="mt-4 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            Reset search &amp; filters
          </button>
        </div>
      )}

      {/* Grouped Categories */}
      {filteredCategories.map((category) => {
        const headingId = `${baseId}-cat-${category.id}`;
        return (
          <section key={category.id} aria-labelledby={headingId} className="space-y-3">
            <div className="px-1">
              <h3
                id={headingId}
                className={`text-base font-bold tracking-tight sm:text-lg ${
                  isDark ? "text-purple-300" : "text-purple-700"
                }`}
              >
                {category.title}
              </h3>
              {category.description && (
                <p className={`mt-0.5 text-xs sm:text-sm ${isDark ? "text-gray-400" : "text-gray-600"}`}>
                  {category.description}
                </p>
              )}
            </div>

            <div className="space-y-3">
              {category.items.map((item) => {
                const isOpen = openId === item.id || Boolean(searchQuery.trim());
                const anchorId = `${idPrefix}${item.id}`;
                const buttonId = `${baseId}-question-${item.id}`;
                const panelId = `${baseId}-answer-${item.id}`;

                return (
                  <div
                    key={item.id}
                    id={anchorId}
                    className={`scroll-mt-24 rounded-2xl border transition-colors ${
                      openId === item.id
                        ? isDark
                          ? "border-purple-500/40 bg-purple-500/[0.06]"
                          : "border-purple-300 bg-purple-50/60 shadow-sm"
                        : isDark
                          ? "border-white/10 bg-white/[0.025]"
                          : "border-gray-200 bg-white shadow-sm"
                    }`}
                  >
                    <h4>
                      <button
                        ref={(element) => {
                          buttonRefs.current[item.id] = element;
                        }}
                        id={buttonId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => setOpenId(openId === item.id ? null : item.id)}
                        onKeyDown={(event) => handleKeyDown(event, item.id)}
                        className={`flex w-full items-center justify-between gap-4 rounded-2xl px-6 py-4 text-left text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 sm:text-base ${
                          isDark ? "hover:bg-white/[0.03]" : "hover:bg-gray-50"
                        }`}
                      >
                        <span>{item.question}</span>

                        <span
                          aria-hidden="true"
                          className={`shrink-0 text-xl text-purple-400 transition-transform ${
                            isOpen ? "rotate-45" : ""
                          }`}
                        >
                          +
                        </span>
                      </button>
                    </h4>

                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      hidden={!isOpen}
                      className={`px-6 pb-5 text-sm leading-6 ${
                        isDark ? "text-gray-300" : "text-gray-700"
                      }`}
                    >
                      <p>{item.answer}</p>

                      {item.links && item.links.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-3 pt-1">
                          {item.links.map((lnk) => {
                            const isExternal =
                              lnk.appHref.startsWith("http://") ||
                              lnk.appHref.startsWith("https://");
                            if (isExternal) {
                              return (
                                <a
                                  key={lnk.label}
                                  href={lnk.appHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-semibold text-purple-400 underline underline-offset-2 hover:text-purple-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
                                >
                                  {lnk.label} ↗
                                </a>
                              );
                            }
                            return (
                              <Link
                                key={lnk.label}
                                href={lnk.appHref}
                                className="text-xs font-semibold text-purple-400 underline underline-offset-2 hover:text-purple-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
                              >
                                {lnk.label} →
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
