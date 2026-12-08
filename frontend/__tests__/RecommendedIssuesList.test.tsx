import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import RecommendedIssuesList from "../components/RecommendedIssuesList";
import { MOCK_RECOMMENDED_ISSUES } from "../data/mockIssues";

describe("RecommendedIssuesList Component", () => {
  beforeEach(() => window.localStorage.clear());

  it("renders a list of recommended issues with header and issue count", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

    expect(screen.getByText("Recommended open-source issues")).toBeInTheDocument();
    expect(
      screen.getByText(
        `Showing ${MOCK_RECOMMENDED_ISSUES.length} of ${MOCK_RECOMMENDED_ISSUES.length} issues`
      )
    ).toBeInTheDocument();

    // Verify first issue title
    expect(screen.getByText(MOCK_RECOMMENDED_ISSUES[0].title)).toBeInTheDocument();
  });

  it("provides a distinct pre-filled feedback link for every recommendation", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} username="octocat" />);

    const links = screen.getAllByRole("link", { name: /Report wrong match for/i });
    expect(links).toHaveLength(MOCK_RECOMMENDED_ISSUES.length);
    links.forEach((link, index) => {
      const params = new URL(link.getAttribute("href")!).searchParams;
      expect(params.get("username")).toBe("octocat");
      expect(params.get("issue_url")).toBe(MOCK_RECOMMENDED_ISSUES[index].url);
      expect(params.get("match_score")).toBe(
        String(
          Math.round(
            MOCK_RECOMMENDED_ISSUES[index].match_score ?? MOCK_RECOMMENDED_ISSUES[index].score ?? 0
          )
        )
      );
    });
  });

  it("hides a recommendation, keeps it hidden after remount, and restores it", () => {
    const issues = MOCK_RECOMMENDED_ISSUES.slice(0, 2);
    const { unmount } = render(<RecommendedIssuesList issues={issues} username="octocat" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Not interested" })[0]);
    expect(screen.queryByText(issues[0].title)).not.toBeInTheDocument();
    expect(screen.getByText(issues[1].title)).toBeInTheDocument();

    unmount();
    render(<RecommendedIssuesList issues={issues} username="octocat" />);
    expect(screen.queryByText(issues[0].title)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show hidden (1)" }));
    expect(screen.getByText(issues[0].title)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.queryByRole("button", { name: "Show hidden (1)" })).not.toBeInTheDocument();
    expect(screen.getByText(issues[0].title)).toBeInTheDocument();
    const feedbackLinks = screen.getAllByRole("link", { name: /Report wrong match for/i });
    expect(feedbackLinks).toHaveLength(issues.length);
    expect(new URL(feedbackLinks[0].getAttribute("href")!).searchParams.get("username")).toBe(
      "octocat"
    );
  });

  it("shows demo data / coming soon banner when isMock is true", () => {
    render(
      <RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} isMock={true} username="octocat" />
    );

    expect(screen.getByTestId("coming-soon-banner-badge")).toHaveTextContent(
      "Demo Data • Coming Soon"
    );
    expect(screen.getByText("Live matching service is currently in preview")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Displaying realistic open-source issues matched to @octocat's technical skill set/i
      )
    ).toBeInTheDocument();
  });

  it("filters issues by difficulty dropdown", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

    const diffSelect = screen.getByLabelText(/Filter issues by difficulty/i);
    fireEvent.change(diffSelect, { target: { value: "beginner" } });

    // Should only show beginner issues
    const beginnerBadges = screen.getAllByTestId("difficulty-badge");
    expect(beginnerBadges.length).toBeGreaterThan(0);
    beginnerBadges.forEach((badge) => {
      expect(badge).toHaveTextContent("Beginner");
    });
  });

  it("filters issues by language dropdown", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

    const langSelect = screen.getByLabelText(/Filter issues by programming language/i);
    fireEvent.change(langSelect, { target: { value: "Python" } });

    expect(screen.getByText("tiangolo/fastapi")).toBeInTheDocument();
    expect(screen.queryByText("vercel/next.js")).not.toBeInTheDocument();
  });

  it("filters issues by search query in title or repository", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

    const searchInput = screen.getByLabelText(/Filter issues by title, repository, or labels/i);
    fireEvent.change(searchInput, { target: { value: "ripgrep" } });

    expect(screen.getByText("BurntSushi/ripgrep")).toBeInTheDocument();
    expect(screen.queryByText("vercel/next.js")).not.toBeInTheDocument();
  });

  it("renders filter empty state when no issues match filter and allows reset", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

    const searchInput = screen.getByLabelText(/Filter issues by title, repository, or labels/i);
    fireEvent.change(searchInput, { target: { value: "nonexistent-query-string-xyz" } });

    expect(screen.getByTestId("filter-empty-state")).toBeInTheDocument();
    expect(screen.getByText("No issues match your filters")).toBeInTheDocument();

    // Click reset button
    const resetBtn = screen.getByRole("button", { name: /clear filters|reset filters/i });
    fireEvent.click(resetBtn);

    // List is restored
    expect(screen.queryByTestId("filter-empty-state")).not.toBeInTheDocument();
    expect(screen.getByText(MOCK_RECOMMENDED_ISSUES[0].title)).toBeInTheDocument();
  });

  it("renders overall empty state when issues array is empty", () => {
    render(<RecommendedIssuesList issues={[]} />);

    expect(screen.getByTestId("no-issues-empty-state")).toBeInTheDocument();
    expect(screen.getByText("No issues found")).toBeInTheDocument();
  });

  it("renders export button and opens menu with Markdown and CSV options", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

    const exportBtn = screen.getByRole("button", {
      name: /export recommended issues as csv or markdown/i,
    });
    expect(exportBtn).toBeInTheDocument();

    fireEvent.click(exportBtn);

    expect(screen.getByRole("menu", { name: /export issues formats/i })).toBeInTheDocument();
    expect(screen.getByText("CSV Spreadsheet")).toBeInTheDocument();
    expect(screen.getByText("Markdown Report")).toBeInTheDocument();
  });

  it("respects active filters when exporting visible recommendations", () => {
    const onExportMock = jest.fn();
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} onExport={onExportMock} />);

    // Apply filter: Python language
    const langSelect = screen.getByLabelText(/Filter issues by programming language/i);
    fireEvent.change(langSelect, { target: { value: "Python" } });

    // Click Export button
    const exportBtn = screen.getByRole("button", {
      name: /export recommended issues as csv or markdown/i,
    });
    fireEvent.click(exportBtn);

    // Select CSV format
    const csvOption = screen.getByRole("menuitem", {
      name: /csv spreadsheet \.csv/i,
    });
    fireEvent.click(csvOption);

    expect(onExportMock).toHaveBeenCalledTimes(1);
    const [format, exportedIssues] = onExportMock.mock.calls[0];
    expect(format).toBe("csv");
    expect(exportedIssues.length).toBeGreaterThan(0);
    // Every exported issue must have language Python (active filter respected)
    exportedIssues.forEach((issue: any) => {
      expect(issue.language).toBe("Python");
    });
  });

  it("disables export button when filters produce zero matching issues", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

    const searchInput = screen.getByLabelText(/Filter issues by title or repository/i);
    fireEvent.change(searchInput, { target: { value: "nonexistent-query-string-xyz" } });

    const exportBtn = screen.getByRole("button", {
      name: /export recommended issues as csv or markdown/i,
    });
    expect(exportBtn).toBeDisabled();
  });

  it("opens the IssueDetailDrawer when View details is clicked and closes on Escape", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

    // Initially no drawer dialog is open
    expect(screen.queryByRole("dialog")).toBeNull();

    // Click "View details" on the first issue
    const viewDetailsButtons = screen.getAllByTestId("view-details-button");
    expect(viewDetailsButtons.length).toBeGreaterThan(0);
    fireEvent.click(viewDetailsButtons[0]);

    // Drawer is now open with dialog role
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("Issue Description")).toBeInTheDocument();

    // Close on Escape key
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("filters recommendations by selected contributor program", () => {
    const handleProgramChange = jest.fn();
    render(
      <RecommendedIssuesList
        issues={MOCK_RECOMMENDED_ISSUES}
        onProgramChange={handleProgramChange}
      />
    );

    const programSelect = screen.getByTestId("program-filter-select");
    expect(programSelect).toBeInTheDocument();

    // Select Hacktoberfest
    fireEvent.change(programSelect, { target: { value: "hacktoberfest" } });
    expect(handleProgramChange).toHaveBeenCalledWith("hacktoberfest");

    // All displayed cards should carry Hacktoberfest
    const filteredCards = screen.getAllByRole("article");
    expect(filteredCards.length).toBeGreaterThan(0);
    filteredCards.forEach((card) => {
      expect(card).toHaveTextContent(/hacktoberfest/i);
    });

    // Resetting to All Programs restores all issues
    fireEvent.change(programSelect, { target: { value: "" } });
    expect(screen.getAllByRole("article")).toHaveLength(MOCK_RECOMMENDED_ISSUES.length);
  });

  it("shows facet counts on language and label options, disables zero-count options, and announces updates (#521)", () => {
    render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

    const langSelect = screen.getByLabelText(
      /Filter issues by programming language/i
    ) as HTMLSelectElement;
    const labelSelect = screen.getByLabelText(/Filter issues by label type/i) as HTMLSelectElement;
    const announcement = screen.getByTestId("filter-facet-announcement");

    expect(announcement).toHaveAttribute("aria-live", "polite");
    expect(announcement).toHaveAttribute("role", "status");

    const allLangOption = Array.from(langSelect.options).find((o) => o.value === "all");
    expect(allLangOption?.textContent).toBe(`All Languages (${MOCK_RECOMMENDED_ISSUES.length})`);

    const pythonCount = MOCK_RECOMMENDED_ISSUES.filter((i) => i.language === "Python").length;
    const pythonOption = Array.from(langSelect.options).find((o) => o.value === "Python");
    expect(pythonOption?.textContent).toBe(`Python (${pythonCount})`);
    expect(pythonOption?.disabled).toBe(false);

    // Narrow via keyword search to a single repository and ensure zero-count options disable
    const searchInput = screen.getByLabelText(/Filter issues by title, repository, or labels/i);
    fireEvent.change(searchInput, { target: { value: "ripgrep" } });

    const tsAfterSearch = Array.from(langSelect.options).find((o) => o.value === "TypeScript");
    const rustAfterSearch = Array.from(langSelect.options).find((o) => o.value === "Rust");
    expect(tsAfterSearch?.textContent).toBe("TypeScript (0)");
    expect(tsAfterSearch?.disabled).toBe(true);
    expect(rustAfterSearch?.textContent).toBe("Rust (1)");
    expect(rustAfterSearch?.disabled).toBe(false);
    expect(announcement).toHaveTextContent(/Showing 1 matching issue/i);

    // Clear search, select a language, and verify label counts update dynamically
    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.change(langSelect, { target: { value: "Rust" } });

    const rustIssues = MOCK_RECOMMENDED_ISSUES.filter((i) => i.language === "Rust");
    const allLabelsOpt = Array.from(labelSelect.options).find((o) => o.value === "all");
    expect(allLabelsOpt?.textContent).toBe(`All Labels (${rustIssues.length})`);
  });

  describe("Learning Goal Selector (Issue #418)", () => {
    it("returns beginner issues in chosen technology marked as stretch when goal is selected", () => {
      render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

      const selector = screen.getByTestId("results-learning-goal-selector");
      fireEvent.change(selector, { target: { value: "Rust" } });

      // All returned issues are Rust issues
      const cards = screen.getAllByRole("article");
      expect(cards.length).toBeGreaterThan(0);
      expect(cards[0]).toHaveTextContent("BurntSushi/ripgrep");

      // Clearly labelled as stretch learning opportunities
      expect(screen.getByTestId("stretch-badge")).toHaveTextContent("Stretch: Rust");
      expect(screen.getByTestId("learning-goal-active-badge")).toHaveTextContent("Stretch: Rust");
    });

    it("leaves normal skill matching active when no goal is selected (feature is off)", () => {
      render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

      const selector = screen.getByTestId("results-learning-goal-selector");
      expect(selector).toHaveValue("");

      // Default top issue is skill-matched vercel/next.js
      const cards = screen.getAllByRole("article");
      expect(cards[0]).toHaveTextContent("vercel/next.js");
      expect(screen.queryByTestId("stretch-badge")).not.toBeInTheDocument();
      expect(screen.queryByTestId("learning-goal-active-badge")).not.toBeInTheDocument();
    });

    it("displays an empty state when no issues match the selected technology", () => {
      render(<RecommendedIssuesList issues={MOCK_RECOMMENDED_ISSUES} />);

      const selector = screen.getByTestId("results-learning-goal-selector");
      fireEvent.change(selector, { target: { value: "CSS" } });

      // No CSS beginner issues in mock dataset
      expect(screen.getByTestId("learning-goal-empty")).toBeInTheDocument();
      expect(
        screen.getByText(/No beginner issues found for "CSS"/i)
      ).toBeInTheDocument();

      // Clear button restores issues
      const clearBtn = screen.getByTestId("reset-learning-goal-button");
      fireEvent.click(clearBtn);
      expect(screen.queryByTestId("learning-goal-empty")).not.toBeInTheDocument();
    });
  });
});
