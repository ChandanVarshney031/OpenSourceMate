import type { Meta, StoryObj } from "@storybook/react";
import SkillProficiencyBadge from "../components/SkillProficiencyBadge";

const meta: Meta<typeof SkillProficiencyBadge> = {
  title: "Components/SkillProficiencyBadge",
  component: SkillProficiencyBadge,
  tags: ["autodocs"],
  argTypes: {
    theme: {
      control: "radio",
      options: ["dark", "light"],
    },
    level: {
      control: "select",
      options: ["Learning", "Comfortable", "Strong", "Expert", "Proficient"],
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
    reason: "Consistent multi-year contributions across core repos",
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
