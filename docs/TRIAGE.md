# Maintainer Issue Triage Playbook

This playbook documents how maintainers and reviewers classify, label, prioritize, assign, and close GitHub issues in **OpenSourceMate**. It ensures bug reports and feature tasks stay actionable while questions, brainstorming, and community showcases go to **GitHub Discussions**.

---

## 1. Where Incoming Posts Belong

| Post Type | Correct Channel | Template / Location |
| :--- | :--- | :--- |
| **Questions & Setup Help** | GitHub Discussions (`Q&A`) | [`.github/DISCUSSION_TEMPLATE/q-and-a.yml`](../.github/DISCUSSION_TEMPLATE/q-and-a.yml) (`discussions/categories/q-and-a`) |
| **Early Feature Brainstorming** | GitHub Discussions (`Ideas`) | [`.github/DISCUSSION_TEMPLATE/ideas.yml`](../.github/DISCUSSION_TEMPLATE/ideas.yml) (`discussions/categories/ideas`) |
| **Community Wins & Demos** | GitHub Discussions (`Show and tell`) | [`.github/DISCUSSION_TEMPLATE/show-and-tell.yml`](../.github/DISCUSSION_TEMPLATE/show-and-tell.yml) (`discussions/categories/show-and-tell`) |
| **Reproducible Bugs** | GitHub Issues | [`.github/ISSUE_TEMPLATE/bug_report.yml`](../.github/ISSUE_TEMPLATE/bug_report.yml) |
| **Actionable Feature Requests** | GitHub Issues | [`.github/ISSUE_TEMPLATE/feature_request.yml`](../.github/ISSUE_TEMPLATE/feature_request.yml) |
| **Large Architectural Changes** | GitHub Issues (RFC) | [`.github/ISSUE_TEMPLATE/proposal.yml`](../.github/ISSUE_TEMPLATE/proposal.yml) & [`docs/proposals.md`](proposals.md) |
| **Irrelevant Issue Matches** | GitHub Issues | [`.github/ISSUE_TEMPLATE/wrong_match.yml`](../.github/ISSUE_TEMPLATE/wrong_match.yml) |
| **Security Vulnerabilities** | Private Security Advisory | [`SECURITY.md`](../SECURITY.md) (never public issues) |

The issue chooser configuration ([`.github/ISSUE_TEMPLATE/config.yml`](../.github/ISSUE_TEMPLATE/config.yml)) disables blank issues and surfaces Discussion links directly before someone opens an issue.

---

## 2. Triage Workflow (Step by Step)

```mermaid
flowchart TD
    NewIssue["New Issue Opened"] --> CheckSecret{"Contains secrets or security vuln?"}
    CheckSecret -- Yes --> SecretAction["Redact/edit, revoke warning, move to Security Advisory"]
    CheckSecret -- No --> CheckChannel{"Is it Q&A, rough Idea, or Show & Tell?"}
    CheckChannel -- Yes --> RedirectDisc["Redirect/convert to GitHub Discussions and close"]
    CheckChannel -- No --> CheckDupe{"Duplicate of open or closed issue?"}
    CheckDupe -- Yes --> CloseDupe["Add 'duplicate' label, link canonical #id, close"]
    CheckDupe -- No --> CheckRepro{"Reproducible & actionable?"}
    CheckRepro -- Needs Info --> NeedInfo["Apply 'question' label & request details (14d window)"]
    CheckRepro -- Out of Scope --> CloseNotPlanned["Apply 'wontfix' or 'invalid', close as not planned"]
    CheckRepro -- Yes --> LabelIssue["Remove 'needs-triage'; add Type, Area, Priority & Difficulty labels"]
    LabelIssue --> CheckGFI{"Passes Good First Issue checklist?"}
    CheckGFI -- Yes --> AddGFI["Add 'good first issue' + 'level1'/'beginner'"]
    CheckGFI -- No --> ReadyQueue["Ready for contributor claiming or maintainer assignment"]
    AddGFI --> ReadyQueue
```

### Triage Steps for Maintainers

1. **Check Safety First**: If the issue exposes API keys, GitHub tokens, or an exploitable security vulnerability, remove/mask sensitive content immediately, notify the author to rotate credentials ([`SUPPORT.md`](../SUPPORT.md)), and move security disclosures to a private advisory ([`SECURITY.md`](../SECURITY.md)).
2. **Route Non-Issues to Discussions**: If an issue is actually a setup question, general usage help, open-ended brainstorming, or showcase post, politely redirect the author to the matching GitHub Discussions category (or convert the issue to a Discussion when enabled) and close the issue.
3. **Search for Duplicates**: Search both **open and closed** issues and PRs before accepting an issue. If already tracked or solved, follow [Section 6 (Closing as Duplicate)](#6-closing-issues-completed-duplicate-or-not-planned).
4. **Verify Actionability**:
   - **Bugs**: Confirm reproduction steps, expected vs. actual behavior, and whether it affects `main`. If critical details are missing, add `question` and ask specific clarifying questions.
   - **Feature Requests / RFCs**: Confirm alignment with [`ROADMAP.md`](../ROADMAP.md) and ADRs in [`docs/adr/`](adr/). Large changes require the RFC workflow ([`docs/proposals.md`](proposals.md)).
5. **Apply Labels**: Remove `needs-triage` once reviewed, then ensure the issue has **Type**, **Area**, **Priority/Program**, and **Difficulty** labels (see [Section 3](#3-label-reference)).
6. **Evaluate for `good first issue`**: Run the [`good first issue` Checklist](#5-good-first-issue-checklist) before tagging newcomer-friendly issues.
7. **Manage Assignments & Inactivity**:
   - Only assign issues after a contributor comments with interest (one active issue per contributor in NWOC'26 per [`PROGRAM_GUIDE.md`](../PROGRAM_GUIDE.md)) and apply `in-progress`.
   - Automated checks in [`.github/scripts/check-inactive-assignees.js`](../.github/scripts/check-inactive-assignees.js) nudge after **5 days** (`stale-assignment`) and unassign after **7 days** unless `on-hold` or `blocked` is applied.

---

## 3. Label Reference

### A. Type & Resolution Labels

| Label | Meaning & When to Apply |
| :--- | :--- |
| `bug` | Confirmed defect, regression, crash, or broken UI/API behavior. |
| `enhancement` | Accepted new feature, UX improvement, or capability request. |
| `documentation` | Additions or fixes to READMEs, guides, docstrings, or architecture docs. |
| `proposal` | RFC or major design/architectural change awaiting consensus (`docs/proposals.md`). |
| `wrong-match` | Issue recommendation relevance bug reported via `wrong_match.yml`. |
| `question` | More information is needed from the reporter before work can begin, or general inquiry. |
| `duplicate` | Already covered by another open or closed issue or PR. |
| `invalid` | Spam, malformed/empty submission, or issue caused solely by user misconfiguration. |
| `wontfix` | Valid suggestion or edge case intentionally out of scope / will not be implemented. |
| `dependencies` | Automated dependency or GitHub Actions update PRs (configured in `.github/dependabot.yml`). |

### B. Area & Language Labels

Applied to issues during triage (and automatically to PRs by [`.github/labeler.yml`](../.github/labeler.yml)):

| Label | Scope |
| :--- | :--- |
| `frontend` | Next.js pages, React components, Tailwind styling, hooks, PWA, Jest/Playwright tests (`frontend/**`). |
| `backend` | FastAPI routes, Pydantic schemas, services, middleware, Pytest suite (`backend/**`). |
| `docs` | Guides, Markdown specs, tutorials (`docs/**`, `*.md`). Used alongside `documentation`. |
| `testing` | Unit, integration, E2E, visual regression, or contract testing tasks. |
| `devops` / `CI` | GitHub Actions workflows, Docker, Dependabot, release automation (`.github/**`, `Dockerfile*`). |
| `ai-ml` | Embeddings, LLM explanations, NLP skill extraction, evaluation benchmarks. |
| `accessibility` | WCAG compliance, keyboard navigation, screen readers, contrast, reduced motion. |
| `javascript` / `python` | Language-specific dependency or tooling updates. |

### C. Difficulty, Readiness & Program Labels

| Label | Meaning & When to Apply |
| :--- | :--- |
| `good first issue` | Self-contained, well-scoped task suitable for first-time contributors (must pass Section 5 checklist). |
| `help wanted` | Well-specified open task actively seeking community contributions. |
| `beginner` | Small, clear task with minimal cross-module dependencies. |
| `intermediate` | Requires understanding a frontend or backend subsystem. |
| `hard` | Cross-cutting or architectural work spanning multiple subsystems. |
| `level1` | NWOC'26 Level 1 (10 pts): beginner fixes, docs, small UI tweaks (`PROGRAM_GUIDE.md`). |
| `level2` | NWOC'26 Level 2 (25–30 pts): components, API routes, validation, test suites. |
| `level3` | NWOC'26 Level 3 (45–50 pts): core matching algorithms, ML/embeddings, complex fullstack work. |
| `nsoc26` | Issue scoped for NJACK Winter/Summer of Code (`PROGRAM_GUIDE.md`). |

### D. Workflow & Status Labels

| Label | Meaning & When to Apply |
| :--- | :--- |
| `needs-triage` | Newly opened issue or RFC not yet reviewed by a maintainer. Remove once triaged. |
| `approved` | RFC/proposal accepted by maintainers and ready for implementation. |
| `in-progress` | Assigned to a contributor who is actively working on a PR. |
| `on-hold` | Contributor requested a temporary pause (exams, waiting on upstream/PR). Exempt from auto-unassignment. |
| `blocked` | Cannot proceed until an upstream dependency or blocking issue lands. Exempt from auto-unassignment. |
| `stale-assignment` | Automatically applied after 5 days without activity; warns of unassignment at day 7. |

> For contributor-facing label tips, see also [`docs/LABELS.md`](LABELS.md) and [`docs/auto-labeler.md`](auto-labeler.md).

---

## 4. Priority Rules

Maintainers assign priority based on user impact, security exposure, and contributor blocking:

| Priority | Criteria | Target Action & Timeline |
| :--- | :--- | :--- |
| **P0 — Critical** | Security vulnerability, leaked credential, production outage, complete failure of `main` CI blocking all merges, or data corruption. | Triage immediately; handle security flaws privately (`SECURITY.md`); fix or revert within **24–48 hours**. |
| **P1 — High** | Core user flow broken for valid inputs (e.g., `/api/github/users/{username}`, skill analysis, or `/api/matching/...` fails), major accessibility regression, or broken auth/rate-limit handling. | Assign to current milestone/sprint; prioritize PR reviews within **2–3 days**. |
| **P2 — Medium** | Bug with a documented workaround, non-critical UI edge case, planned enhancement from `ROADMAP.md`, or missing test coverage. | Triaged within **5 business days**; open for contributor claiming (`help wanted` / `level2`). |
| **P3 — Low** | Minor visual polish, non-blocking refactoring, speculative enhancements, or low-impact documentation cleanup. | Backlog / batch with related tasks or mark `good first issue` when well-scoped. |

---

## 5. `good first issue` Checklist

Before applying `good first issue`, maintainers must verify **every item**:

- [ ] **Problem & Acceptance Criteria**: The issue clearly states the expected outcome and verifiable acceptance criteria.
- [ ] **Small, Bounded Scope**: Touching roughly 1–3 files (or a single self-contained feature/test/doc update) with no ambiguous architecture decisions.
- [ ] **Codebase Pointers**: References real module paths or symbol names (e.g., `frontend/components/IssueCard.tsx` or `backend/app/services/matching_service.py`) so newcomers know where to start.
- [ ] **Zero Special Access Required**: Reproducible and testable locally with default settings, mock fixtures (`fixtures/`, MSW), and no paid API keys (`AI_API_KEY` not required).
- [ ] **Clear Verification Steps**: Lists the exact test or lint commands to verify the fix (`pytest`, `npm test`, `npm run lint`, etc.).
- [ ] **Consistent Labels**: Paired with at least one Area label (`frontend`, `backend`, `documentation`, etc.) and Difficulty/Level label (`beginner` / `level1`).
- [ ] **Not Blocked**: Does not depend on an unapproved RFC or an open blocking PR.

---

## 6. Closing Issues (Completed, Duplicate, or Not Planned)

GitHub distinguishes between closing **as Completed** and closing **as Not Planned**:

### When to Close as Completed
- A pull request resolving the issue (`Fixes #<number>` / `Closes #<number>`) has been merged into `main`.
- A maintainer confirms the reported issue was already fixed in a recent commit (link the fixing commit/PR in a brief closing comment).

### When to Close as Duplicate
1. Search open and closed issues and PRs for the same root cause or feature request.
2. Check if the new issue adds useful logs, reproduction steps, or screenshots; if so, copy or reference them in the canonical issue.
3. Add the `duplicate` label.
4. Comment: `Duplicate of #<canonical-issue-number>. Tracking all updates there—thanks for reporting!`
5. Close as **Duplicate** (or **Not planned** if using two-state close).

### When to Close as Not Planned
Apply the relevant label (`wontfix`, `invalid`, or `question`) and close as **Not planned** when:
- **Belongs in Discussions**: The post is a usage question, troubleshooting request, general idea without actionable scope, or show-and-tell post. Redirect politely to GitHub Discussions (`Q&A`, `Ideas`, or `Show and tell`).
- **Out of Scope / Conflicts with ADRs**: Violates core project boundaries (e.g., requiring private GitHub user tokens or scraping private data, contrary to [`docs/adr/0003-public-github-data-only.md`](adr/0003-public-github-data-only.md)). Explain the rationale and link the ADR.
- **Cannot Reproduce / Stale (`question`)**: A maintainer requested reproduction steps or logs, and **14 days** passed without a reply from the author. Note that the issue can be reopened if details are provided later.
- **Invalid / Spam**: Empty, nonsensical, or automated spam submissions (`invalid` label).

### Quick Maintainer Response Templates

**Redirecting Q&A / Ideas to Discussions:**
> Thanks for reaching out! We reserve GitHub Issues for reproducible bugs and concrete implementation tasks. Please repost this in **GitHub Discussions** (`Q&A` for setup/usage help, or `Ideas` for brainstorming) when enabled, or check `SUPPORT.md` and `docs/ARCHITECTURE.md` for guidance. Closing this issue as not planned to keep the tracker focused.

**Closing a Stale `question` Issue:**
> Closing this issue as not planned since we haven't received the requested reproduction details after 14 days. If you can still reproduce this on the latest `main` branch, please comment with steps and logs and we will happily reopen it!
