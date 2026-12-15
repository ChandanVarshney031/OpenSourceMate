import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import IssueCard from "../components/IssueCard";
import type { IssueRecommendation, SimilarIssuesResponse } from "../types/api";
import { setCachedResponsiveness, determineResponsiveness } from "../utils/repoResponsiveness";
import { setCachedFriendlinessScore, calculateFriendlinessScore } from "../utils/repoFriendliness";

describe("IssueCard Component", () => {
  beforeAll(() => {
    setCachedResponsiveness(
      "octocat/hello-world",
      determineResponsiveness({
        repository: "octocat/hello-world",
        medianResponseHours: 12.0,
        sampleCount: 5,
      })
    );
    setCachedFriendlinessScore(
      "octocat/hello-world",
      calculateFriendlinessScore("octocat/hello-world", {
        hasContributing: true,
        hasCodeOfConduct: true,
        hasIssueTemplates: true,
        readmeLength: 3000,
        recentMergedPrs: 10,
      })
    );
  });
  const sampleIssue: IssueRecommendation = {
    id: 42,
    title: "Implement automatic retry for network errors in API client",
    repository: "octocat/hello-world",
    url: "https://github.com/octocat/hello-world/issues/42",
    state: "open",
    labels: ["good first issue", "enhancement", "typescript"],
    comments: 5,
    created_at: "2026-10-01T12:00:00Z",
    updated_at: "2026-10-05T15:00:00Z",
    language: "TypeScript",
    match_score: 88,
    match_reasons: ["Matched skill: TypeScript", "Repository matches recent contributions"],
    explanation: "This issue fits your experience with client-side error handling.",
    difficulty: "Beginner",
  };

  it("renders issue title, repository name, language, and comments count", () => {
    render(<IssueCard issue={sampleIssue} theme="dark" />);

    expect(screen.getByText("octocat/hello-world")).toBeInTheDocument();
    expect(
      screen.getByText("Implement automatic retry for network errors in API client")
    ).toBeInTheDocument();
    expect(screen.getByText("TypeScript")).toBeInTheDocument();
    expect(screen.getByText("5 comments")).toBeInTheDocument();
  });

  it("displays the difficulty badge correctly", () => {
    render(<IssueCard issue={sampleIssue} theme="dark" />);

    const diffBadge = screen.getByTestId("difficulty-badge");
    expect(diffBadge).toBeInTheDocument();
    expect(diffBadge).toHaveTextContent("Beginner");
  });

  it("infers difficulty when not explicitly provided", () => {
    const issueWithoutDiff: IssueRecommendation = {
      ...sampleIssue,
      difficulty: undefined,
      labels: ["performance", "core"],
    };

    render(<IssueCard issue={issueWithoutDiff} theme="dark" />);

    const diffBadge = screen.getByTestId("difficulty-badge");
    expect(diffBadge).toHaveTextContent("Advanced");
  });

  it("displays match score and match reasons", () => {
    render(<IssueCard issue={sampleIssue} theme="dark" />);

    const scoreBadge = screen.getByTestId("match-score-badge");
    expect(scoreBadge).toHaveTextContent("88%");

    expect(screen.getByText("Matched skill: TypeScript")).toBeInTheDocument();
    expect(screen.getByText("Repository matches recent contributions")).toBeInTheDocument();
  });

  it("displays the demo data badge when isMock is true", () => {
    render(<IssueCard issue={sampleIssue} isMock={true} />);

    const demoBadge = screen.getByTestId("demo-data-badge");
    expect(demoBadge).toBeInTheDocument();
    expect(demoBadge).toHaveTextContent("Demo Data");
  });

  it("hides the demo data badge when isMock is false", () => {
    render(<IssueCard issue={{ ...sampleIssue, is_mock: false }} isMock={false} />);

    expect(screen.queryByTestId("demo-data-badge")).not.toBeInTheDocument();
  });

  it("renders accessible GitHub link with proper aria-label and target blank", () => {
    render(<IssueCard issue={sampleIssue} />);

    const link = screen.getByRole("link", {
      name: /Open issue "Implement automatic retry for network errors in API client" on GitHub in a new tab/i,
    });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "https://github.com/octocat/hello-world/issues/42");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("pre-fills wrong-match feedback with only public recommendation details", () => {
    const issue = {
      ...sampleIssue,
      url: "https://github.com/octocat/hello-world/issues/42?tab=comments&sort=asc",
      match_score: 87.6,
    };
    render(<IssueCard issue={issue} username="octo cat" />);

    const link = screen.getByRole("link", {
      name: /Report wrong match for .* on GitHub in a new tab/i,
    });
    const url = new URL(link.getAttribute("href")!);
    expect(url.origin + url.pathname).toBe("https://github.com/Muskankr/OpenSourceMate/issues/new");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      template: "wrong_match.yml",
      username: "octo cat",
      issue_url: issue.url,
      match_score: "88",
    });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders Learning Mode badge and tailored explanation for learning issues", () => {
    const learningIssue: IssueRecommendation = {
      ...sampleIssue,
      is_learning_mode: true,
      learning_skill: "Rust",
      explanation:
        "Picked for Learning Mode: beginner-friendly starter issue to help you learn and grow into Rust.",
    };

    render(<IssueCard issue={learningIssue} theme="dark" />);

    const learningBadge = screen.getByTestId("learning-mode-badge");
    expect(learningBadge).toBeInTheDocument();
    expect(learningBadge).toHaveTextContent("Learning: Rust");

    expect(screen.getByText("Why this is recommended for you (Learning Mode)")).toBeInTheDocument();
    expect(
      screen.getByText(/beginner-friendly starter issue to help you learn and grow into Rust/i)
    ).toBeInTheDocument();
  });

  it("renders repository friendliness badge with score and tier", () => {
    render(<IssueCard issue={sampleIssue} theme="dark" />);

    const friendlinessBadge = screen.getByTestId("friendliness-badge");
    expect(friendlinessBadge).toBeInTheDocument();
    expect(friendlinessBadge).toHaveTextContent("100 Very Welcoming");
  });

  describe("Save Button (Issue #419)", () => {
    beforeEach(() => {
      localStorage.clear();
    });

    it("renders Save button and toggles between Save and Saved on click", () => {
      render(<IssueCard issue={sampleIssue} theme="dark" />);

      const saveBtn = screen.getByTestId("save-issue-button");
      expect(saveBtn).toBeInTheDocument();
      expect(screen.getByTestId("save-button-label")).toHaveTextContent("Save");

      // Click to save
      fireEvent.click(saveBtn);
      expect(screen.getByTestId("save-button-label")).toHaveTextContent("Saved");

      // Click again to unsave
      fireEvent.click(saveBtn);
      expect(screen.getByTestId("save-button-label")).toHaveTextContent("Save");
    });

    it("calls onToggleSave callback when provided", () => {
      const handleToggle = jest.fn();
      render(<IssueCard issue={sampleIssue} isSaved={false} onToggleSave={handleToggle} />);

      const saveBtn = screen.getByTestId("save-issue-button");
      fireEvent.click(saveBtn);
      expect(handleToggle).toHaveBeenCalledTimes(1);
    });

    it("displays 'Saved' when isSaved prop is true", () => {
      render(<IssueCard issue={sampleIssue} isSaved={true} />);
      expect(screen.getByTestId("save-button-label")).toHaveTextContent("Saved");
    });
  });

  it("renders View details button when onSelect is provided and calls it on click", () => {
    const handleSelect = jest.fn();
    render(<IssueCard issue={sampleIssue} onSelect={handleSelect} theme="dark" />);

    const viewDetailsBtn = screen.getByTestId("view-details-button");
    expect(viewDetailsBtn).toBeInTheDocument();
    expect(viewDetailsBtn).toHaveTextContent("View details");

    viewDetailsBtn.click();
    expect(handleSelect).toHaveBeenCalledTimes(1);
    expect(handleSelect).toHaveBeenCalledWith(sampleIssue);
  });

  it("fetches and renders similar open issues with shared traits when More like this is clicked (#519)", async () => {
    const similarResponse: SimilarIssuesResponse = {
      source_issue_id: 42,
      limit: 5,
      total: 1,
      cached: true,
      similar_issues: [
        {
          id: 99,
          title: "Improve documentation for retry backoff",
          repository: "octocat/api-client",
          url: "https://github.com/octocat/api-client/issues/99",
          state: "open",
          labels: ["docs", "good first issue"],
          comments: 1,
          created_at: "2026-10-02T10:00:00Z",
          updated_at: "2026-10-04T10:00:00Z",
          language: "TypeScript",
          similarity_score: 75,
          shared_traits: ["same language (TypeScript)", "label: docs"],
          shared_traits_summary: "same language (TypeScript) and label: docs",
        },
      ],
    };

    const handleFindSimilar = jest.fn().mockResolvedValue(similarResponse);
    render(<IssueCard issue={sampleIssue} onFindSimilar={handleFindSimilar} theme="dark" />);

    const moreBtn = screen.getByTestId("more-like-this-button");
    expect(moreBtn).toHaveTextContent("More like this");
    fireEvent.click(moreBtn);

    await waitFor(() => {
      expect(handleFindSimilar).toHaveBeenCalledWith(sampleIssue);
    });

    const panel = await screen.findByTestId("similar-issues-panel");
    expect(panel).toBeInTheDocument();
    expect(screen.getByText("Improve documentation for retry backoff")).toBeInTheDocument();
    expect(screen.getByTestId("similar-issue-traits")).toHaveTextContent(
      "Shared traits: same language (TypeScript) and label: docs"
    );

    // Toggling closed and open reuses component-cached response without extra requests
    fireEvent.click(moreBtn);
    expect(screen.queryByTestId("similar-issues-panel")).not.toBeInTheDocument();
    fireEvent.click(moreBtn);
    expect(screen.getByTestId("similar-issues-panel")).toBeInTheDocument();
    expect(handleFindSimilar).toHaveBeenCalledTimes(1);
  });

  it("shows a friendly error message if More like this request fails (#519)", async () => {
    const failingSimilar = jest.fn().mockRejectedValue(new Error("Network failure"));
    render(<IssueCard issue={sampleIssue} onFindSimilar={failingSimilar} theme="light" />);

    fireEvent.click(screen.getByTestId("more-like-this-button"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Unable to load similar issues right now/i);
  });

  it("renders Clarity badge for Clear, OK, and empty/Vague issue bodies with signal tooltip (#520)", () => {
    const clearIssue: IssueRecommendation = {
      ...sampleIssue,
      body: [
        "### Steps to reproduce",
        "1. Open `frontend/components/IssueCard.tsx`.",
        "### Expected behaviour",
        "Render badge cleanly as noted in [contributing docs](https://example.org/docs/guide).",
        "- [ ] Verify tooltip output",
      ].join("\n"),
    };

    const { rerender } = render(<IssueCard issue={clearIssue} theme="dark" />);
    const clarityBadge = screen.getByTestId("issue-clarity-badge");
    const clarityTooltip = screen.getByTestId("issue-clarity-tooltip");

    expect(clarityBadge).toHaveTextContent("Clarity: Clear");
    expect(clarityBadge.getAttribute("title")).toContain("Steps to reproduce");
    expect(clarityTooltip).toHaveAttribute("role", "tooltip");
    expect(clarityTooltip).toHaveTextContent(/Checklists/i);
    expect(clarityTooltip).toHaveTextContent(/Steps to reproduce/i);

    const okIssue: IssueRecommendation = {
      ...sampleIssue,
      body:
        "Please update frontend/components/IssueCard.tsx to improve badge contrast in light mode. " +
        "Expected behaviour: maintain WCAG contrast ratio across themes.",
    };
    rerender(<IssueCard issue={okIssue} theme="light" />);
    expect(screen.getByTestId("issue-clarity-badge")).toHaveTextContent("Clarity: OK");

    const emptyBodyIssue: IssueRecommendation = {
      ...sampleIssue,
      body: undefined,
    };
    rerender(<IssueCard issue={emptyBodyIssue} theme="dark" />);
    expect(screen.getByTestId("issue-clarity-badge")).toHaveTextContent("Clarity: Vague");
    expect(screen.getByTestId("issue-clarity-tooltip")).toHaveTextContent(
      /No clarity signals detected/i
    );
  });
});
