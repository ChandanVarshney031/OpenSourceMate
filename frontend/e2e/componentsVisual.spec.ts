import { test, expect } from "@playwright/test";

/**
 * Visual Regression Test Suite for Key UI Components (Issue #485)
 *
 * Verifies pixel parity and catches unexpected layout shifts or visual regressions for:
 * - Issue Card: Repository name, tags, difficulty badge, match score, description, and metadata
 * - Skill Badge List: Detected technologies, proficiency levels, and skill evidence toggles
 * - Difficulty Badges: Beginner, Intermediate, and Advanced difficulty badges
 * - Skill Chart: Color-blind safe donut and breakdown chart
 *
 * Runs across Light and Dark themes with deterministic fonts, viewports, and animations disabled.
 */

// Deterministic mock fixtures for component testing
const mockProfile = {
  username: "octocat",
  name: "The Octocat",
  bio: "GitHub mascot and passionate open source contributor.",
  avatar_url: "https://avatars.githubusercontent.com/u/583231?v=4",
  public_repositories: 12,
  followers: 4500,
  following: 10,
  profile_url: "https://github.com/octocat",
  location: "San Francisco",
  company: "@github",
  blog: "https://github.blog",
  created_at: "2011-01-25T18:44:36Z",
  fetched_at: "2026-11-16T00:00:00Z",
};

const mockSkills = {
  username: "octocat",
  total_repositories: 12,
  total_repositories_analyzed: 12,
  skills: [
    {
      name: "TypeScript",
      proficiency: "Expert",
      proficiency_score: 9.2,
      proficiency_reason: "Detected across 10 repositories",
      repository_count: 10,
      percentage: 55,
      evidence: [{ repo: "octocat/Hello-World", stars: 1500, language: "TypeScript" }],
    },
    {
      name: "Python",
      proficiency: "Proficient",
      proficiency_score: 7.5,
      proficiency_reason: "Detected across 5 repositories",
      repository_count: 5,
      percentage: 30,
      evidence: [{ repo: "octocat/py-tools", stars: 400, language: "Python" }],
    },
    {
      name: "Docker",
      proficiency: "Learning",
      proficiency_score: 4.0,
      proficiency_reason: "Detected across 2 repositories",
      repository_count: 2,
      percentage: 15,
      evidence: [],
    },
  ],
};

const mockMatching = {
  username: "octocat",
  difficulty: "beginner",
  total: 3,
  count: 3,
  recommendations: [
    {
      id: 101,
      title: "Docs: Fix typo in quickstart instructions",
      url: "https://github.com/org/repo/issues/101",
      repository: "org/repo",
      labels: ["good first issue", "documentation"],
      language: "Markdown",
      difficulty: "Beginner",
      match_score: 95,
      comments: 3,
      created_at: "2026-11-01T10:00:00Z",
      match_reasons: ["Matched documentation skill", "Beginner friendly label"],
    },
    {
      id: 102,
      title: "Refactor database query optimization layer",
      url: "https://github.com/org/repo/issues/102",
      repository: "org/repo",
      labels: ["performance", "backend"],
      language: "Python",
      difficulty: "Intermediate",
      match_score: 82,
      comments: 7,
      created_at: "2026-11-05T14:30:00Z",
      match_reasons: ["Matched Python skill"],
    },
    {
      id: 103,
      title: "Implement distributed consensus algorithm",
      url: "https://github.com/org/repo/issues/103",
      repository: "org/repo",
      labels: ["core", "architecture"],
      language: "Rust",
      difficulty: "Advanced",
      match_score: 68,
      comments: 15,
      created_at: "2026-11-10T18:00:00Z",
      match_reasons: ["Matched Systems Architecture"],
    },
  ],
  issues: [
    {
      id: 101,
      title: "Docs: Fix typo in quickstart instructions",
      url: "https://github.com/org/repo/issues/101",
      repository: "org/repo",
      labels: ["good first issue", "documentation"],
      language: "Markdown",
      difficulty: "Beginner",
      match_score: 95,
      match_reasons: ["Matched documentation skill", "Beginner friendly label"],
    },
  ],
};

const setupComponentRoutes = async (page: any) => {
  // Mock GitHub and backend API endpoints deterministically
  await page.route("**/api/v1/github/users/**", async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockProfile),
    });
  });
  await page.route("**/api/github/users/octocat", async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockProfile),
    });
  });

  await page.route("**/api/v1/github/users/*/skills**", async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockSkills),
    });
  });
  await page.route("**/api/github/users/octocat/skills**", async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockSkills),
    });
  });

  await page.route("**/api/v1/matching/**", async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockMatching),
    });
  });
  await page.route("**/api/matching/users/octocat/issues**", async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockMatching),
    });
  });

  // Avatar placeholder
  await page.route("https://avatars.githubusercontent.com/**", async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#6366f1"/></svg>',
    });
  });
};

test.describe("Component Visual Regression Tests (Issue #485)", () => {
  test.beforeEach(async ({ page }) => {
    await setupComponentRoutes(page);
  });

  test("visual parity: issue cards in light and dark theme", async ({ page }) => {
    await page.goto("/?user=octocat");
    await page.waitForLoadState("networkidle");

    // Locate the first rendered issue card
    const issueCard = page.locator('[data-testid="issue-card"]').first();
    await expect(issueCard).toBeVisible({ timeout: 10000 });

    // Capture component snapshot with dynamic relative timestamps or badges masked
    await expect(issueCard).toHaveScreenshot("component-issue-card.png", {
      animations: "disabled",
      mask: [page.locator('[data-testid="build-version-badge"]')],
    });
  });

  test("visual parity: skill badge list in light and dark theme", async ({ page }) => {
    await page.goto("/?user=octocat");
    await page.waitForLoadState("networkidle");

    // Locate the skills badge list container
    const skillList = page.locator('[data-testid="skill-badge-list"]');
    await expect(skillList).toBeVisible({ timeout: 10000 });

    await expect(skillList).toHaveScreenshot("component-skill-badge-list.png", {
      animations: "disabled",
      mask: [page.locator('[data-testid="build-version-badge"]')],
    });
  });

  test("visual parity: difficulty badges (beginner, intermediate, advanced)", async ({ page }) => {
    await page.goto("/?user=octocat");
    await page.waitForLoadState("networkidle");

    // Locate all difficulty badges rendered across issue recommendations
    const difficultyBadges = page.locator('[data-testid="difficulty-badge"]');
    await expect(difficultyBadges.first()).toBeVisible({ timeout: 10000 });

    // Snapshot individual difficulty levels
    const badgeCount = await difficultyBadges.count();
    expect(badgeCount).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < Math.min(badgeCount, 3); i++) {
      const badge = difficultyBadges.nth(i);
      const text = ((await badge.textContent()) || "").trim().toLowerCase();
      await expect(badge).toHaveScreenshot(`component-difficulty-badge-${text}.png`, {
        animations: "disabled",
      });
    }
  });

  test("visual parity: skill chart in light and dark theme", async ({ page }) => {
    await page.goto("/?user=octocat");
    await page.waitForLoadState("networkidle");

    // Locate the skill distribution chart
    const skillChart = page.locator('[data-testid="skill-chart"]');
    await expect(skillChart).toBeVisible({ timeout: 10000 });

    await expect(skillChart).toHaveScreenshot("component-skill-chart.png", {
      animations: "disabled",
    });
  });
});
