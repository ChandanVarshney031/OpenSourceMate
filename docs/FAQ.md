<!--
  AUTO-GENERATED from frontend/data/faq.json by frontend/scripts/sync-faq-docs.mjs.
  Do not edit docs/FAQ.md directly — update frontend/data/faq.json and run:
    cd frontend && npm run sync:faq
-->

# OpenSourceMate Help & Troubleshooting FAQ

Answers to common questions, error messages, scoring details, privacy guarantees, and troubleshooting steps for OpenSourceMate.

> The in-app Help & FAQ section (`frontend/components/FAQ.tsx` and `/faq`) reads from the same source ([`frontend/data/faq.json`](../frontend/data/faq.json)) so documentation and UI answers stay synchronized.

## Contents

- **Troubleshooting & Common Errors**
  - [Why did I see "User not found" or an invalid username error?](#user-not-found)
  - [Are private profiles, private repositories, or organization accounts analyzed?](#private-profile)
  - [Why did I see "Rate limit reached" (HTTP 429)?](#rate-limit-reached)
  - [Why were no matching issues found?](#no-issues-found)
  - [How do I report a problem, bug, or wrong issue recommendation?](#how-to-report-problem)
- **Matching & Scoring**
  - [How does compatibility and skill scoring work?](#how-scoring-works)
  - [How are my technical skills detected?](#how-skills-detected)
- **Data, Caching & Privacy**
  - [What GitHub data does OpenSourceMate use?](#what-data-used)
  - [Do I need to sign in with GitHub?](#login-required)
  - [Is my profile data stored or cached?](#is-data-stored)
  - [Is OpenSourceMate free and open source?](#is-it-free)

---

## Troubleshooting & Common Errors

Solutions for user lookup errors, private profiles, GitHub rate limits, empty issue results, and bug reporting.

<a id="user-not-found"></a>

### Why did I see "User not found" or an invalid username error?

OpenSourceMate looks up public GitHub user accounts by their exact login handle. A 404 "User not found" or validation error usually means: (1) there is a typo in the username, (2) the handle violates GitHub naming rules (1-39 characters, alphanumeric or single internal hyphens, cannot start or end with a hyphen), (3) the GitHub account was renamed or deleted, or (4) a GitHub Enterprise custom URL is misconfigured on self-hosted instances. Note that leading '@' characters and outer spaces are trimmed automatically.

**Helpful links:** [Report a bug](../.github/ISSUE_TEMPLATE/bug_report.yml)

<a id="private-profile"></a>

### Are private profiles, private repositories, or organization accounts analyzed?

No. OpenSourceMate only queries GitHub's public REST API endpoints. Private repositories and private contribution activity are never read or exposed, so an account whose work is mostly private may show zero public repositories or limited skills. In addition, GitHub Organization accounts (HTTP 422) and suspended accounts (HTTP 403) cannot be analyzed as individual contributor profiles—enter a personal GitHub user handle instead.

**Helpful links:** [Privacy & Data Handling Policy](../frontend/app/privacy/page.tsx)

<a id="rate-limit-reached"></a>

### Why did I see "Rate limit reached" (HTTP 429)?

GitHub enforces hourly API request limits: 60 requests/hour for unauthenticated requests and 5,000 requests/hour for authenticated requests (and 30/min vs. 10/min on the Search API). When the shared limit is exhausted, OpenSourceMate returns HTTP 429 along with the reset time when available. To avoid rate limits: (1) use the optional read-only "Sign in with GitHub" button (requests your own 5,000/hr quota via an encrypted HttpOnly cookie), (2) wait until the displayed reset time, or (3) configure a server GITHUB_TOKEN if self-hosting.

**Helpful links:** [Privacy & OAuth Token Policy](DEPLOYMENT.md)

<a id="no-issues-found"></a>

### Why were no matching issues found?

Empty issue recommendations can happen for several reasons: (1) your active filters (language, label, contributor program, minimum score, search box, or hidden issues) narrowed the visible list to zero—click "Clear filters" to reset, (2) your public repositories primarily contain ignored markup/config formats (such as HTML, CSS, or Dockerfiles) rather than detected programming languages, (3) your profile has only forked repositories (enable fork inclusion or add skills manually in the Skills Editor), or (4) GitHub Search temporarily has no open "good first issue" matches for your top 5 detected skills. Try toggling Learning Mode or editing target skills.

**Helpful links:** [Explore curated beginner projects](CURATED_PROJECTS.md)

<a id="how-to-report-problem"></a>

### How do I report a problem, bug, or wrong issue recommendation?

If you encounter a service outage, UI bug, or irrelevant recommendation: (1) click the "Report Problem" button on any Service Unavailable banner to pre-fill status details, (2) click "Wrong match" on an issue card to report an inaccurate recommendation, or (3) open a bug report in GitHub Issues with reproduction steps, browser/OS details, and sanitized logs. Never paste personal GitHub tokens, API keys, or .env secrets into public issues or discussions.

**Helpful links:** [Open a Bug Report](../.github/ISSUE_TEMPLATE/bug_report.yml) • [Report a Wrong Match](../.github/ISSUE_TEMPLATE/wrong_match.yml) • [Support & Secret Safety Guide](../SUPPORT.md)

---

## Matching & Scoring

How OpenSourceMate detects skills, ranks issue compatibility, and evaluates repository friendliness.

<a id="how-scoring-works"></a>

### How does compatibility and skill scoring work?

OpenSourceMate computes a transparent 0-100 compatibility score per issue using weighted factors: primary language match (up to 40 points weighted by your repository share), TF-IDF keyword overlap across issue title (3x), labels and repo name (2x), and body (1x) up to 30 points, optional semantic embedding similarity up to 25 points (when OSM_USE_EMBEDDINGS is enabled), beginner labels ("good first issue" +25, "help wanted" +15), recent issue activity (<=30 days +10, <=90 days +5), and manageable discussion size (<=10 comments +10). Separately, Repository Friendliness (0-100) checks CONTRIBUTING.md, Code of Conduct, issue templates, README length, and recent merged PRs.

**Helpful links:** [Architecture & Scoring Pipeline](../ARCHITECTURE.md)

<a id="how-skills-detected"></a>

### How are my technical skills detected?

The backend fetches up to 300 of your public repositories (skipping forks by default) and inspects primary languages, repository topics, and—for your 5 most recently updated non-fork repos—detailed language bytes plus package manifests (package.json, requirements.txt, and pyproject.toml). Boilerplate configuration languages are filtered when noise filtering is active, and each detected skill receives a proficiency tier (Learning, Comfortable, or Strong) based on repository count, share percentage, and recent activity.

**Helpful links:** [Architecture Guide](../ARCHITECTURE.md)

---

## Data, Caching & Privacy

What data is read, how caching and offline mode work, and whether login is required.

<a id="what-data-used"></a>

### What GitHub data does OpenSourceMate use?

Only public GitHub data: your public profile metadata, public repositories, languages, topics, and dependency manifests from up to 5 recent non-fork repositories. Read our Privacy & Data Handling policy for full details.

**Helpful links:** [Privacy & Data Handling policy](../frontend/app/privacy/page.tsx)

<a id="login-required"></a>

### Do I need to sign in with GitHub?

No. You can analyze any public GitHub username without signing in or creating an account. An optional read-only "Sign in with GitHub" option (requesting only the read:user scope) is available if you want analyses to use your personal GitHub API rate limit instead of the shared server quota.

**Helpful links:** [Privacy Policy](../frontend/app/privacy/page.tsx)

<a id="is-data-stored"></a>

### Is my profile data stored or cached?

OpenSourceMate has no persistent user database. The backend caches GitHub responses in memory (TTLCache) for 300 seconds alongside HTTP ETag conditional checks so repeat lookups stay fast and preserve rate limits. In your browser, localStorage stores optional UI convenience data (last analysis snapshot for offline mode, recent searches, saved/hidden issues, theme, language, and preferences), and the Service Worker caches static shell assets.

**Helpful links:** [Privacy Policy](../frontend/app/privacy/page.tsx)

<a id="is-it-free"></a>

### Is OpenSourceMate free and open source?

Yes. OpenSourceMate is free to use and licensed under the MIT License.

**Helpful links:** [MIT License](../LICENSE)

---
