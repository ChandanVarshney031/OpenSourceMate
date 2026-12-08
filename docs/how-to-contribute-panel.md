# How to Contribute Panel Architecture & Contributor Guide

## 1. Overview

Many newcomers find a great beginner-friendly open-source issue but hesitate because they are unfamiliar with the standard GitHub contribution workflow. To bridge this gap, OpenSourceMate provides a dedicated **"How to contribute"** panel on every recommended issue card.

The panel walks contributors through actionable, step-by-step guidance:
1. **Read CONTRIBUTING.md**: Direct link to the repository's contributing guidelines when present.
2. **Comment & Wait for Assignment**: Explicit reminder to comment on the issue and wait to be assigned before starting work where the project asks for it, avoiding duplicate effort.
3. **Fork & Branch**: Forking on GitHub, cloning locally, and creating a clean feature branch.
4. **Implement & Test**: Writing changes and verifying test suites locally.
5. **Commit, Push & Open PR**: Pre-formatted commit message and branch push command, plus opening a pull request that automatically references the issue (e.g. `Closes #42`).

---

## 2. Requirements & Acceptance Criteria

- **Issue and Repository Pre-filled Commands**: Example git commands automatically extract and inject the repository name and issue number (e.g., `git checkout -b fix/issue-42`, `git commit -m "fix: resolve #42"`).
- **One-Click Copy**: Commands include accessible copy buttons providing immediate visual confirmation ("Copied!").
- **Collapsed by Default**: To keep the issue recommendation list clean and scannable, each panel collapses by default until toggled by the user.
- **Resilient to Missing CONTRIBUTING Files**: Missing, unlinked, or private contributing documents never cause runtime errors or broken UI; the step is safely omitted while remaining steps function normally.
- **Progress Persistence**: Step completions are stored in `localStorage` keyed by repository and issue ID (`opensourcemate_first_pr_checklist:<repo>:<id>`), allowing developers to return to where they left off.

---

## 3. Component Architecture

### `frontend/components/HowToContributePanel.tsx`
- **Toggle Button**: Rendered with `data-testid="how-to-contribute-toggle"` and `data-testid="start-contributing-toggle"` for complete backward-compatibility.
- **Collapsible Container**: Rendered with `data-testid="how-to-contribute-panel"` and `data-testid="first-pr-checklist-panel"`.
- **Step List**: Interactive checkboxes with step titles, descriptions, contextual links, prefilled code snippets, and copy buttons.
- **Dark & Light Mode Support**: Styled using Tailwind CSS classes with seamless support for light, dark, and system themes.

### `frontend/utils/firstPrChecklist.ts`
- `extractIssueNumber(issueUrl, fallbackId)`: Extracts the issue number from standard GitHub issue URLs (`/issues/123`), safely falling back to provided IDs without throwing errors.
- `buildChecklistLinks(repository, issueUrl, hasContributing)`: Resolves canonical URLs for CONTRIBUTING.md, repository fork, issue comment field, and PR comparison.
- `buildGitCommands(repository, issueNumber)`: Generates copyable commands with both combined (`cloneAndBranch`, `commitAndPush`) and individual (`clone`, `branch`, `commit`, `push`) strings.
- `buildFirstPrSteps(options)`: Compiles the 4–5 workflow steps, conditionally omitting the contributing guide step when `hasContributing` is false or unavailable.
- `loadChecklistProgress` / `saveChecklistProgress`: Manages `localStorage` persistence.

---

## 4. Example Pre-filled Git Commands

For an issue `octocat/hello-world#42`:

```bash
# Clone fork and create branch:
git clone https://github.com/<your-username>/hello-world.git && cd hello-world && git checkout -b fix/issue-42

# Commit changes and push:
git add . && git commit -m "fix: resolve #42" && git push -u origin fix/issue-42
```

---

## 5. Testing & Verification

- `frontend/__tests__/firstPrChecklist.test.tsx`:
  - Validates command generation, link resolution, and URL parsing.
  - Tests default collapsed state and user expansion.
  - Tests step completion checkboxes and localStorage persistence.
  - Tests missing CONTRIBUTING files resilience.
  - Verifies reminder to comment and wait for assignment.
- `frontend/__tests__/IssueCard.test.tsx`:
  - Verifies integration inside the issue card component, default collapsed rendering, and expanding with prefilled repository commands.
