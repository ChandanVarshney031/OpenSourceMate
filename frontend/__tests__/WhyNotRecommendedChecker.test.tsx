import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import WhyNotRecommendedChecker from "../components/WhyNotRecommendedChecker";
import type { WhyNotRecommendedResponse } from "../types/api";
import { validateGitHubIssueOrRepoUrl } from "../utils/whyNotRecommended";

describe("validateGitHubIssueOrRepoUrl", () => {
  it("accepts valid github.com repository and issue URLs", () => {
    expect(validateGitHubIssueOrRepoUrl("https://github.com/octocat/hello-world/")).toEqual({
      isValid: true,
      normalizedUrl: "https://github.com/octocat/hello-world",
      kind: "repository",
      repository: "octocat/hello-world",
    });

    expect(
      validateGitHubIssueOrRepoUrl("https://www.github.com/vercel/next.js/issues/42")
    ).toEqual({
      isValid: true,
      normalizedUrl: "https://github.com/vercel/next.js/issues/42",
      kind: "issue",
      repository: "vercel/next.js",
      issueNumber: 42,
    });
  });

  it("rejects non-GitHub, malformed, profile, and pull request URLs with clear messages", () => {
    expect(validateGitHubIssueOrRepoUrl("")).toMatchObject({
      isValid: false,
      error: expect.stringMatching(/Please enter/i),
    });
    expect(validateGitHubIssueOrRepoUrl("https://gitlab.com/octocat/repo")).toMatchObject({
      isValid: false,
      error: expect.stringMatching(/github\.com/i),
    });
    expect(validateGitHubIssueOrRepoUrl("not-a-url")).toMatchObject({
      isValid: false,
      error: expect.stringMatching(/Invalid URL/i),
    });
    expect(validateGitHubIssueOrRepoUrl("https://github.com/octocat/repo/pull/9")).toMatchObject({
      isValid: false,
      error: expect.stringMatching(/Pull request URLs are not supported/i),
    });
    expect(validateGitHubIssueOrRepoUrl("https://github.com/torvalds")).toMatchObject({
      isValid: false,
      error: expect.stringMatching(/repository/i),
    });
  });
});

describe("WhyNotRecommendedChecker component", () => {
  it("rejects non-GitHub URL without calling the backend", () => {
    const onCheck = jest.fn();
    render(
      <WhyNotRecommendedChecker
        username="octocat"
        skills={["TypeScript"]}
        onCheckUrl={onCheck}
      />
    );

    fireEvent.click(screen.getByTestId("why-not-toggle-button"));
    fireEvent.change(screen.getByTestId("why-not-url-input"), {
      target: { value: "https://gitlab.com/org/repo/issues/1" },
    });
    fireEvent.click(screen.getByTestId("why-not-submit-button"));

    expect(screen.getByTestId("why-not-error")).toHaveTextContent(/Only github\.com/i);
    expect(onCheck).not.toHaveBeenCalled();
  });

  it("displays exclusion reasons for an excluded issue", async () => {
    const excludedResp: WhyNotRecommendedResponse = {
      status: "excluded",
      target_type: "issue",
      url: "https://github.com/acme/kernel/issues/502",
      repository: "acme/kernel",
      issue_title: "Rewrite kernel",
      summary: "Excluded by 2 filter rule(s).",
      exclusions: [
        { filter: "closed", message: "Issue state is 'closed'." },
        { filter: "assigned", message: "Issue already has an assignee." },
      ],
      score_breakdown: {
        total_score: 10,
        raw_score: 10,
        matched_skills: [],
        reasons: [],
        components: {
          language_points: 0,
          keyword_points: 0,
          good_first_issue_points: 0,
          help_wanted_points: 0,
          recency_points: 10,
          comments_points: 0,
        },
      },
      rank_position: null,
      total_compared: 5,
    };

    const onCheck = jest.fn().mockResolvedValue(excludedResp);
    render(
      <WhyNotRecommendedChecker
        username="octocat"
        skills={["Python"]}
        onCheckUrl={onCheck}
      />
    );

    fireEvent.click(screen.getByTestId("why-not-toggle-button"));
    fireEvent.change(screen.getByTestId("why-not-url-input"), {
      target: { value: "https://github.com/acme/kernel/issues/502" },
    });
    fireEvent.click(screen.getByTestId("why-not-submit-button"));

    expect(await screen.findByTestId("why-not-status-badge")).toHaveTextContent("Excluded");
    expect(screen.getByTestId("why-not-exclusions")).toHaveTextContent(/Issue state is 'closed'/i);
    expect(screen.getByTestId("why-not-exclusions")).toHaveTextContent(
      /already has an assignee/i
    );
  });

  it("displays rank position and itemized score breakdown for a ranked issue", async () => {
    const rankedResp: WhyNotRecommendedResponse = {
      status: "ranked",
      target_type: "issue",
      url: "https://github.com/acme/api/issues/501",
      repository: "acme/api",
      issue_title: "Add FastAPI retry",
      summary: "Eligible with 85% score (rank #2 of 15).",
      exclusions: [],
      score_breakdown: {
        total_score: 85,
        raw_score: 85,
        matched_skills: ["python"],
        reasons: ["Your profile includes Python."],
        components: {
          language_points: 40,
          keyword_points: 10,
          good_first_issue_points: 25,
          help_wanted_points: 0,
          recency_points: 10,
          comments_points: 0,
        },
      },
      rank_position: 2,
      total_compared: 15,
      cached: true,
    };

    const onCheck = jest.fn().mockResolvedValue(rankedResp);
    render(<WhyNotRecommendedChecker username="octocat" skills={["Python"]} onCheckUrl={onCheck} />);

    fireEvent.click(screen.getByTestId("why-not-toggle-button"));
    fireEvent.change(screen.getByTestId("why-not-url-input"), {
      target: { value: "https://github.com/acme/api/issues/501" },
    });
    fireEvent.click(screen.getByTestId("why-not-submit-button"));

    expect(await screen.findByTestId("why-not-status-badge")).toHaveTextContent("Rank #2 of 15");
    expect(screen.getByTestId("why-not-score-breakdown")).toHaveTextContent("Language: +40");
    expect(screen.getByTestId("why-not-score-breakdown")).toHaveTextContent("Good First Issue: +25");
    await waitFor(() => {
      expect(onCheck).toHaveBeenCalledTimes(1);
    });
  });

  it("displays Not found state cleanly for missing issues", async () => {
    const notFoundResp: WhyNotRecommendedResponse = {
      status: "not_found",
      target_type: "issue",
      url: "https://github.com/acme/missing/issues/999",
      repository: "acme/missing",
      summary: "Issue #999 in 'acme/missing' was not found on GitHub.",
      exclusions: [],
      score_breakdown: null,
      rank_position: null,
      total_compared: 0,
    };

    const onCheck = jest.fn().mockResolvedValue(notFoundResp);
    render(<WhyNotRecommendedChecker username="octocat" skills={["Python"]} onCheckUrl={onCheck} />);

    fireEvent.click(screen.getByTestId("why-not-toggle-button"));
    fireEvent.change(screen.getByTestId("why-not-url-input"), {
      target: { value: "https://github.com/acme/missing/issues/999" },
    });
    fireEvent.click(screen.getByTestId("why-not-submit-button"));

    expect(await screen.findByTestId("why-not-status-badge")).toHaveTextContent("Not found");
    expect(screen.getByTestId("why-not-result")).toHaveTextContent(/was not found on GitHub/i);
  });
});
