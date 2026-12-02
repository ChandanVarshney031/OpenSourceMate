/**
 * Unit & Component tests verifying ExternalContributions component (Issue #192).
 */

import { render, screen } from "@testing-library/react";
import ExternalContributions, { type ExternalPrHistory } from "../components/ExternalContributions";

describe("ExternalContributions Component (Issues #192, #436)", () => {
  it("renders encouraging zero-state with Newcomer label when total_merged_prs is 0", () => {
    const zeroData: ExternalPrHistory = {
      username: "beginner",
      total_merged_prs: 0,
      repositories_count: 0,
      top_repositories: [],
      recent_prs: [],
      first_contribution_date: null,
      contributor_tier: "newcomer",
    };

    render(<ExternalContributions data={zeroData} />);
    expect(screen.getByText("Open-Source Contributions")).toBeInTheDocument();
    expect(screen.getByText("0 Merged PRs")).toBeInTheDocument();
    expect(screen.getByTestId("contributor-tier-badge")).toHaveTextContent(/Newcomer/i);
    expect(screen.getByText(/first open-source contribution/i)).toBeInTheDocument();
  });

  it("renders Experienced Contributor tier, first contribution date, and repository counts", () => {
    const activeData: ExternalPrHistory = {
      username: "octocat",
      total_merged_prs: 15,
      repositories_count: 2,
      top_repositories: [
        { repository: "facebook/react", count: 10 },
        { repository: "vercel/next.js", count: 5 },
      ],
      recent_prs: [],
      first_contribution_date: "2023-01-15T10:00:00Z",
      contributor_tier: "experienced",
    };

    render(<ExternalContributions data={activeData} />);
    expect(screen.getByText("External Open-Source Impact")).toBeInTheDocument();
    expect(screen.getByTestId("contributor-tier-badge")).toHaveTextContent(/Experienced Contributor/i);
    expect(screen.getByTestId("merged-prs-count")).toHaveTextContent("15");
    expect(screen.getByTestId("repositories-contributed-count")).toHaveTextContent("2");
    expect(screen.getByText(/First contribution:/i)).toBeInTheDocument();
    expect(screen.getByText(/facebook\/react/i)).toBeInTheDocument();
    expect(screen.getByText(/vercel\/next.js/i)).toBeInTheDocument();
  });

  it("renders animated skeleton during loading state", () => {
    const { container } = render(<ExternalContributions data={null} loading={true} />);
    expect(container.firstChild).toHaveClass("animate-pulse");
  });
});
