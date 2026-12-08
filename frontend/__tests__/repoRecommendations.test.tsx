import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { rankRepositoriesFromIssues } from "../utils/repoRecommendations";
import RecommendedRepositoriesList from "../components/RecommendedRepositoriesList";
import type { IssueRecommendation } from "../types/api";

const nowIso = new Date().toISOString();
const daysAgoIso = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

describe("Repository Recommendations Ranking & UI (Issue #399)", () => {
  describe("rankRepositoriesFromIssues", () => {
    const sampleIssues: (IssueRecommendation & { archived?: boolean })[] = [
      {
        id: 1,
        title: "Add TypeScript strict types to router",
        repository: "vercel/next.js",
        url: "https://github.com/vercel/next.js/issues/1",
        state: "open",
        labels: ["good first issue", "TypeScript"],
        comments: 2,
        created_at: daysAgoIso(5),
        updated_at: daysAgoIso(1),
        language: "TypeScript",
      },
      {
        id: 2,
        title: "Improve React hydration error message",
        repository: "vercel/next.js",
        url: "https://github.com/vercel/next.js/issues/2",
        state: "open",
        labels: ["good first issue", "React"],
        comments: 1,
        created_at: daysAgoIso(4),
        updated_at: nowIso,
        language: "TypeScript",
      },
      {
        id: 3,
        title: "Update docs example",
        repository: "facebook/react",
        url: "https://github.com/facebook/react/issues/3",
        state: "open",
        labels: ["good first issue"],
        comments: 0,
        created_at: daysAgoIso(20),
        updated_at: daysAgoIso(20),
        language: "JavaScript",
      },
      {
        id: 4,
        title: "Archived project issue",
        repository: "legacy/old-lib",
        url: "https://github.com/legacy/old-lib/issues/4",
        state: "open",
        labels: ["good first issue"],
        comments: 0,
        created_at: daysAgoIso(1),
        updated_at: daysAgoIso(1),
        language: "TypeScript",
        archived: true,
      },
    ];

    it("ranks repositories deterministically by skill overlap and good first issue count", () => {
      const userSkills = ["TypeScript", "React"];
      const ranked = rankRepositoriesFromIssues(sampleIssues, userSkills);
      const reversedRanked = rankRepositoriesFromIssues([...sampleIssues].reverse(), userSkills);

      expect(ranked.map((r) => r.repository)).toEqual(["vercel/next.js", "facebook/react"]);
      expect(ranked.map((r) => r.repository)).toEqual(reversedRanked.map((r) => r.repository));

      const top = ranked[0];
      expect(top.good_first_issue_count).toBe(2);
      expect(top.primary_language).toBe("TypeScript");
      expect(top.issues_url).toBe(
        "https://github.com/vercel/next.js/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22"
      );
      expect(top.matched_skills).toEqual(["react", "typescript"]);
    });

    it("never includes archived repositories", () => {
      const ranked = rankRepositoriesFromIssues(
        sampleIssues,
        ["TypeScript"],
        new Set(["facebook/react"])
      );
      const names = ranked.map((r) => r.repository);

      expect(names).toEqual(["vercel/next.js"]);
      expect(names).not.toContain("legacy/old-lib");
      expect(names).not.toContain("facebook/react");
    });

    it("breaks ties deterministically by repository name", () => {
      const ts = daysAgoIso(2);
      const tiedIssues: IssueRecommendation[] = [
        {
          id: 10,
          title: "Issue B",
          repository: "org/zeta",
          url: "https://github.com/org/zeta/issues/10",
          state: "open",
          labels: ["good first issue"],
          comments: 0,
          created_at: ts,
          updated_at: ts,
          language: "Python",
        },
        {
          id: 11,
          title: "Issue A",
          repository: "org/alpha",
          url: "https://github.com/org/alpha/issues/11",
          state: "open",
          labels: ["good first issue"],
          comments: 0,
          created_at: ts,
          updated_at: ts,
          language: "Python",
        },
      ];

      const ranked = rankRepositoriesFromIssues(tiedIssues, ["Python"]);
      expect(ranked.map((r) => r.repository)).toEqual(["org/alpha", "org/zeta"]);
    });
  });

  describe("RecommendedRepositoriesList component", () => {
    it("renders repository cards with language, good first issue count, activity, and issues link", () => {
      const onSelectRepo = jest.fn();
      const repos = rankRepositoriesFromIssues(
        [
          {
            id: 1,
            title: "Fix TypeScript types",
            repository: "vercel/next.js",
            url: "https://github.com/vercel/next.js/issues/1",
            state: "open",
            labels: ["good first issue"],
            comments: 1,
            created_at: nowIso,
            updated_at: nowIso,
            language: "TypeScript",
          },
        ],
        ["TypeScript"]
      );

      // Inject an archived item directly to verify render-time guard
      const withArchived = [
        ...repos,
        {
          ...repos[0],
          repository: "archived/project",
          archived: true,
        },
      ];

      render(
        <RecommendedRepositoriesList
          repositories={withArchived}
          theme="dark"
          onSelectRepository={onSelectRepo}
        />
      );

      expect(screen.getByTestId("recommended-repositories-section")).toBeInTheDocument();
      expect(screen.getByTestId("repo-rec-card-vercel/next.js")).toBeInTheDocument();
      expect(screen.queryByTestId("repo-rec-card-archived/project")).toBeNull();

      expect(screen.getByTestId("repo-lang-vercel/next.js")).toHaveTextContent("TypeScript");
      expect(screen.getByTestId("repo-gfi-count-vercel/next.js")).toHaveTextContent(
        "1 good first issue"
      );

      const issuesLink = screen.getByTestId("repo-issues-link-vercel/next.js");
      expect(issuesLink).toHaveAttribute(
        "href",
        "https://github.com/vercel/next.js/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22"
      );

      fireEvent.click(screen.getByText("Filter below"));
      expect(onSelectRepo).toHaveBeenCalledWith("vercel/next.js");
    });
  });
});
