import type { Meta, StoryObj } from "@storybook/react";
import SkillProficiencyBadge from "../components/SkillProficiencyBadge";

const meta: Meta<typeof SkillProficiencyBadge> = {
  title: "Components/SkillBadge",
  component: SkillProficiencyBadge,
  tags: ["autodocs"],
  argTypes: {
    theme: {
      control: "radio",
      options: ["dark", "light"],
      description: "Color scheme theme",
    },
    level: {
      control: "select",
      options: ["Learning", "Comfortable", "Strong", "Expert", "Proficient"],
      description: "Estimated proficiency level",
    },
    score: {
      control: { type: "range", min: 0, max: 10, step: 0.5 },
      description: "Proficiency score out of 10",
    },
    repositoryCount: {
      control: "number",
      description: "Number of repositories featuring this skill",
    },
    percentage: {
      control: { type: "range", min: 0, max: 100, step: 1 },
      description: "Share percentage of skill",
    },
    reason: {
      control: "text",
      description: "Tooltip calculation reason",
    },
  },
};

export default meta;
type Story = StoryObj<typeof SkillProficiencyBadge>;

export const ExpertDark: Story = {
  args: {
    theme: "dark",
    level: "Expert",
    score: 9.5,
    reason: "Consistent multi-year contributions across core repositories",
    repositoryCount: 15,
    percentage: 60,
  },
};

export const ComfortableLight: Story = {
  args: {
    theme: "light",
    level: "Comfortable",
    score: 7.0,
    reason: "Active usage across several public projects",
    repositoryCount: 6,
    percentage: 25,
  },
};

export const LearningDark: Story = {
  args: {
    theme: "dark",
    level: "Learning",
    score: 3.5,
    reason: "Initial commits and minor contributions detected",
    repositoryCount: 2,
    percentage: 10,
  },
};
