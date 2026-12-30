"use client";

import { EXAMPLE_PROFILES, type ExampleProfile } from "../data/exampleProfiles";
import { useI18n } from "../utils/i18n";

export interface ExampleProfilesRowProps {
  examples?: readonly ExampleProfile[];
  disabled?: boolean;
  activeUsername?: string | null;
  theme?: "dark" | "light";
  onSelect: (username: string) => void;
}

export default function ExampleProfilesRow({
  examples = EXAMPLE_PROFILES,
  disabled = false,
  activeUsername = null,
  theme = "dark",
  onSelect,
}: ExampleProfilesRowProps) {
  const { t } = useI18n();

  if (!examples || examples.length === 0) {
    return null;
  }

  const normalizedActive = activeUsername?.trim().toLowerCase() ?? "";

  return (
    <div
      className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs"
      role="group"
      aria-label={t("hero.tryExampleGroup", "Try an example public GitHub profile")}
      data-testid="example-profiles-row"
    >
      <span className={theme === "dark" ? "text-gray-400" : "text-gray-600"}>
        {t("hero.tryExample", "Try an example:")}
      </span>

      {examples.map((example) => {
        const isActive =
          normalizedActive !== "" && normalizedActive === example.username.toLowerCase();

        return (
          <button
            key={example.username}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(example.username)}
            title={example.description}
            aria-label={`Analyze public ${example.kind} profile @${example.username} (${example.label}): ${example.description}`}
            aria-pressed={isActive}
            data-testid={`example-profile-${example.username}`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
              isActive
                ? theme === "dark"
                  ? "border-purple-400/60 bg-purple-500/20 text-purple-200"
                  : "border-purple-500 bg-purple-50 text-purple-800"
                : theme === "dark"
                  ? "border-white/15 bg-white/5 text-gray-200 hover:border-purple-400/40 hover:bg-white/10 hover:text-white"
                  : "border-gray-300 bg-white text-gray-800 hover:border-purple-400 hover:bg-purple-50 hover:text-black"
            }`}
          >
            <span>@{example.username}</span>
            {example.kind === "organization" && (
              <span
                className={`rounded px-1 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  theme === "dark"
                    ? "bg-white/10 text-gray-300"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                org
              </span>
            )}
          </button>
        );
      })}

      <p
        className={`basis-full text-center text-[11px] ${
          theme === "dark" ? "text-gray-500" : "text-gray-600"
        }`}
        data-testid="example-profiles-disclosure"
      >
        {t(
          "hero.exampleProfilesPublicNotice",
          "Examples use public GitHub profiles. Choose one to run the same analysis as a manual search."
        )}
      </p>
    </div>
  );
}
