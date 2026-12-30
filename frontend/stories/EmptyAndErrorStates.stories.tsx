import type { Meta, StoryObj } from "@storybook/react";
import React from "react";
import ServiceUnavailableBanner from "../components/ServiceUnavailableBanner";

interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: string;
  theme?: "dark" | "light";
}

function EmptyStateDemo({
  title = "No Matching Issues Found",
  description = "No open issues currently match the selected technology filters. Try adjusting your search query or selecting other skills.",
  icon = "🔍",
  theme = "dark",
}: EmptyStateProps) {
  const isDark = theme === "dark";

  return (
    <div
      role="status"
      aria-label={title}
      className={`rounded-2xl border border-dashed p-10 text-center ${
        isDark ? "border-white/10 bg-white/[0.02]" : "border-gray-300 bg-gray-50/50"
      }`}
    >
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-xl" aria-hidden="true">
        {icon}
      </div>
      <h4 className={`text-base font-semibold ${isDark ? "text-gray-200" : "text-gray-800"}`}>
        {title}
      </h4>
      <p className={`mt-1.5 text-xs max-w-md mx-auto ${isDark ? "text-gray-400" : "text-gray-600"}`}>
        {description}
      </p>
    </div>
  );
}

interface ErrorBannerProps {
  message?: string;
  theme?: "dark" | "light";
}

function ErrorBannerDemo({
  message = "GitHub user 'nonexistent-user' not found. Please verify the handle and try again.",
  theme = "dark",
}: ErrorBannerProps) {
  const isDark = theme === "dark";

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-medium ${
        isDark ? "text-red-300" : "text-red-700"
      }`}
    >
      <span aria-hidden="true">⚠️</span>
      <span>{message}</span>
    </div>
  );
}

const meta: Meta = {
  title: "States/EmptyAndErrorStates",
  tags: ["autodocs"],
};

export default meta;

export const NoIssuesEmptyDark: StoryObj<typeof EmptyStateDemo> = {
  render: (args) => <EmptyStateDemo {...args} />,
  args: {
    title: "No Matching Issues Found",
    description: "No open issues currently match the selected technology filters. Try adjusting your search query or selecting other skills.",
    icon: "🔍",
    theme: "dark",
  },
};

export const NoIssuesEmptyLight: StoryObj<typeof EmptyStateDemo> = {
  render: (args) => <EmptyStateDemo {...args} />,
  args: {
    title: "No Matching Issues Found",
    description: "No open issues currently match the selected technology filters. Try adjusting your search query or selecting other skills.",
    icon: "🔍",
    theme: "light",
  },
};

export const UserNotFoundErrorDark: StoryObj<typeof ErrorBannerDemo> = {
  render: (args) => <ErrorBannerDemo {...args} />,
  args: {
    message: "GitHub user 'nonexistent-user' not found. Please verify the handle and try again.",
    theme: "dark",
  },
};

export const UserNotFoundErrorLight: StoryObj<typeof ErrorBannerDemo> = {
  render: (args) => <ErrorBannerDemo {...args} />,
  args: {
    message: "GitHub user 'nonexistent-user' not found. Please verify the handle and try again.",
    theme: "light",
  },
};

export const ServiceDegradedBanner: StoryObj<typeof ServiceUnavailableBanner> = {
  render: (args) => <ServiceUnavailableBanner {...args} />,
  args: {
    statusCode: 502,
    theme: "dark",
    message: "GitHub API is experiencing elevated latencies. Analysis may take longer than usual.",
  },
};
