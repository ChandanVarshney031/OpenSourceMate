import type { IssueRecommendation, RecommendedRepository } from "../types/api";

function parseTimestamp(value?: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatActivityLabel(value?: string | null): string {
  const ts = parseTimestamp(value);
  if (!ts) return "Unknown activity";
  const diffDays = Math.max(0, Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24)));
  if (diffDays === 0) return "Updated today";
  if (diffDays === 1) return "Updated yesterday";
  return `Updated ${diffDays}d ago`;
}

/**
 * Deterministically ranks non-archived repositories from issue recommendations
 * by overlap with the user's skills, open `good first issue` count, and last activity.
 */
export function rankRepositoriesFromIssues(
  issues: (IssueRecommendation & { archived?: boolean; repo_archived?: boolean })[],
  userSkills: string[],
  archivedRepos: Set<string> = new Set()
): RecommendedRepository[] {
  const normalizedSkills = Array.from(
    new Set(userSkills.map((s) => s.trim().toLowerCase()).filter(Boolean))
  );
  if (!issues.length || !normalizedSkills.length) {
    return [];
  }

  const archivedLower = new Set(Array.from(archivedRepos).map((r) => r.toLowerCase()));
  const grouped = new Map<
    string,
    {
      repository: string;
      issues: IssueRecommendation[];
      seenIds: Set<number>;
    }
  >();

  for (const issue of issues) {
    const repoName = (issue.repository || "").trim();
    if (!repoName) continue;
    if (issue.state && issue.state.toLowerCase() !== "open") continue;

    const repoKey = repoName.toLowerCase();
    if (issue.archived || issue.repo_archived || archivedLower.has(repoKey)) {
      continue;
    }

    let group = grouped.get(repoKey);
    if (!group) {
      group = { repository: repoName, issues: [], seenIds: new Set<number>() };
      grouped.set(repoKey, group);
    }

    if (!group.seenIds.has(issue.id)) {
      group.seenIds.add(issue.id);
      group.issues.push(issue);
    }
  }

  const results: Array<RecommendedRepository & { _ts: number }> = [];

  for (const group of grouped.values()) {
    const langCounts = new Map<string, number>();
    const matchedSkillsSet = new Set<string>();
    let goodFirstIssueCount = 0;
    let latestActivity: string | null = null;
    let latestTs = 0;

    for (const iss of group.issues) {
      if (iss.language) {
        langCounts.set(iss.language, (langCounts.get(iss.language) || 0) + 1);
      }

      const labelsLower = (iss.labels || []).map((l) => l.toLowerCase());
      if (labelsLower.some((l) => l.includes("good first issue"))) {
        goodFirstIssueCount += 1;
      }

      const searchable = [
        iss.language || "",
        iss.title || "",
        iss.repository || "",
        ...(iss.labels || []),
      ]
        .join(" ")
        .toLowerCase();

      for (const skill of normalizedSkills) {
        if (searchable.includes(skill)) {
          matchedSkillsSet.add(skill);
        }
      }

      const ts = parseTimestamp(iss.updated_at);
      if (ts > latestTs) {
        latestTs = ts;
        latestActivity = iss.updated_at;
      }
    }

    let primaryLanguage: string | null = null;
    if (langCounts.size > 0) {
      primaryLanguage = Array.from(langCounts.entries()).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
      )[0][0];
    }

    const overlapPoints = Math.min(matchedSkillsSet.size * 25, 50);
    const primaryLangBonus =
      primaryLanguage && normalizedSkills.includes(primaryLanguage.toLowerCase()) ? 20 : 0;
    const gfiBonus = Math.min(goodFirstIssueCount * 5, 20);
    const daysAgo = latestTs ? Math.floor((Date.now() - latestTs) / (1000 * 60 * 60 * 24)) : 999;
    const activityBonus = daysAgo <= 14 ? 10 : daysAgo <= 60 ? 5 : 0;
    const overlapScore = Math.min(overlapPoints + primaryLangBonus + gfiBonus + activityBonus, 100);

    const repoUrl = `https://github.com/${group.repository}`;
    const issuesUrl = `${repoUrl}/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22`;

    results.push({
      repository: group.repository,
      url: repoUrl,
      issues_url: issuesUrl,
      primary_language: primaryLanguage,
      good_first_issue_count: goodFirstIssueCount,
      last_activity: latestActivity,
      last_activity_label: formatActivityLabel(latestActivity),
      matched_skills: Array.from(matchedSkillsSet).sort(),
      skill_overlap_count: matchedSkillsSet.size,
      overlap_score: overlapScore,
      archived: false,
      matching_issues: group.issues.slice(0, 5).map((iss) => ({
        id: iss.id,
        title: iss.title,
        url: iss.url,
        labels: iss.labels || [],
        updated_at: iss.updated_at,
      })),
      _ts: latestTs,
    });
  }

  results.sort(
    (a, b) =>
      b.overlap_score - a.overlap_score ||
      b.skill_overlap_count - a.skill_overlap_count ||
      b.good_first_issue_count - a.good_first_issue_count ||
      b._ts - a._ts ||
      a.repository.localeCompare(b.repository)
  );

  return results.map(({ _ts, ...repo }) => repo);
}
