import type { Meta, StoryObj } from "@storybook/react";
import IssueCard from "../components/IssueCard";
import type { IssueRecommendation } from "../types/api";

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

const baseIssue: IssueRecommendation = {
  id: 101,
  title: "Docs: Fix typo in quickstart instructions and add setup examples",
  url: "https://github.com/org/repo/issues/101",
  repository: "org/repo",
  labels: ["good first issue", "documentation"],
  language: "Markdown",
  difficulty: "Beginner",
  match_score: 95,
  comments: 3,
  created_at: "2026-11-01T10:00:00Z",
  match_reasons: ["Matched documentation skill", "Beginner friendly label"],
};

export const BeginnerDark: Story = {
  args: {
    theme: "dark",
    issue: baseIssue,
    isMock: false,
    isHidden: false,
  },
};

export const BeginnerLight: Story = {
  args: {
    theme: "light",
    issue: baseIssue,
    isMock: false,
    isHidden: false,
  },
};

export const IntermediateDark: Story = {
  args: {
    theme: "dark",
    issue: {
      ...baseIssue,
      id: 102,
      title: "Improve async exception handling in worker pool and queue drain",
      labels: ["bug", "help wanted"],
      language: "Python",
      difficulty: "Intermediate",
      match_score: 82,
      comments: 7,
      match_reasons: ["Matches Python skill", "Active discussion"],
    },
    isMock: false,
    isHidden: false,
  },
};

export const AdvancedLight: Story = {
  args: {
    theme: "light",
    issue: {
      ...baseIssue,
      id: 103,
      title: "CLI: implement distributed consensus algorithm and peer discovery",
      labels: ["core", "architecture"],
      language: "Rust",
      difficulty: "Advanced",
      match_score: 68,
      comments: 15,
      match_reasons: ["Matches Systems Architecture"],
    },
    isMock: false,
    isHidden: false,
  },
};

export const HiddenIssueState: Story = {
  args: {
    theme: "dark",
    issue: baseIssue,
    isMock: false,
    isHidden: true,
  },
};
