import type { Meta, StoryObj } from "@storybook/react";
import React from "react";
import type { IssueDifficulty } from "../data/mockIssues";

interface DifficultyBadgeProps {
  difficulty: IssueDifficulty;
  theme?: "dark" | "light";
}

function DifficultyBadge({ difficulty, theme = "dark" }: DifficultyBadgeProps) {
  const isDark = theme === "dark";

  const getStyle = (diff: IssueDifficulty) => {
    switch (diff) {
      case "Beginner":
        return isDark
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-emerald-200 bg-emerald-50 text-emerald-800";
      case "Intermediate":
        return isDark
          ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
          : "border-blue-200 bg-blue-50 text-blue-800";
      case "Advanced":
        return isDark
          ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
          : "border-amber-200 bg-amber-50 text-amber-800";
    }
  };

  return (
    <span
      data-testid="difficulty-badge"
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${getStyle(
        difficulty
      )}`}
    >
      {difficulty}
    </span>
  );
}

const meta: Meta<typeof DifficultyBadge> = {
  title: "Components/DifficultyBadge",
  component: DifficultyBadge,
  tags: ["autodocs"],
  argTypes: {
    difficulty: {
      control: "select",
      options: ["Beginner", "Intermediate", "Advanced"],
      description: "Contribution difficulty rating",
    },
    theme: {
      control: "radio",
      options: ["dark", "light"],
      description: "Color scheme theme",
    },
  },
};

export default meta;
type Story = StoryObj<typeof DifficultyBadge>;

export const BeginnerDark: Story = {
  args: {
    difficulty: "Beginner",
    theme: "dark",
  },
};

export const BeginnerLight: Story = {
  args: {
    difficulty: "Beginner",
    theme: "light",
  },
};

export const IntermediateDark: Story = {
  args: {
    difficulty: "Intermediate",
    theme: "dark",
  },
};

export const IntermediateLight: Story = {
  args: {
    difficulty: "Intermediate",
    theme: "light",
  },
};

export const AdvancedDark: Story = {
  args: {
    difficulty: "Advanced",
    theme: "dark",
  },
};

export const AdvancedLight: Story = {
  args: {
    difficulty: "Advanced",
    theme: "light",
  },
};
