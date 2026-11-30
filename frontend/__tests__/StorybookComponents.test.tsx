import React from "react";
import { render, screen } from "@testing-library/react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import ServiceUnavailableBanner from "../components/ServiceUnavailableBanner";
import ThemeToggle from "../components/ThemeToggle";
import IssueCard from "../components/IssueCard";
import SkillProficiencyBadge from "../components/SkillProficiencyBadge";

describe("Storybook Component Suite Integrity (Issue #203, #486)", () => {
  it("exports and initializes core UI primitive components properly", () => {
    render(
      <Card data-testid="test-card">
        <Badge variant="primary">Badge</Badge>
        <Button variant="primary">Click</Button>
        <ThemeToggle theme="dark" />
        <ServiceUnavailableBanner />
      </Card>
    );

    expect(screen.getByTestId("test-card")).toBeInTheDocument();
    expect(screen.getByText("Badge")).toBeInTheDocument();
    expect(screen.getByText("Click")).toBeInTheDocument();
    expect(screen.getByRole("switch")).toBeInTheDocument();
  });

  it("exports and renders isolated storybook components (IssueCard, SkillBadge)", () => {
    const mockIssue = {
      id: 999,
      title: "Isolated Storybook Issue Title",
      url: "https://github.com/example/repo/issues/999",
      repository: "example/repo",
      labels: ["good first issue"],
      language: "TypeScript",
      difficulty: "Beginner" as const,
      match_score: 90,
    };

    render(
      <div>
        <IssueCard issue={mockIssue} theme="dark" />
        <SkillProficiencyBadge level="Expert" score={9.0} theme="dark" />
      </div>
    );

    expect(screen.getByText("Isolated Storybook Issue Title")).toBeInTheDocument();
    expect(screen.getByText("Beginner")).toBeInTheDocument();
    expect(screen.getByText("Expert")).toBeInTheDocument();
  });
});

