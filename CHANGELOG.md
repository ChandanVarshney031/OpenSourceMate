# Changelog

All notable changes to OpenSourceMate are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Frontend & Backend: Repository Health Signals and status badge (`Active`, `Slow`, `Inactive`, or `Unknown`) computed from public GitHub data (days since last commit, share of recent pull requests merged, median response time to recent issues and pull requests, sampled up to 20 items), with short TTL in-memory caching, rate-limit preservation, and dedicated documentation (#416).
- Backend & Frontend: embeddable SVG skill badge endpoint (`/api/badge/{username}.svg`) listing top 3 detected languages with caching headers, XML sanitization, neutral fallback badges on upstream rate limits or unknown users, and a "Copy badge Markdown" button in the frontend results action bar (#420).
- Frontend: Team Skill Matrix (`/team`) allowing parallel analysis of up to five GitHub usernames, computing collective skill coverage, shared competencies, and spotlighting technologies only one person knows, with per-user error isolation and an accessible table view (#424).
- Frontend: Issue detail drawer with safely rendered Markdown, strict zero-dependency XSS sanitization, long body truncation with "Show more", comment count, labels, and accessible keyboard navigation (Escape key and focus trapping) (#340).
- Frontend: Dedicated Accessibility Statement page at `/accessibility` detailing compliance with WCAG 2.2 Level AA, keyboard operability, color-blind safe palette, known limitations matching audit results, problem reporting mechanisms, and footer links (#334).
- Backend & Frontend: Repository recommendations ranked deterministically by skill overlap (#399). Added `backend/app/services/repo_recommendation_service.py` and `GET /api/matching/users/{username}/repositories`, reusing cached GitHub search and repository metadata responses (TTL + ETag) to stay within API limits while strictly excluding archived repositories. Added `RecommendedRepositoriesList` and `rankRepositoriesFromIssues` on the frontend showing open `good first issue` count, primary language, last activity, and direct links to matching issues (`docs/repository-recommendations.md`).

- Frontend & UX: Responsive skeleton placeholders and progressive step feedback during profile analysis. Added `ProfileSkeleton`, `SkillsSkeleton`, and `IssuesSkeleton` matching final layout dimensions and container geometry to eliminate Cumulative Layout Shift (CLS) across light and dark themes. Added an accessible multi-step live region (`AnalysisProgressSteps` with `role="status"` and `aria-live="polite"`) displaying real-time progress through profile ingestion, technical skill detection, and issue matchmaking. Implemented synchronous duplicate-submission locking (`isAnalyzingRef`) and reactive button disabling (`disabled` and `aria-busy`) so clicking Analyze rapidly sends exactly one request, with full English and Hindi localization (`docs/loading-skeletons-and-progress.md`).

- Frontend & i18n: Hindi internationalization (i18n) support with English fallback. Moved visible text across navigation, hero, profile analysis, skills, recommendations, how-it-works, offline banner, and footer into translation dictionaries (`frontend/messages/en.json` and `frontend/messages/hi.json`). Added an accessible `LanguageSwitcher` in the navbar with instant zero-reload language switching, `localStorage` persistence under `preferred_locale`, automated `document.documentElement.lang` synchronization, layout safety against longer Hindi text, untranslated technical terms, and a step-by-step guide in `docs/internationalization-i18n.md` for adding further languages.

- Frontend & PWA: Progressive Web App offline caching and service worker (`frontend/public/sw.js`) that caches application shell assets, static bundles, and GitHub profile/recommendation results. Features automatic cache version invalidation upon new deployment, auto-restoration of the last analysis when opening offline, an accessible `OfflineBanner` component, and timestamp badges showing when cached results were fetched.

- DevOps & Infrastructure: Dockerfiles for backend (Python 3.12 slim, non-root user `appuser`, healthcheck) and frontend (Node 22 alpine, non-root user `node`), root `docker-compose.yml` for one-command startup, and `/health` (liveness) plus `/ready` (readiness with GitHub reachability check and short timeout) endpoints (#425).
- Frontend: Light, Dark, and System theme toggle in the navbar, default system preference detection with OS change listener, synchronous inline blocking script to prevent theme flash (FOUC) on load, persistent choice across reloads, and readable contrast across all components and charts.
- Frontend: Repository Friendliness Score and badge on recommended issues, computing a deterministic 0–100 score from community signals (CONTRIBUTING guide, Code of Conduct, issue templates, README length, recent merged PRs) with an interactive breakdown popover and client-side caching to respect GitHub rate limits.

- Frontend: Learning mode toggle and target skills picker to recommend and prioritize beginner-friendly issues in skills the user wants to learn next, with dedicated card explanations (#Issue).
- Data: curated directory of welcoming open-source projects in `data/curated-projects.json` tagged with student and mentorship programs (GSoC, Outreachy, Hacktoberfest, LFX Mentorship), verifiable proof links, JSON schema, and a validation script (#298).
- Tooling & Development: devcontainer configuration in `.devcontainer/devcontainer.json` and `.devcontainer/post-create.sh` for one-click GitHub Codespaces cloud development with Python 3.12, Node.js 22, automatic port forwarding (3000, 8000), and "Open in Codespaces" badges in `README.md` and `README.hi.md` (#264).
- Automation & Workflow: scheduled workflow in `.github/workflows/inactive-assignees.yml` and `.github/scripts/check-inactive-assignees.js` that kindly nudges assignees inactive for 5 days and unassigns after 7 days, with `on-hold` exemption policy documented in `CONTRIBUTING.md` and `docs/LABELS.md` (#265).
- CI & Testing: automated test coverage reporting with pytest-cov (80% threshold) and Jest (50% threshold), PR step summary reports, coverage badges in `README.md` and `README.hi.md`, and local coverage scripts (#269).
- Documentation: faithful Hindi translation of the project documentation in `README.hi.md`, language switcher headers across `README.md` and `README.hi.md`, and synchronization guidelines in `CONTRIBUTING.md` (#294).
- Tooling & Documentation: RFC / change proposal template in `.github/ISSUE_TEMPLATE/proposal.yml` and RFC review process in `CONTRIBUTING.md` and `docs/proposals.md` for proposing larger changes (#295).
- Documentation: community support channels and sensitive data guidelines in `SUPPORT.md`, and project governance, roles, decision-making, and contributor progression pathways in `GOVERNANCE.md` (#296).
- Frontend: a pre-filled Wrong match report link on each recommendation card and a dedicated GitHub issue form (#308).
- Frontend: persistent Not interested controls with Show hidden and Undo for recommended issues (#301).
- Backend: an Atom feed of ranked issue recommendations for each public GitHub username (#306).
- Data: a hand-labelled dataset of 72 GitHub issues for difficulty estimation in `data/issue-difficulty-labels.csv`, with labelling guidelines and a validation script (#258).
- Testing: shared sanitized GitHub API response fixtures under `fixtures/` (users, repositories, languages, events, pagination, and edge cases) integrated across backend pytest tests and frontend mocks/tests (#232).
- Documentation: architecture guide, deployment guide, roadmap, label guide, first contribution guide,
  NWOC'26 participant guide (`PROGRAM_GUIDE.md`), `.env.example` files and a polished README (#297).
- Frontend: FAQ section, issue bookmarks and recommendation filters, recent searches, export of analysis
  results (Markdown and JSON), a refresh button with a last-updated timestamp, a comparison of two GitHub
  profiles, skill grouping, skill proficiency indicators and a skill chart, a "skills to learn next" list,
  pagination of GitHub repositories, a service-unavailable banner, custom 404 and error pages, SEO basics,
  a privacy page and a keyboard shortcut for the navbar.
- Frontend: inline SVG technology icons for 25+ common languages and frameworks in the skill list, accompanied by a neutral fallback icon, documented permissive licenses (`frontend/components/icons/LICENSE.md`), strict CSP preservation, accessibility (`aria-hidden`), and light/dark mode support (#299).
- Backend: environment-based settings, serializers and a health endpoint, structured logging with request
  ids, OpenAPI docs under `/api/v1`, and LLM-written explanations for why an issue matches.
- Tooling: ESLint, Prettier and pre-commit hooks, root development scripts, a welcome workflow for
  first-time contributors, a mock API (MSW) for the frontend, and a frontend test for the analyze flow.
- Tooling: a PR title check that requires Conventional Commits titles (#176).
- Tooling: a lychee link check for `README.md` and `docs/` on pull requests and weekly, with an ignore file (#185).
- Tooling: a Security workflow (npm audit, pip-audit, Bandit and CodeQL) on pull requests and weekly, with a triage guide in `docs/security-scanning.md` (#198).
- Tooling: a post-deployment smoke test workflow that checks the backend health endpoint and a profile and skill analysis, configured through repository variables (#199).
- Backend: rule-based extraction of the skills an issue needs from its title, body and labels, driven by a keyword and alias dictionary in `app/data/issue_skill_keywords.json`, with hand-labelled `required_skills` in the evaluation set and a precision/recall script (#271).

### Changed

- API documentation now requires opt-in in production, and request errors match the documented response schema (#440).
- Improved GitHub profile card and username form validation.
- TypeScript strict mode is on for the frontend.
- Responsive layout and accessibility fixes across the app.

### Dependencies

- Routine dependency updates from Dependabot (Next.js, TypeScript, ESLint, pydantic, pytest and others).
