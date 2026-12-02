import type { Meta, StoryObj } from "@storybook/react";
import SkillChart from "../components/SkillChart";

const sampleSkills = [
  { name: "TypeScript", repository_count: 12, percentage: 48 },
  { name: "Python", repository_count: 8, percentage: 32 },
  { name: "Rust", repository_count: 3, percentage: 12 },
  { name: "Go", repository_count: 2, percentage: 8 },
];

const meta: Meta<typeof SkillChart> = {
  title: "Components/SkillChart",
  component: SkillChart,
  tags: ["autodocs"],
  argTypes: {
    theme: {
      control: "radio",
      options: ["dark", "light"],
    },
    initialType: {
      control: "radio",
      options: ["donut", "bar"],
    },
  },
};

export default meta;
type Story = StoryObj<typeof SkillChart>;

export const DonutDark: Story = {
  args: {
    theme: "dark",
    skills: sampleSkills,
    totalRepositories: 25,
    initialType: "donut",
  },
};

export const DonutLight: Story = {
  args: {
    theme: "light",
    skills: sampleSkills,
    totalRepositories: 25,
    initialType: "donut",
  },
};

export const BarDark: Story = {
  args: {
    theme: "dark",
    skills: sampleSkills,
    totalRepositories: 25,
    initialType: "bar",
  },
};

export const BarLight: Story = {
  args: {
    theme: "light",
    skills: sampleSkills,
    totalRepositories: 25,
    initialType: "bar",
  },
};
