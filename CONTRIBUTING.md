# Contributing to OpenSourceMate


Thank you for your interest in contributing to **OpenSourceMate**! OpenSourceMate is an open-source platform that analyzes developer profiles to recommend relevant open-source contribution opportunities. We welcome contributions from developers of all skill levels.

---


## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Prerequisites](#prerequisites)
- [Project Architecture](#project-architecture)
- [Getting Started & Local Setup](#getting-started--local-setup)
  - [Cloud Setup (GitHub Codespaces)](#cloud-setup-github-codespaces)
  - [1. Fork and Clone](#1-fork-and-clone)
  - [2. Backend Setup (FastAPI)](#2-backend-setup-fastapi)
  - [3. Frontend Setup (Next.js)](#3-frontend-setup-nextjs)
- [Environment Configuration](#environment-configuration)
- [Running Tests & Coverage](#running-tests--coverage)
- [Development Workflow](#development-workflow)
  - [Claiming an Issue](#claiming-an-issue)
  - [Issue Triage & Maintainer Playbook](#issue-triage--maintainer-playbook)
  - [Issue Assignment & Inactivity Policy](#issue-assignment--inactivity-policy)
  - [Proposing Larger Changes (RFC Process)](#proposing-larger-changes-rfc-process)
  - [Branch Naming Conventions](#branch-naming-conventions)
  - [Commit Message Guidelines](#commit-message-guidelines)
  - [Submitting a Pull Request](#submitting-a-pull-request)
- [Code Style & Standards](#code-style--standards)
- [Documentation & Translations](#documentation--translations)
- [Community & Getting Help](#community--getting-help)
- [Updating dependencies](#updating-dependencies)

---

## Not sure where to start? Read the [Label Guide](docs/LABELS.md) and check our [Roadmap](ROADMAP.md).

> 🐣 **First time contributing to open source or Git?** Check out our step-by-step [First Contribution Guide](FIRST_CONTRIBUTION.md) designed specifically for beginners!
>
> ❄️ **Participating in NWOC'26 (NJACK Winter of Code)?** Read our dedicated [NWOC'26 Participant Guide](PROGRAM_GUIDE.md) for issue levels (L1/L2/L3), scoring guidelines, assignment limits, and FAQs!

## Code of Conduct

We are committed to providing a friendly, safe, and welcoming environment for everyone, regardless of experience level, gender, sexual orientation, disability, personal appearance, body size, race, ethnicity, age, religion, or nationality.

- Be respectful and considerate of different viewpoints and experiences.
- Accept constructive criticism gracefully.
- Focus on what is best for the community and project.
- Show empathy toward other contributors.

---

## Prerequisites

Before contributing, ensure you have the following installed on your system:

- **Git** (v2.20+)
- **Python** (v3.12)
- **Node.js** (v22)
- **npm** (v10 or higher)

---

## Project Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for Mermaid diagrams and module-by-module explanations of:
- How a username flows from the frontend through the API to GitHub
- Which backend services call GitHub vs. run pure computation
- Where skill, issue, repository, and friendliness scoring happens
- What the frontend caches (`Service Worker` and `localStorage`) and how backend `TTLCache`/ETag caching works

OpenSourceMate is organized as a monorepo with separate frontend and backend directories:

Architecture decisions are recorded in [docs/adr/](docs/adr/). Read the records there
for the rationale behind the frontend, backend, and analysis data-source choices.

```text
OpenSourceMate/
├── backend/                  # FastAPI REST API
│   ├── app/
│   │   ├── api/routes/       # Route definitions (github, matching, issues, ai)
│   │   ├── services/         # Business logic (matching, skills, github client)
│   │   └── main.py           # Application entry point
│   ├── tests/                # Automated pytest unit test suite
│   ├── requirements.txt      # Python dependencies
│   └── .env.example          # Backend environment variables template
├── frontend/                 # Next.js 15 (React 19, TypeScript, Tailwind CSS)
│   ├── app/                  # App Router pages and global layouts
│   ├── components/           # Reusable UI components
│   ├── public/               # Static assets
│   ├── package.json          # Node dependencies & scripts
│   └── .env.example          # Frontend environment variables template
├── CONTRIBUTING.md           # Contributor guidelines
└── README.md                 # Project overview and documentation
```

---

## Getting Started & Local Setup

### Cloud Setup (GitHub Codespaces)

Prefer not to set up Python and Node.js locally? You can start contributing immediately in your browser or VS Code using GitHub Codespaces:

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Muskankr/OpenSourceMate)

- Dependencies and environment files are installed automatically on creation.
- Ports `3000` (frontend) and `8000` (backend) are pre-configured and forwarded automatically.
- Start the frontend: `make dev-frontend` (or `cd frontend && npm run dev`)
- Start the backend: `make dev-backend` (or `cd backend && uvicorn app.main:app --reload --port 8000`)

---

### 1. Fork and Clone

1. Fork the repository on GitHub: [Muskankr/OpenSourceMate](https://github.com/Muskankr/OpenSourceMate)
2. Clone your fork to your local machine:
   ```bash
   git clone https://github.com/<your-username>/OpenSourceMate.git
   cd OpenSourceMate
   ```
3. Add the upstream remote to stay synchronized:
   ```bash
   git remote add upstream https://github.com/Muskankr/OpenSourceMate.git
   git fetch upstream
   ```

---

### One-Command Setup with Docker & Docker Compose

If you have Docker installed, you can start the complete environment (frontend + backend with non-root containers and automated healthchecks) in one command:

```bash
# Build and start both frontend and backend
docker compose up --build

# Run in background
docker compose up -d

# Check health endpoints
curl http://localhost:8000/health
curl http://localhost:8000/ready
```

---

### 2. Backend Setup (FastAPI)

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create and activate a virtual environment:
   - **macOS / Linux:**
     ```bash
     python3 -m venv venv
     source venv/bin/activate
     ```
   - **Windows (Command Prompt / PowerShell):**
     ```bash
     python -m venv venv
     .\venv\Scripts\activate
     ```
3. Install backend dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Copy the environment configuration:
   ```bash
   cp .env.example .env     # On Windows: copy .env.example .env
   ```
5. Start the FastAPI development server:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
   The backend API will be available at `http://localhost:8000`. Interactive OpenAPI documentation is accessible at `http://localhost:8000/docs`.


### 3. Frontend Setup (Next.js)

1. In a new terminal window, navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Copy the environment configuration:
   ```bash
   cp .env.example .env.local     # On Windows: copy .env.example .env.local
   ```
3. Install dependencies:
   ```bash
   npm ci
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.


### 4. Offline Frontend Development (Mock API)

You can develop and test the frontend completely offline without running the backend server or needing a GitHub token:

- **In-App Mock Switch**: Start Next.js with recorded fixtures enabled (excluded automatically from production builds):
  ```bash
  NEXT_PUBLIC_MOCK_API=1 npm run dev
  ```
  (`NEXT_PUBLIC_USE_MOCKS=true` is also supported as an alias.)
- **Lightweight Mock Server**: Run the Node.js mock API server on port 8000:
  ```bash
  npm run mock-server
  ```

See the [Mock API Guide](docs/mock-api.md) for special usernames (`octocat`, `torvalds`, `empty`, `no-issues`, `not-found`, `rate-limited`, `server-error`).

---


## Updating dependencies

Keep dependency installations reproducible by committing the lockfiles used by the project.


### Frontend dependencies

- `frontend/package.json` defines the frontend dependencies.
- `frontend/package-lock.json` records the resolved dependency tree.
- Use `npm ci` for clean and reproducible installations.
- When adding, removing, or updating dependencies, run the appropriate `npm install` command from the `frontend/` directory.
- Commit both `package.json` and `package-lock.json` whenever dependencies change.
- Do not edit `package-lock.json` manually.


### Backend dependencies

- `backend/requirements.txt` contains runtime dependencies.
- `backend/requirements-dev.txt` contains development and testing dependencies.
- Update the appropriate requirements file when changing Python dependencies.
- Keep exact versions pinned where the existing project policy requires them.
- Commit dependency file changes together with the corresponding code changes.

After updating dependencies, install them in a clean environment and run the relevant tests before opening a pull request.
---

## Environment Configuration

### Backend (`backend/.env`)

- `GITHUB_TOKEN`: _(Optional)_ GitHub Personal Access Token (classic or fine-grained with read access to public repos). Highly recommended to avoid GitHub API rate limiting during development.
- `GITHUB_CACHE_TTL`: Cache duration in seconds (default `300`).
- `AI_API_KEY`: _(Optional)_ For AI features.

### Frontend (`frontend/.env.local`)

- `NEXT_PUBLIC_API_URL`: Backend API base URL (defaults to `http://localhost:8000`).
- `NEXT_PUBLIC_MOCK_API`: _(Optional)_ Set to `1` (or `NEXT_PUBLIC_USE_MOCKS=true`) to run offline using recorded fixtures (excluded from production builds).

---

## Running Tests & Coverage

OpenSourceMate enforces automated test suites and coverage thresholds in CI.

### Backend Tests & Coverage (pytest-cov)

Run tests and generate coverage reports:

```bash
cd backend
pytest --cov=app --cov-report=term-missing
```

- **Threshold**: Minimum **80%** line coverage.
- If coverage falls below 80% (or tests are removed without justification), CI fails loudly.
- An HTML report is output to `backend/htmlcov/` and XML to `backend/coverage.xml`.

### Frontend Tests & Coverage (Jest)

Run frontend tests and generate coverage summaries:

```bash
cd frontend
npm run test:coverage
```

- **Thresholds**: Minimum **50%** across statements, branches, functions, and lines.
- Summaries are written to `frontend/coverage/` and published in CI summaries.

### Storybook UI Component Development

OpenSourceMate maintains an isolated component library with Storybook:

```bash
cd frontend
npm run storybook          # Start Storybook dev server at http://localhost:6006
npm run build-storybook    # Build static Storybook production bundle
```

#### How to Add a Story
When creating or updating a shared UI component, add a corresponding story in `frontend/stories/`:

1. Create `<ComponentName>.stories.tsx` under `frontend/stories/`.
2. Configure component metadata using `Meta<typeof ComponentName>` with `tags: ["autodocs"]`.
3. Declare `argTypes` to provide interactive controls for its main props (e.g. `theme`, variants, states).
4. Define stories covering both Light and Dark themes:
   ```tsx
   import type { Meta, StoryObj } from "@storybook/react";
   import MyComponent from "../components/MyComponent";

   const meta: Meta<typeof MyComponent> = {
     title: "Components/MyComponent",
     component: MyComponent,
     tags: ["autodocs"],
     argTypes: {
       theme: { control: "radio", options: ["dark", "light"] },
     },
   };

   export default meta;
   type Story = StoryObj<typeof MyComponent>;

   export const DefaultDark: Story = {
     args: { theme: "dark" },
   };

   export const DefaultLight: Story = {
     args: { theme: "light" },
   };
   ```
5. Ensure the component passes accessibility checks via the `@storybook/addon-a11y` panel.

---

### Before opening a pull request

- Run backend tests and verify coverage meets the 80% threshold.
- Run frontend lint and tests (`npm run test:coverage`).
- Run relevant tests for any shared functionality you modify.
- Add regression tests for bug fixes when practical.
- If you modified `README.md`, update `README.hi.md` to keep documentation in sync.
- Report any checks you could not run, including the reason, in your pull request description.

Do not claim that a check passed unless you actually ran it successfully.

---

## Development Workflow

### Claiming an Issue

We welcome first-time contributors and experienced developers alike.

1. Browse the repository's open issues and look for tasks that match your interests and experience. Start with issues labeled `good first issue` or help wanted, when available.

2. Read the issue description and existing discussion. Check whether someone is already working on it.

3. Comment on the issue to express your interest. Briefly describe how you plan to approach the task and ask any questions you have.

4. Wait for a maintainer to confirm or acknowledge your assignment before beginning substantial work. This helps prevent duplicated effort; commenting alone does not guarantee assignment.

5. Once confirmed, create a feature branch from the latest main and reference the issue in your pull request.

If you can no longer work on a claimed issue, let the maintainers know so someone else can take it.

### Issue Triage & Maintainer Playbook

Maintainers and reviewers follow the [Maintainer Issue Triage Playbook](docs/TRIAGE.md) for:
- Redirecting questions, early ideas, and showcases to GitHub Discussions (via [`.github/DISCUSSION_TEMPLATE/`](.github/DISCUSSION_TEMPLATE/) and [`.github/ISSUE_TEMPLATE/config.yml`](.github/ISSUE_TEMPLATE/config.yml))
- Complete definitions of all issue, area, difficulty, and status labels
- Priority rules (`P0`–`P3`), the `good first issue` readiness checklist, and criteria for closing issues as duplicate or not planned

#### Issue Assignment & Inactivity Policy

To keep contribution opportunities accessible to everyone and prevent issues from being blocked indefinitely, we operate an automated inactivity policy:

- **5-Day Friendly Nudge**: If an assigned issue has no linked draft/open PR or discussion activity for **5 days**, an automated friendly reminder will be posted to check in on your progress.
- **7-Day Automatic Unassignment**: If there continues to be no update after **7 days** (or 2 days after the nudge), the issue will be automatically unassigned so other contributors can pick it up.
- **Requesting More Time (`on-hold`)**: If you need more time due to exams, travel, waiting on dependencies, or complex research, comment on the issue and request the `on-hold` label. Issues labeled `on-hold` or `blocked` are strictly exempt from automated unassignment.
- **How to Get Reassigned**: If you were unassigned but now have time to resume work, simply comment on the issue asking to be reassigned! If the issue is still open and unassigned, maintainers will gladly assign it back to you.

---

### Proposing Larger Changes (RFC Process)

Before investing time writing code for major changes, please discuss the design with maintainers using our Request for Comments (RFC) proposal process.

#### When a Proposal is Needed

- **Proposal required**: Architectural changes, new subsystems, adding new third-party dependencies, database schema migrations, breaking changes to REST APIs, or major UI/UX redesigns.
- **No proposal needed**: Routine bug fixes, documentation updates, minor UI tweaks, or adding unit tests for existing behavior.

#### How to Submit

Open a GitHub issue using the [**RFC / Proposal Template**](.github/ISSUE_TEMPLATE/proposal.yml). Detail the problem, proposed solution, alternatives, impact on API/UI, and who will implement it.

#### Review Timeline & Response

Maintainers will review the proposal and provide initial feedback within **3 to 5 business days**.

#### Approval & Implementation

1. **Consensus**: Maintainers and community members discuss technical trade-offs in the issue comments.
2. **Approval**: Once consensus is reached, a maintainer applies the `approved` label and assigns the issue. If architectural decisions are made, an ADR is recorded in [`docs/adr/`](docs/adr/).
3. **Implementation**: Only after approval, create your feature branch (`feat/<feature-name>`) and begin implementation.

For a summary table and guidelines, see the [RFC & Proposal Process Guide](docs/proposals.md).

---

### Branch Naming Conventions

Always create a new branch from `main` with a descriptive prefix and topic:

- `feat/<short-description>`: New features or enhancements (e.g. `feat/issue-filters`)
- `fix/<short-description>`: Bug fixes (e.g. `fix/rate-limit-handling`)
- `docs/<short-description>`: Documentation changes (e.g. `docs/contributing-guide`)
- `test/<short-description>`: Adding or improving tests (e.g. `test/matching-service`)
- `refactor/<short-description>`: Code refactoring without behavioral changes

```bash
git checkout -b feat/your-feature-name
```

### Commit Message Guidelines

We follow the [Conventional Commits](https://www.conventionalcommits.org/) specification (`type(scope): subject` or `type: subject`). Commit messages and PR titles directly drive our automated changelog generation and [semantic versioning](https://semver.org/) via Release Please:

- `feat:` A new user-facing feature or enhancement (**triggers a MINOR version bump**, e.g., `0.1.0` → `0.2.0`)
- `fix:` A bug fix (**triggers a PATCH version bump**, e.g., `0.1.0` → `0.1.1`)
- `perf:` A performance improvement (**triggers a PATCH version bump**)
- `docs:` Documentation updates only
- `test:` Adding or correcting tests
- `refactor:` Code improvements that neither fix a bug nor add a feature
- `style:` Formatting, whitespace, or missing semicolon changes
- `chore:` Tooling, dependency, or configuration updates
- `ci:` Continuous Integration workflow and pipeline updates
- `build:` Build system or external dependency updates
- `revert:` Reverting a previous commit or PR

**Breaking Changes**:
Add an exclamation mark `!` before the colon (e.g., `feat(api)!: change user endpoint response format`) or include `BREAKING CHANGE:` in the commit message body/footer to indicate a breaking change (**triggers a MAJOR version bump**, e.g., `0.1.0` → `1.0.0`).

Examples:

- `feat(ui): add mobile navigation menu and drawer`
- `fix(backend): handle 403 GitHub API rate limits gracefully`
- `docs: add comprehensive CONTRIBUTING.md guide`
- `chore(deps): bump next from 16.4.5 to 16.4.6`
- `feat(api)!: drop legacy v0 endpoints`

### Submitting a Pull Request

1. Push your branch to your GitHub fork:
   ```bash
   git push origin feat/your-feature-name
   ```
2. Open a Pull Request from your branch to `Muskankr/OpenSourceMate:main`.
3. Give the pull request a title in the Conventional Commits format (see [PR titles](#pr-titles) below).
4. Provide a clear and detailed PR description:
   - What changes were made and why
   - Related issues (use keywords like `Fixes #123` or `Closes #456`)
   - How the changes were tested locally
   - Screenshots or GIFs for any UI changes
5. Respond to feedback and make any requested revisions.

#### PR titles

Because pull requests are merged via squash commits, the PR title becomes the commit message on the `main` branch. Therefore, the title of every pull request must strictly follow the Conventional Commits format:
`type: short summary` or `type(scope): short summary`.

- **Allowed types**: `feat`, `fix`, `docs`, `test`, `refactor`, `style`, `chore`, `ci`, `build`, `perf`, `revert`.
- The scope in parentheses is optional and the summary must not be empty. Add `!` before the colon for a breaking change, e.g. `feat(api)!: rename the health endpoint`.
- **Good**: `feat(ui): add mobile navigation menu`, `fix(backend): handle 403 GitHub API rate limits`, `docs: update deployment guide`.
- **Bad**: `Update stuff`, `Feat: add menu` (the type must be lowercase), `fix:handle errors` (a space is required after the colon).

The **PR Title Check** workflow (`.github/workflows/pr-title.yml`) automatically checks this on every pull request (`opened`, `edited`, `synchronize`, `reopened`). If the title does not conform, the check fails with a helpful diagnostic message explaining the required format and allowed types. To fix it, edit the title on GitHub; the check runs again automatically. Dependabot pull requests and automated release PRs are skipped.

#### Automated PR Labeling (Area & Size)

Pull requests are automatically categorized by domain area and code diff size when opened, reopened, synchronized, or marked ready for review via `.github/workflows/labeler.yml`:

##### 1. Area Labels (`.github/labeler.yml`)
Mapped by changed file paths via GitHub's `actions/labeler`:

| Label | Scope / Path Patterns |
| :--- | :--- |
| `frontend` | User interface, components, pages, styling, mocks, tests (`frontend/**`) |
| `backend` | FastAPI server logic, REST routes, schemas, services, tests (`backend/**`) |
| `docs` / `documentation` | Guides, Markdown documentation, issue/PR templates (`docs/**`, `*.md`, `.github/PULL_REQUEST_TEMPLATE.md`) |
| `CI` / `devops` | Workflows, GitHub actions, Docker, container configurations (`.github/workflows/**`, `Dockerfile*`, `.github/labeler.yml`, etc.) |

If a pull request touches multiple areas (e.g. both frontend and backend), all relevant area labels are applied automatically.

##### 2. Size Labels (Changed Lines)
Assigned by total lines of code changed (additions + deletions, excluding lockfiles):

| Label | Lines Changed | Description |
| :--- | :--- | :--- |
| `size/XS` | 0 – 9 lines | Tiny fixes, typos, one-line patches |
| `size/S` | 10 – 49 lines | Small fixes, minor component adjustments |
| `size/M` | 50 – 249 lines | Medium features, targeted components, bug fixes with tests |
| `size/L` | 250 – 799 lines | Large features or major refactoring |
| `size/XL` | 800+ lines | Very large architectural additions (consider splitting into smaller PRs) |

##### 3. Security & Fork Safety
- The labeler workflow triggers on `pull_request_target` with least-privilege token permissions (`contents: read`, `pull-requests: write`).
- It does **not** check out or execute arbitrary code from untrusted forks.
- All actions are pinned to immutable 40-character commit SHAs for supply chain integrity.
- Draft pull requests are skipped until marked "Ready for review".

### Dependency Updates & Review Policy

OpenSourceMate uses [Dependabot](https://docs.github.com/en/code-security/dependabot) to keep dependencies secure and up to date across the frontend, backend, and GitHub Actions workflows.

#### 1. Update Schedule & Grouping Configuration
Configured in [`.github/dependabot.yml`](.github/dependabot.yml):
- **Schedule**: Weekly on Mondays at 06:00 UTC.
- **Grouped Updates**: Minor and patch updates are automatically batched into weekly grouped PRs to minimize noise and review fatigue:
  - `frontend-minor-and-patch`: npm packages in `/frontend` (`chore(deps): ...`, labeled `dependencies`, `frontend`).
  - `backend-minor-and-patch`: pip packages in `/backend` (`chore(deps): ...`, labeled `dependencies`, `backend`).
  - `github-actions-minor-and-patch`: GitHub Actions in `/.github/workflows` (`chore(ci): ...`, labeled `dependencies`, `ci`).
- **Open PR Limit**: Capped at 5 open pull requests per ecosystem.
- **Major Updates**: Major version bumps remain un-grouped so that potential breaking changes can be evaluated and tested in isolation.

#### 2. Action Pinning & SHA Maintenance
- **Immutable SHA Pinning**: All GitHub Actions in `.github/workflows/` must be pinned to full 40-character commit SHAs with a trailing version tag comment (e.g., `uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2`).
- **Automated SHA Maintenance**: Dependabot detects SHA-pinned actions and automatically opens pull requests updating both the commit SHA and the inline `# vX.Y.Z` comment when new action releases are published.
- **Supply Chain Security**: SHA pinning prevents tag-mutability attacks and guarantees reproducible, tamper-proof CI workflows.

#### 3. Review & Merge Guidelines
1. **Automated CI Validation**:
   - Every dependency PR must pass all checks in `.github/workflows/ci.yml` (linting, type checking, unit tests, and builds).
   - Security scans in `.github/workflows/security.yml` (`npm audit`, `pip-audit`, Bandit, CodeQL) must pass without high or critical findings.
2. **Reviewing Grouped Minor & Patch Updates**:
   - Verify that all CI checks pass.
   - Inspect package release notes in the Dependabot PR description for any deprecations or unexpected runtime behavior changes.
   - Squash-merge into `main`.
3. **Reviewing Major Version Updates**:
   - Review breaking changes and migration guides from the library maintainers.
   - Test locally (`npm test`, `pytest`, and local smoke test).
   - Verify backward compatibility and update documentation before merging.
4. **Security Advisories (CVEs)**:
   - Security-related PRs from Dependabot security alerts take precedence over routine weekly updates.
   - For detailed triage instructions, see [docs/security-scanning.md](docs/security-scanning.md) and [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md).

### Automated Releases & Changelog Generation

OpenSourceMate uses [Release Please](https://github.com/googleapis/release-please) to fully automate changelog generation and semantic releases.

- **Automated Changelog**: You do **not** need to manually edit `CHANGELOG.md`. When PRs with Conventional Commit titles are merged into `main`, Release Please parses the commit titles and categorizes them automatically (e.g., Features, Bug Fixes, Documentation, Performance Improvements).
- **Release Pull Requests**: On push to `main`, the `release-please.yml` workflow runs. If release-triggering changes (`feat`, `fix`, or breaking changes) are present since the last release, Release Please opens (or updates) an ongoing release PR titled `chore(main): release x.y.z`. This PR automatically bumps version numbers across `frontend/package.json`, `pyproject.toml`, and `backend/pyproject.toml`, and appends formatted changelog entries to `CHANGELOG.md`.
- **Publishing Releases**: When maintainers merge the release PR into `main`, Release Please automatically creates the corresponding GitHub Release and tags the repository (`vX.Y.Z`).

---

## Code Style, Linting & Pre-Commit Hooks

We enforce automated code formatting and static analysis using pre-commit, Ruff (backend), and Prettier/ESLint (frontend).

### Setting Up Pre-Commit Hooks

1. Install development dependencies and the pre-commit git hook:

   ```bash
   cd backend
   pip install -r requirements-dev.txt
   pre-commit install
   ```

2. Run pre-commit across all files manually:
   ```bash
   pre-commit run --all-files
   ```

Pre-commit runs automatically before each commit, checking for trailing whitespace, newline endings, valid YAML, Ruff linting/formatting, Prettier formatting, and ESLint checks on staged frontend files.

### Backend (Python / FastAPI)

- **Linter & Formatter**: [Ruff](https://docs.astral.sh/ruff/) configured in `pyproject.toml` and exposed via `backend/Makefile`.
- Run linter: `cd backend && make lint` (or `ruff check backend`)
- Run formatter: `cd backend && make format` (or `ruff format backend`)
- Run tests: `pytest`

### Frontend (Next.js / TypeScript)

- **Formatter**: [Prettier](https://prettier.io/) configured in `.prettierrc`.
  - Format files: `npm run format`
  - Check formatting: `npm run format:check`
- **Linter**: ESLint configured with Next.js rules (`npm run lint`).
- **Type Checking**: TypeScript compiler (`npx tsc --noEmit`).
- **Tests**: Jest test suite (`npm test -- --ci`).

For full details, refer to the [Linting and Formatting Guide](docs/linting-and-formatting.md).

---

## Code Style & Standards

- **Python**: Follow [PEP 8](https://peps.python.org/pep-0008/) style guidelines. Use type hints where appropriate.
- **TypeScript / React**: Use functional components with TypeScript types. Ensure code passes `npm run lint` with zero errors.
- **Tailwind CSS**: Follow mobile-first responsive utilities and adhere to the project's dark theme palette.
- **Accessibility & Motion (WCAG 2.2 Criterion 2.3.3)**:
  - Respect the user's motion preferences (`prefers-reduced-motion`).
  - Never introduce animations, spinning loaders, keyframe movements, or transitions without providing a reduced-motion fallback. Use Tailwind's `motion-reduce:*` variants (e.g. `motion-reduce:transition-none`, `motion-reduce:animate-none`, `motion-reduce:transform-none`) or wrap animations in `@media (prefers-reduced-motion: no-preference)`.
  - For JavaScript programmatic scrolling (`window.scrollTo` or `element.scrollIntoView`), always check `window.matchMedia("(prefers-reduced-motion: reduce)").matches` and set `behavior: "auto"` when reduced motion is preferred.

---

## Documentation & Translations

OpenSourceMate maintains multilingual documentation:

- The project documentation is maintained in English ([`README.md`](README.md)) and Hindi ([`README.hi.md`](README.hi.md)).
- **Keep both files in sync**: Whenever you update, add, or modify sections in `README.md`, you must also make the corresponding update in `README.hi.md`.
- Keep commands, code snippets, file paths, URLs, and environment variable names in English across both files.

---

## Community & Getting Help

If you have questions, run into issues, or want to discuss ideas:

- Read our [Support Guide](SUPPORT.md) on where to ask questions (Discussions vs Issues), what details to provide, and where not to post secrets.
- Start or join a conversation in [GitHub Discussions](https://github.com/Muskankr/OpenSourceMate/discussions).
- Check [GOVERNANCE.md](GOVERNANCE.md) to learn about contributor roles, the decision-making process, conflict resolution, and moving from contributor to reviewer/maintainer.
- For security vulnerabilities, review [SECURITY.md](SECURITY.md).

Thank you for contributing to OpenSourceMate!
