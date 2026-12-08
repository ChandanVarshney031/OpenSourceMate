import type { Meta, StoryObj } from "@storybook/react";
import IssueCard from "../components/IssueCard";
import type { IssueRecommendation } from "../types/api";

const sampleIssue: IssueRecommendation = {
  id: 48501,
  title: "Add visual regression tests for issue cards, skill badges and charts",
  url: "https://github.com/Muskankr/OpenSourceMate/issues/485",
  repository: "Muskankr/OpenSourceMate",
  labels: ["good first issue", "frontend", "testing"],
  language: "TypeScript",
  difficulty: "Beginner",
  match_score: 95,
  comments: 4,
  created_at: "2026-11-26T12:00:00Z",
  match_reasons: [
    "Matched top skill: TypeScript",
    "Beginner friendly open-source issue",
  ],
};

const meta: Meta<typeof IssueCard> = {
  title: "Components/IssueCard",
  component: IssueCard,
  tags: ["autodocs"],
  argTypes: {
    theme: {
      control: "radio",
      options: ["dark", "light"],
      description: "Color scheme theme",
    },
    isMock: {
      control: "boolean",
      description: "Whether to display the mock/demo badge",
    },
    isHidden: {
      control: "boolean",
      description: "Whether the issue has been marked as hidden",
    },
  },
};

export default meta;
type Story = StoryObj<typeof IssueCard>;

export const BeginnerDark: Story = {
  args: {
    theme: "dark",
    issue: sampleIssue,
  },
};

export const BeginnerLight: Story = {
  args: {
    theme: "light",
    issue: sampleIssue,
  },
};

export const IntermediateDark: Story = {
  args: {
    theme: "dark",
    issue: {
      ...sampleIssue,
      id: 48502,
      title: "Optimize async streaming pipeline for database synchronization",
      language: "Python",
      difficulty: "Intermediate",
      match_score: 82,
      comments: 11,
      match_reasons: ["Matched proficiency in Python"],
    },
  },
};

export const IntermediateLight: Story = {
  args: {
    theme: "light",
    issue: {
      ...sampleIssue,
      id: 48502,
      title: "Optimize async streaming pipeline for database synchronization",
      language: "Python",
      difficulty: "Intermediate",
      match_score: 82,
      comments: 11,
      match_reasons: ["Matched proficiency in Python"],
    },
  },
};

export const AdvancedDark: Story = {
  args: {
    theme: "dark",
    issue: {
      ...sampleIssue,
      id: 48503,
      title: "Design distributed consensus state-machine engine",
      language: "Rust",
      difficulty: "Advanced",
      match_score: 70,
      comments: 24,
      match_reasons: ["Matched systems programming interests"],
    },
  },
};

export const AdvancedLight: Story = {
  args: {
    theme: "light",
    issue: {
      ...sampleIssue,
      id: 48503,
      title: "Design distributed consensus state-machine engine",
      language: "Rust",
      difficulty: "Advanced",
      match_score: 70,
      comments: 24,
      match_reasons: ["Matched systems programming interests"],
    },
  },
};

export const HiddenIssueState: Story = {
  args: {
    theme: "dark",
    issue: sampleIssue,
    isMock: false,
    isHidden: true,
  },
};
