# OpenSourceMate


**English** | [हिन्दी](README.hi.md)


[![CI](https://github.com/Muskankr/OpenSourceMate/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Muskankr/OpenSourceMate/actions/workflows/ci.yml)
[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Muskankr/OpenSourceMate)
[![Coverage](https://img.shields.io/badge/Coverage-85%25-brightgreen.svg)](#run-the-backend-tests)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/Muskankr/OpenSourceMate?style=flat&logo=github)](https://github.com/Muskankr/OpenSourceMate/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/Muskankr/OpenSourceMate?style=flat&logo=github)](https://github.com/Muskankr/OpenSourceMate/network/members)
[![Open Issues](https://img.shields.io/github/issues/Muskankr/OpenSourceMate?style=flat&logo=github)](https://github.com/Muskankr/OpenSourceMate/issues)
[![Deployment](https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel)](https://open-source-mate-tawny.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi)](https://fastapi.tiangolo.com/)


> **Find open-source opportunities that match your skills.**


OpenSourceMate is an AI-powered open-source contribution discovery platform that analyzes a developer's public GitHub profile and technical experience to help identify meaningful contribution opportunities.

The project is being developed with a focus on making open-source contribution discovery easier for developers and newcomers.

> ❄️ **NWOC'26 Contributors:** Check out our [NWOC'26 Participant Guide](PROGRAM_GUIDE.md) to learn how to claim issues, issue difficulty levels (L1/L2/L3), scoring, and review timelines!


---


## 📑 Table of Contents


- [✨ Current Features](#-current-features)
  - [🔎 GitHub Profile Analysis](#-github-profile-analysis)
  - [🧠 Technical Skill Analysis](#-technical-skill-analysis)
  - [👥 Contributors Wall](#-contributors-wall)
  - [🎯 Contribution Discovery — Coming Next](#-contribution-discovery--coming-next)
- [🖼️ Screenshots](#%EF%B8%8F-screenshots)
- [🏗️ Project Structure](#%EF%B8%8F-project-structure)
- [🛠️ Tech Stack](#%EF%B8%8F-tech-stack)
- [🚀 Getting Started](#-getting-started)
  - [Develop in GitHub Codespaces](#develop-in-github-codespaces)
  - [🐳 Run with Docker Compose (Single Command)](#-run-with-docker-compose-single-command)
  - [Prerequisites](#prerequisites)
  - [1. Clone the repository](#1-clone-the-repository)
  - [2. Run the frontend](#2-run-the-frontend)
  - [3. Run the backend](#3-run-the-backend)
  - [Run the backend tests](#run-the-backend-tests)
- [🌐 Hosting & Deployment](docs/DEPLOYMENT.md)
- [📡 API Endpoints & Error Handling](#-api-endpoints--error-handling)
  - [Health Check](#health-check)
  - [Unified Error Format](#unified-error-format)
- [Environment Variables](#environment-variables)
  - [Key Guidelines](#key-guidelines)
  - [Setup Instructions](#setup-instructions)
  - [Supported Environment Variables](#supported-environment-variables)
- [🧩 How It Works](#-how-it-works)
- [❓ Help & FAQ](docs/FAQ.md)
- [🧹 Code Quality, Linting & Pre-Commit](#-code-quality-linting--pre-commit)
- [🤝 Contributing](#-contributing)
- [👥 Contributors](#-contributors)
- [🐛 Issues & Feature Requests](#-issues--feature-requests)
- [💬 Support](#-support)
- [🏛️ Governance](#%EF%B8%8F-governance)
- [🔒 Security](#-security)
- [📚 Project Vision](#-project-vision)
- [🌱 Contributing Areas](#-contributing-areas)
- [📄 License](#-license)
- [⭐ Support the Project](#-support-the-project)
- [👩‍💻 Author](#-author)

---

## ✨ Current Features

### 🔎 GitHub Profile Analysis

Enter a public GitHub username and OpenSourceMate retrieves useful profile information such as:

- GitHub username
- Name and bio
- Public repository count
- Followers and following
- Link to the GitHub profile


### 🧠 Technical Skill Analysis

OpenSourceMate analyzes the user's public GitHub repositories to identify technical skills and shows:

- Detected technologies/languages
- Repository count associated with each skill
- Skill distribution
- Number of repositories analyzed



### 👥 Contributors Wall

OpenSourceMate celebrates its open-source community with a live Contributors Wall on the homepage. It fetches contributor data from the public GitHub Contributors API and:

- Displays contributor avatars and usernames, individual contribution counts, and links to GitHub profiles.
- Filters bot accounts, anonymous entries, and duplicates.
- Provides loading and empty states, plus a retry option for API errors and rate limits.
- Uses a responsive layout for mobile and desktop screens.


### 🎯 Contribution Discovery — Coming Next

The next stage of OpenSourceMate is focused on connecting a developer's technical profile with open GitHub issues.

Planned capabilities include:

- Skill-based issue matching
- Personalized issue recommendations
- Contribution compatibility analysis
- Beginner-friendly issue discovery
- Repository and issue context
- Contribution opportunity ranking

> Features marked as planned are part of the project's roadmap and may not be available yet. See [ROADMAP.md](ROADMAP.md) for full milestones, feature statuses, and community planning.

---


## 🖼️ Screenshots

### Dashboard

<img width="1302" height="726" alt="Dashboard" src="https://github.com/user-attachments/assets/ba5ac505-b7c3-4c32-a438-afe194e31942" />

### How It Works

<img width="1257" height="723" alt="How it works" src="https://github.com/user-attachments/assets/908d7b73-7283-4903-83bf-4e0950fa2ee9" />

### Analyze Profile

<img width="1213" height="727" alt="Analyze Profile" src="https://github.com/user-attachments/assets/a115a54f-6359-4db9-83d1-647e28e4167a" />

---


## 🏗️ Project Structure

```text
OpenSourceMate/
│
├── backend/
│   ├── API and server-side logic
│   ├── GitHub integration
│   ├── developer profile analysis
│   └── skill analysis
│
├── frontend/
│   ├── Next.js application
│   ├── GitHub profile analyzer UI
│   ├── technical skill visualization
│   └── contribution discovery interface
│
├── docs/
│   └── Architecture, component guides, and specifications
│
└── README.md
```

> 📖 For detailed system design, Mermaid request-flow/scoring diagrams, backend service boundaries, and caching architecture, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (and [ARCHITECTURE.md](ARCHITECTURE.md)).

---



## 🛠️ Tech Stack

### Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS

### Backend

- Python
- FastAPI
- Uvicorn
- Pydantic

### AI / Data

The backend is being developed with an AI/data ecosystem that includes technologies such as:

- Google GenAI
- OpenAI-compatible tooling
- Sentence Transformers
- Transformers
- spaCy
- PyTorch

### Developer & Integration Tools

- GitHub APIs
- GitPython
- REST APIs

---


## 🚀 Getting Started

### Develop in GitHub Codespaces

You can develop OpenSourceMate entirely in your browser or through VS Code with zero local setup required:

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Muskankr/OpenSourceMate)

1. Click the **Open in GitHub Codespaces** button above (or select **Code > Codespaces > Create codespace on main** on GitHub).
2. The devcontainer automatically installs Python 3.12, Node.js 22, all backend and frontend dependencies, and sets up your default environment files.
3. Once the Codespace starts, run both applications in the integrated terminal:
   - **Frontend**: `make dev-frontend` (opens automatically in preview on port `3000`)
   - **Backend**: `make dev-backend` (FastAPI server on port `8000`)
   - **Run tests**: `make test` (or `make test-backend` / `make test-frontend`)

---

### Develop with Docker (One Command)

You can run both the frontend and backend with a single command using Docker and Docker Compose with zero local toolchain dependencies:

```bash
docker compose up --build
```

- **Frontend**: `http://localhost:3000`
- **Backend API**: `http://localhost:8000`
- **Health check (Liveness)**: `http://localhost:8000/health`
- **Readiness check (Upstream GitHub)**: `http://localhost:8000/ready`
- **Interactive OpenAPI docs**: `http://localhost:8000/docs`

Containers run safely as non-root users and automatically wire environment variables from `.env.example`.

---

### Prerequisites

Make sure you have the following installed:

- Git
- Node.js
- npm
- Python 3.x

---

## 1. Clone the repository

```bash
git clone https://github.com/Muskankr/OpenSourceMate.git
cd OpenSourceMate
```

---

## 2. Run the frontend

```bash
cd frontend
npm install
```

Configure environment variables (optional for local development, defaults to `http://localhost:8000`):

### Windows (PowerShell)

```powershell
Copy-Item .env.example .env.local
```

### macOS / Linux

```bash
cp .env.example .env.local
```

Start the frontend development server:

```bash
npm run dev
```

The frontend will be available at:

```text
http://localhost:3000
```

### Offline Frontend Mock Mode (No Backend or GitHub Token Needed)

To work on the UI without running the Python backend, network access, or a GitHub token, start the dev server with `NEXT_PUBLIC_MOCK_API=1` (or set it in `frontend/.env.local`; `NEXT_PUBLIC_USE_MOCKS=true` is also supported):

```bash
cd frontend
NEXT_PUBLIC_MOCK_API=1 npm run dev
```

Mock handlers reuse recorded repository/profile fixtures in `fixtures/` and are automatically stripped from production builds (`NODE_ENV === "production"`). Search these special usernames in mock mode to preview specific UI states:

| Username | Scenario |
|---|---|
| `octocat`, `tiangolo`, `torvalds`, `gaearon` | Populated profiles, skills, repositories, and matched issues |
| `empty`, `empty-results` | Valid profile with zero repositories, skills, or matched issues (empty state) |
| `no-issues` | Populated profile and skills with zero matched issues |
| `newbie-contributor`, `forks-only-dev` | Recorded fixtures for zero-repo and fork-only GitHub accounts |
| `not-found`, `404` | HTTP `404` GitHub user not found error state |
| `rate-limited`, `403`, `429` | Rate limit exceeded state with `X-RateLimit-Reset` |
| `server-error`, `500` | HTTP `500` internal server error state |

See [docs/mock-api.md](docs/mock-api.md) for all mocked routes and standalone `npm run mock-server` usage.

---

## 3. Run the backend

Open a second terminal:

```bash
cd backend
```

Create and activate a virtual environment:

### Windows

```bash
python -m venv venv
venv\Scripts\activate
```

### macOS / Linux

```bash
python3 -m venv venv
source venv/bin/activate
```

Configure environment variables (optional, see [Environment Variables](#environment-variables)):

### Windows (PowerShell)

```powershell
Copy-Item .env.example .env
```

### macOS / Linux

```bash
cp .env.example .env
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the FastAPI backend server:

```bash
uvicorn app.main:app --reload --port 8000
```

The backend API will be available at:

```text
http://localhost:8000
```

Interactive OpenAPI documentation (Swagger UI) is accessible at `http://localhost:8000/docs`.

API documentation defaults off in production. Set `API_DOCS_ENABLED=true` only when you intend to expose it; `false` also disables it in development. [Documentation policy and offline schema check](docs/api-v1-and-openapi-docs.md).

For automated schema-based property testing, see [API Contract Testing with Schemathesis](docs/schemathesis-api-contract-testing.md).

For curl, Python and JavaScript examples of every endpoint, plus a Bruno request collection, see [API Usage Examples](docs/api-usage-examples.md).

### Run the backend tests

The tests mock the GitHub API, so no network or token is needed.

```bash
pip install -r requirements-dev.txt
pytest --cov=app --cov-report=term-missing
```

Run property-based OpenAPI contract tests:

```bash
pytest tests/test_schemathesis_contract.py -v
```

A minimum 80% coverage threshold is enforced by CI.

> Backend setup is currently evolving. More detailed setup instructions and environment configuration will be documented as the project develops.

---

## 💻 Terminal CLI Interface

OpenSourceMate includes an installable command-line interface (CLI) to query recommendations directly from the terminal or automate discovery in scripts and workflows.

### Installation

Install the package in editable mode from the `backend/` directory:

```bash
cd backend
pip install -e .
```

### Usage

Run recommendations using either the console script `opensourcemate` or the module execution `python -m opensourcemate`:

```bash
# Recommended issues formatted as an aligned terminal table
opensourcemate recommend <username>
# or
python -m opensourcemate recommend <username>
```

#### Options & Flags

| Flag | Description | Default |
|---|---|---|
| `--limit, -n <int>` | Maximum number of top recommendations to display | `10` |
| `--language, -l <string>` | Filter recommendations by programming language (e.g. `python`, `typescript`) | None |
| `--json` | Output results in structured JSON format | `false` |
| `--token <string>` | GitHub Personal Access Token (can also be provided via `GITHUB_TOKEN` env var) | None |

#### Examples

```bash
# Retrieve top 5 matches for a user
opensourcemate recommend octocat --limit 5

# Filter for Python issues
opensourcemate recommend octocat --language Python

# Output as valid JSON (piped to jq or files)
opensourcemate recommend octocat --json > recommendations.json

# Provide a personal GitHub token to avoid rate limits
GITHUB_TOKEN=ghp_yourToken opensourcemate recommend octocat
```

> 🔒 **Security Notice**: Tokens are read securely from the environment or flag and are never printed or leaked in output or error messages.

---

## 🌐 Hosting & Deployment

Want to host your own instance of **OpenSourceMate**? Follow our [Deployment & Self-Hosting Guide](docs/DEPLOYMENT.md) for step-by-step free-tier instructions (**Vercel** for the frontend, **Render** or **Railway** for the backend, plus Docker Compose), all required environment variables, and a **GitHub Token & CORS Checklist**.

| Service | Free-Tier Host | One-Click Deploy |
|---|---|---|
| **Backend** (FastAPI) | Render (via [`render.yaml`](render.yaml)) | [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Muskankr/OpenSourceMate) |
| **Backend** (FastAPI) | Railway (Root Dir `backend`) | [![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/new) |
| **Frontend** (Next.js) | Vercel (Root Dir `frontend`) | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FMuskankr%2FOpenSourceMate&root-directory=frontend&env=NEXT_PUBLIC_API_URL,NEXT_PUBLIC_SITE_URL&envDescription=URL%20of%20your%20deployed%20FastAPI%20backend%20and%20frontend%20site&project-name=opensourcemate-frontend&repository-name=opensourcemate) |

---

## ⚡ Root Development Commands (Makefile & PowerShell)

For developer convenience, common tasks can be run directly from the repository root using `make` (macOS/Linux) or the PowerShell helper script (Windows):

| Task                         | macOS / Linux (`make`) | Windows PowerShell (`.\scripts\dev.ps1`) |
| ---------------------------- | ---------------------- | ---------------------------------------- |
| **Install all dependencies** | `make install`         | `.\scripts\dev.ps1 install`              |
| **Run frontend dev server**  | `make dev-frontend`    | `.\scripts\dev.ps1 dev-frontend`         |
| **Run backend dev server**   | `make dev-backend`     | `.\scripts\dev.ps1 dev-backend`          |
| **Run all linters**          | `make lint`            | `.\scripts\dev.ps1 lint`                 |
| **Run code formatters**      | `make format`          | `.\scripts\dev.ps1 format`               |
| **Run all tests**            | `make test`            | `.\scripts\dev.ps1 test`                 |
| **Run backend tests**        | `make test-backend`    | `.\scripts\dev.ps1 test-backend`         |
| **Run frontend tests**       | `make test-frontend`   | `.\scripts\dev.ps1 test-frontend`        |
| **Clean cache files**        | `make clean`           | `.\scripts\dev.ps1 clean`                |

---

## 📡 API Endpoints & Error Handling

All backend responses are serialized with Pydantic serializers, and error responses conform to a unified error shape.

### Health Check

```http
GET /api/health/
GET /api/health
```

Returns the service health status and version.

**Response (`200 OK`):**

```json
{
  "status": "healthy",
  "service": "OpenSourceMate API",
  "version": "0.1.0"
}
```

```http
GET /api/health/diagnostics
```

Returns detailed diagnostic metrics including GitHub API connectivity and cache performance.

### Structured Logging & Metrics (Issue #452)

- **Request ID Tracking**: Every HTTP request receives or preserves an `X-Request-ID` header. The request ID is passed through ContextVars to every log line emitted during the request's lifecycle.
- **Structured JSON Logs**: When `LOG_JSON_FORMAT=true` (default), all logs are output as machine-readable JSON containing timestamp, log level, logger name, module/line number, message, request ID, and sanitized structured metadata.
- **Sensitive Data Redaction**: Tokens (e.g. `ghp_*`, `Bearer *`, `github_token`, passwords) are masked as `[REDACTED_TOKEN]` or `[REDACTED]` and never printed in standard or error output.
- **Metrics Endpoint (`/metrics`)**: Disabled by default. When enabled via `METRICS_ENABLED=true`, provides aggregated runtime metrics:
  ```json
  {
    "requests": {
      "total": 128,
      "by_status": { "200": 124, "404": 4 },
      "by_endpoint": { "GET /api/health": 40, "GET /api/v1/matching/users/octocat/issues": 88 },
      "latency_ms": { "average": 42.15, "min": 1.2, "max": 240.5 }
    },
    "github": {
      "requests_total": 52,
      "errors_total": 0,
      "rate_limit_errors": 0,
      "timeouts": 0,
      "upstream_5xx_errors": 0,
      "average_latency_ms": 115.3,
      "last_rate_limit_remaining": 4948
    }
  }
  ```

### Unified Error Format

All error responses across all API endpoints return a standardized JSON structure with machine-readable error codes and human-readable messages:

```json
{
  "error": {
    "code": "INVALID_USERNAME",
    "message": "Invalid GitHub username '-octocat'. GitHub usernames must be 1-39 characters, contain only alphanumeric characters or single hyphens, and cannot start or end with a hyphen.",
    "details": {
      "username": "-octocat"
    }
  },
  "detail": "Invalid GitHub username '-octocat'. GitHub usernames must be 1-39 characters, contain only alphanumeric characters or single hyphens, and cannot start or end with a hyphen."
}
```

Common error codes:

- `INVALID_USERNAME` (HTTP 400): Username violates GitHub format constraints.
- `NOT_FOUND` (HTTP 404): Requested GitHub user or resource not found.
- `VALIDATION_ERROR` (HTTP 422): Request parameters or body payload failed schema validation.
- `RATE_LIMIT_EXCEEDED` (HTTP 429): Upstream GitHub rate limit reached; includes `reset_at` timestamp.
- `INTERNAL_SERVER_ERROR` (HTTP 500): Unhandled exception during processing.

---

## ⚡ Performance & Bundle Budgets (Issue #454)

Continuous integration runs automated checks to protect application performance and prevent silent bundle bloat:

- **Lighthouse CI**: Audits performance, accessibility, and best practices for the homepage and results view (`frontend/lighthouserc.json`).
- **JavaScript Bundle Size Check**: Fails the build if any page's generated script payload exceeds the size threshold configured in `frontend/bundle-budget.json`.
- **Updating Budgets**: See [docs/PERFORMANCE_BUDGETS.md](docs/PERFORMANCE_BUDGETS.md) for how to run audits locally and update budgets.

---

## Environment Variables

OpenSourceMate uses environment variables to configure the Next.js frontend and FastAPI backend.

### Key Guidelines

- **Zero-credential local setup**: All variables have safe defaults. You can run the entire frontend and backend locally without supplying any external API keys or tokens.
- **Optional features**: Integrations such as higher GitHub API rate limits, AI-assisted issue analysis, and semantic matching are optional. If you wish to test or develop these features, you can provide your own credentials.
- **Secret security**: **Never commit `.env` or `.env.local` files, API keys, passwords, or personal access tokens to Git.** These files are ignored by `.gitignore`.

### Setup Instructions

To configure your local environment:

1. **Copy `backend/.env.example` to `backend/.env`:**
   - Windows (PowerShell): `Copy-Item backend\.env.example backend\.env`
   - macOS / Linux: `cp backend/.env.example backend/.env`
2. **Copy `frontend/.env.example` to `frontend/.env.local`:**
   - Windows (PowerShell): `Copy-Item frontend\.env.example frontend\.env.local`
   - macOS / Linux: `cp frontend/.env.example frontend/.env.local`
     _(Note: Next.js loads environment variables from `.env`, `.env.development`, and `.env.local`. For local development, copying to `.env.local` is recommended because it takes precedence and is excluded from source control by default)._
3. **Replace placeholder values with your own credentials:**
   - Edit the newly created `.env` files and replace placeholder values with your own API keys or tokens (e.g., `GITHUB_TOKEN` for higher rate limits or `AI_API_KEY` for AI analysis).
4. **Configure the correct backend API URL:**
   - Verify `NEXT_PUBLIC_API_URL` in `frontend/.env.local` points to your backend instance (`http://localhost:8000` for local development).
5. **Never commit actual `.env` files or credentials:**
   - Ensure local `.env` and `.env.local` files remain uncommitted and untracked.

### Supported Environment Variables

| Variable | Location | Required | Description |
|---|---|---|---|
| `ENVIRONMENT` | `backend/.env` | Dev: No, Prod: No | Target runtime environment: `development` (default), `production`, or `testing`. Controls security assertions and defaults. |
| `DEBUG` | `backend/.env` | Dev: No, Prod: No | Enables FastAPI debug mode. In development, defaults to `True`. In production, strictly defaults to `False` (setting `True` in production fails loudly). |
| `SECRET_KEY` | `backend/.env` | Dev: No, Prod: **Yes** | Cryptographic secret key for signing and security. In development, a default dev key is used. In production, **strictly required** (minimum 16 characters); startup fails loudly if unset or default. |
| `ALLOWED_HOSTS` | `backend/.env` | Dev: No, Prod: No | Comma-separated list or JSON array of allowed HTTP Host headers for `TrustedHostMiddleware`. Safe default: `["*"]` (permits all hosts). In production, configure exact domain names. |
| `CORS_ORIGINS` | `backend/.env` | Dev: No, Prod: No | Comma-separated list or JSON array of allowed frontend origins. Default: `["http://localhost:3000", "http://127.0.0.1:3000", "https://open-source-mate-tawny.vercel.app"]`. |
| `CORS_ALLOW_CREDENTIALS` | `backend/.env` | Dev: No, Prod: No | Boolean indicating whether cross-origin cookies and authorization headers are supported. Safe default: `False`. |
| `CORS_ALLOW_METHODS` | `backend/.env` | Dev: No, Prod: No | Comma-separated list or JSON array of permitted HTTP methods. Default: `["*"]`. |
| `CORS_ALLOW_HEADERS` | `backend/.env` | Dev: No, Prod: No | Comma-separated list or JSON array of permitted HTTP headers. Default: `["*"]`. |
| `GITHUB_TOKEN` | `backend/.env` | Dev: No, Prod: No | GitHub Personal Access Token (classic or fine-grained). Raises GitHub REST API rate limits from 60 to 5,000 requests/hour. Safe default: empty (unauthenticated requests). To obtain one, navigate to GitHub **Settings > Developer Settings > Personal access tokens** and generate a token (public read-only access is sufficient). |
| `GITHUB_CACHE_TTL` | `backend/.env` | Dev: No, Prod: No | TTL cache duration (in seconds) for GitHub profile and repository API responses. Safe default: `300` (5 minutes). Set to `0` to disable caching during development. |
| `CACHE_BACKEND` | `backend/.env` | Dev: No, Prod: No | Persistent cache backend (`memory` default, `sqlite`, or `redis`). Falls back automatically to memory on error. See [Caching Guide](docs/caching.md). |
| `CACHE_VERSION` | `backend/.env` | Dev: No, Prod: No | Cache schema version key (`v1` default); bump to invalidate incompatible cached formats. |
| `CACHE_SQLITE_PATH` | `backend/.env` | Dev: No, Prod: No | SQLite database path used when `CACHE_BACKEND=sqlite` (default `.cache/opensourcemate_cache.db`). |
| `CACHE_REDIS_URL` | `backend/.env` | Dev: No, Prod: No | Redis connection URL used when `CACHE_BACKEND=redis` (for example `redis://localhost:6379/0`). |
| `GITHUB_MAX_REPO_PAGES` | `backend/.env` | Dev: No, Prod: No | Maximum number of pagination calls permitted per user profile fetch. Safe default: `3`. |
| `GITHUB_REPOS_PER_PAGE` | `backend/.env` | Dev: No, Prod: No | Number of repositories requested per page from the GitHub API (maximum allowed by GitHub is 100). Safe default: `100`. |
| `GITHUB_MAX_REPOS_CAP` | `backend/.env` | Dev: No, Prod: No | Sensible ceiling for total repositories analyzed per user profile. Safe default: `300`. |
| `AI_API_KEY` | `backend/.env` | Dev: No, Prod: No | OpenAI API key used for optional AI-powered issue analysis (`/api/ai/analyze-issue`). Safe default: empty (AI analysis endpoints return graceful fallback recommendations without errors). To obtain one, generate an API key at [platform.openai.com](https://platform.openai.com/). |
| `AI_MODEL` | `backend/.env` | Dev: No, Prod: No | Model name passed to OpenAI when `AI_API_KEY` is set. Safe default: `gpt-4o-mini`. |
| `GEMINI_API_KEY` | `backend/.env` | Dev: No, Prod: No | Optional Google Gemini API key supported by `AISettings`. Safe default: empty. |
| `OSM_MAX_EXPLANATION_WORDS` | `backend/.env` | Dev: No, Prod: No | Maximum word count for AI-generated issue match explanations. Safe default: `50`. |
| `OSM_USE_EMBEDDINGS` | `backend/.env` | Dev: No, Prod: No | Flag (`true`/`false`) to enable optional semantic sentence-transformers embeddings for issue matching. Safe default: `false`. |
| `LOG_LEVEL` | `backend/.env` | Dev: No, Prod: No | Logging level threshold (`DEBUG`, `INFO`, `WARNING`, `ERROR`, `CRITICAL`). Safe default: `INFO`. |
| `LOG_JSON_FORMAT` | `backend/.env` | Dev: No, Prod: No | Format log entries as machine-readable JSON lines carrying consistent `request_id` context. Safe default: `true`. |
| `METRICS_ENABLED` | `backend/.env` | Dev: No, Prod: No | Enable `/metrics` endpoint exposing request counts, latencies, and GitHub error counters. Safe default: `false`. |
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | Dev: No, Prod: **Yes** | Base URL of the FastAPI backend server accessed by the Next.js frontend. Safe default: `http://localhost:8000`. In production, set to your deployed backend API URL. |
| `NEXT_PUBLIC_MOCK_API` | `frontend/.env.local` | Dev: No, Prod: No | Set to `1` (or `NEXT_PUBLIC_USE_MOCKS=true`) to serve recorded fixtures offline without a backend or GitHub token. Automatically excluded from production builds (`NODE_ENV === "production"`). |

> **Framework & Dev/Prod Notes:**
>
> - The backend is implemented in **FastAPI** using Pydantic Settings, not Django. Django-specific settings are not used.
> - In **development** (`ENVIRONMENT=development`), `DEBUG` defaults to `True` and an insecure default `SECRET_KEY` is allowed so developers can run `uvicorn app.main:app --reload` immediately without configuration.
> - In **production** (`ENVIRONMENT=production`), the application enforces strict production invariants: `DEBUG` must be `False`, and `SECRET_KEY` must be a high-entropy string of at least 16 characters. If `SECRET_KEY` is unset, empty, or using the default key, the application **fails loudly on startup** with a descriptive `ValueError`.
> - Never expose server-side credentials or API keys in the frontend (`NEXT_PUBLIC_*`). Only public configuration (such as the backend API URL) should be placed in `frontend/.env.local`.

**Never commit API keys, passwords, tokens, or other secrets to Git.**

---

## 🧩 How It Works

The current workflow is:

```text
                GitHub Username
                       │
                       ▼
              GitHub Profile API
                       │
                       ▼
             Profile Information
                       │
                       ▼
            Public Repositories
                       │
                       ▼
             Technical Analysis
                       │
                       ▼
                Skill Profile
                       │
                       ▼
        Contribution Discovery
             (Roadmap)
```

The planned contribution-discovery layer will extend this pipeline:

```text
Developer Profile
       │
       ▼
Technical Skills
       │
       ▼
Open GitHub Issues
       │
       ▼
Compatibility Analysis
       │
       ▼
Personalized Opportunities
```

---

## 🧹 Code Quality, Linting & Pre-Commit

OpenSourceMate uses automated code quality tools to maintain clean and reliable code:

- **Pre-Commit**: Automated Git pre-commit hooks configured via `.pre-commit-config.yaml`.
  ```bash
  # Install pre-commit hook into your local git repository
  cd backend && pip install -r requirements-dev.txt
  pre-commit install

  # Run pre-commit checks manually on all files
  pre-commit run --all-files
  ```
- **Backend (Python)**: [Ruff](https://docs.astral.sh/ruff/) for linting and formatting (`ruff check backend`, `ruff format backend`).
- **Frontend (TypeScript/Next.js)**: [Prettier](https://prettier.io/) and [ESLint](https://eslint.org/) (`npm run format:check`, `npm run lint`, `npx tsc --noEmit`).

See the [Linting and Formatting Guide](docs/linting-and-formatting.md) for full instructions.

---

## 🤝 Contributing

- See the [Label Guide](docs/LABELS.md) to find an issue that fits your skills.

OpenSourceMate is being built as an open-source project, and contributions are welcome.

Before contributing:

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Test your changes locally.
5. Commit your work with a clear commit message.
6. Push your branch.
7. Open a pull request.

Example:

```bash
git checkout -b feature/your-feature
```

Make your changes and then:

```bash
git add .
git commit -m "feat: add your feature"
git push origin feature/your-feature
```

Then open a pull request describing:

- What you changed
- Why you changed it
- How you tested it
- Any relevant screenshots or examples

For detailed guidelines on setup, branch naming, PR conventions, and coding standards, see [CONTRIBUTING.md](CONTRIBUTING.md).

> ❄️ **Participating in NWOC'26 (NJACK Winter of Code)?** Read the [NWOC'26 Program Guide](PROGRAM_GUIDE.md) for details on issue difficulty levels (L1/L2/L3), scoring, assignment windows, and program FAQs.

---

## 👥 Contributors

Thanks to everyone who contributes to OpenSourceMate:

<p align="left">
  <a href="https://github.com/Muskankr/OpenSourceMate/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=Muskankr/OpenSourceMate" alt="OpenSourceMate contributors" />
  </a>
</p>

### Live Contributors Wall

The homepage wall is implemented in [`frontend/components/ContributorsWall.tsx`](frontend/components/ContributorsWall.tsx) and [`frontend/utils/githubContributors.ts`](frontend/utils/githubContributors.ts). It fetches the repository's top contributors from GitHub's public API and displays their avatars, usernames, contribution counts, and links to their GitHub profiles.

Bot, anonymous, and duplicate entries are filtered out. Loading and empty states are provided, and network, server, or rate-limit errors show a friendly message with a retry option rather than breaking the page. Unauthenticated GitHub API requests are limited to 60 requests per hour per IP.

Contributions of any kind are welcome! Please check out [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

---

## 🐛 Issues & Feature Requests

Found a bug or have an idea?

Open an issue and include:

- A clear title
- Description of the problem or feature
- Steps to reproduce, when applicable
- Expected behavior
- Actual behavior
- Screenshots or logs when useful

For larger changes, please submit an [RFC Proposal](.github/ISSUE_TEMPLATE/proposal.yml) following our [Proposal Process](CONTRIBUTING.md#proposing-larger-changes-rfc-process) before starting implementation.

---

## 💬 Support

Need help setting up OpenSourceMate, debugging an issue, or understanding the project?

- **Help & Troubleshooting FAQ**: Read [docs/FAQ.md](docs/FAQ.md) for answers on user-not-found errors, private profiles, GitHub rate limits, empty issue results, compatibility scoring, and reporting problems.
- **Q&A & Discussions**: When the repository’s Discussions tab is enabled, use it to ask questions, discuss architectures, or share ideas. See [support guidance](SUPPORT.md) for the appropriate channels.
- **Bug Reports**: Open a [GitHub Issue](https://github.com/Muskankr/OpenSourceMate/issues) with reproduction steps and sanitized logs.
- **Important**: Never post API keys, access tokens, or private secrets in public issues or discussions.

For detailed support guidelines and checklists, see [SUPPORT.md](SUPPORT.md).

---

## 🏛️ Governance

OpenSourceMate is governed openly and transparently:

- **Roles**: Contributor, Reviewer, and Maintainer / Project Lead ([@Muskankr](https://github.com/Muskankr)).
- **Progression**: Clear, meritocratic pathways from contributor to reviewer and maintainer.
- **Decisions & Consensus**: Open discussion via RFCs, Lazy Consensus for routine fixes, and Architecture Decision Records ([`docs/adr/`](docs/adr/)).
- **Conflict Resolution**: Data-driven technical discussions, Code of Conduct enforcement, and Project Admin tie-breaking.

For the complete governance model, read [GOVERNANCE.md](GOVERNANCE.md).

---

## 🔒 Security

Please do not report security vulnerabilities through public issues.

A dedicated security reporting process will be documented as the project matures.

Never include:

- API keys
- Access tokens
- Passwords
- Personal credentials
- Private repository information

in issues or pull requests.

---

## 📚 Project Vision

Open-source contribution can be difficult to navigate, especially for developers who are unsure:

- Which projects match their skills?
- Which issues are suitable for their experience?
- How difficult is an issue?
- What does a repository actually need?
- Where should they start?

OpenSourceMate aims to reduce that discovery barrier by connecting a developer's existing technical experience with meaningful open-source contribution opportunities.

---

## 🌱 Contributing Areas

There are many potential areas for contributors:

| Area                 | Examples                                 |
| -------------------- | ---------------------------------------- |
| Frontend             | UI, UX, accessibility, responsive design |
| Backend              | APIs, validation, architecture           |
| AI/ML                | matching, embeddings, ranking            |
| GitHub Integration   | repositories, issues, metadata           |
| Testing              | unit, integration, E2E                   |
| Documentation        | guides, examples, architecture           |
| DevOps               | CI/CD, deployment, automation            |
| Developer Experience | onboarding, contributor tools            |

---

## 📄 License

This project is licensed under the **MIT License**.

See the [LICENSE](LICENSE) file for details.

---

## ⭐ Support the Project

If you find OpenSourceMate useful or are interested in its development:

- ⭐ Star the repository
- 🐛 Report bugs
- 💡 Suggest features
- 🔧 Submit pull requests
- 📖 Improve documentation

Every contribution helps make open-source participation easier for developers.

---

## 👩‍💻 Author

**Muskan Kumari**

GitHub: [@Muskankr](https://github.com/Muskankr)

---

<p align="center">
  Built to make open-source contribution discovery easier.
</p>
