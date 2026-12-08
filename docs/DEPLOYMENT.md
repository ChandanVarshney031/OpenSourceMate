# OpenSourceMate Deployment & Self-Hosting Guide

Host your own instance of **OpenSourceMate** on common free-tier cloud providers (**Vercel** for the Next.js frontend and **Render** or **Railway** for the FastAPI backend), or locally with **Docker Compose**.

---

## Quick One-Click Deploy

Deploy the **Backend** first so you have its public HTTPS URL ready for the frontend's `NEXT_PUBLIC_API_URL` setting.

| Component | Recommended Free Tier | One-Click Deploy |
|---|---|---|
| **Backend** (FastAPI / Python 3.12) | **Render** Web Service (Free plan via [`render.yaml`](../render.yaml)) | [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Muskankr/OpenSourceMate) |
| **Backend** (Alternative) | **Railway** (Python / Root Directory `backend`) | [![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/new) |
| **Frontend** (Next.js / Node 22) | **Vercel** Hobby Tier (`root-directory=frontend`) | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FMuskankr%2FOpenSourceMate&root-directory=frontend&env=NEXT_PUBLIC_API_URL,NEXT_PUBLIC_SITE_URL&envDescription=URL%20of%20your%20deployed%20FastAPI%20backend%20and%20frontend%20site&project-name=opensourcemate-frontend&repository-name=opensourcemate) |

---

## Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Step 1: Deploy the Backend (Render or Railway)](#2-step-1-deploy-the-backend-render-or-railway)
3. [Step 2: Deploy the Frontend (Vercel)](#3-step-2-deploy-the-frontend-vercel)
4. [Step 3: GitHub Token & CORS Checklist](#4-step-3-github-token--cors-checklist)
5. [Alternative: Docker Compose / Self-Hosted VPS](#5-alternative-docker-compose--self-hosted-vps)
6. [Complete Environment Variable Reference](#6-complete-environment-variable-reference)
7. [Verification & Troubleshooting](#7-verification--troubleshooting)

---

## 1. Architecture Overview

OpenSourceMate has two independently deployable services:

```text
┌─────────────────────────────────┐         HTTPS / JSON REST          ┌──────────────────────────────────┐
│        Next.js Frontend         │ ─────────────────────────────────> │         FastAPI Backend          │
│       (Hosted on Vercel)        │                                    │  (Render / Railway / Docker/VPS) │
│   https://your-app.vercel.app   │ <───────────────────────────────── │   https://your-api.onrender.com  │
└─────────────────────────────────┘           CORS Allowed             └──────────────────────────────────┘
                                                                                         │
                                                                                         ▼
                                                                               GitHub REST API v3
                                                                                 api.github.com
```

- **Frontend (`frontend/`)**: Next.js 16 (React 19, TypeScript, Tailwind CSS), Node.js `>=22 <23`.
- **Backend (`backend/`)**: FastAPI + Uvicorn (Python 3.12), stateless with in-memory TTL caching (no database required).

---

## 2. Step 1: Deploy the Backend (Render or Railway)

### Option A: Render (Free Tier via Blueprint)

1. Click the **Deploy to Render** button above (or go to [Render Dashboard](https://dashboard.render.com) > **New** > **Blueprint** and connect your fork).
2. Render automatically reads [`render.yaml`](../render.yaml), configures the `opensourcemate-api` service with `rootDir: backend`, sets `ENVIRONMENT=production` and `DEBUG=False`, and auto-generates a cryptographic `SECRET_KEY`.
3. When prompted for `GITHUB_TOKEN`, paste a read-only GitHub Personal Access Token (recommended to avoid the 60 req/hr limit; you can also add it later).
4. Wait for the build (`pip install -r requirements.txt`) and health check (`/health`) to turn green.
5. Copy your new backend URL (for example `https://opensourcemate-api-xxxx.onrender.com`).

> **Render Free Tier Note**: Free web services spin down after 15 minutes of inactivity and take ~30–50 seconds to cold-start on the next request.

### Option B: Railway

1. Open [Railway](https://railway.com/new) (**Deploy from GitHub repo**) and select your fork of `OpenSourceMate`.
2. Open **Service Settings**:
   - **Root Directory**: `backend`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Healthcheck Path**: `/health`
3. Under **Variables**, add:
   - `ENVIRONMENT=production`
   - `DEBUG=False`
   - `SECRET_KEY=<32-char random hex>` (generate with `python3 -c "import secrets; print(secrets.token_hex(32))"`)
   - `ALLOWED_HOSTS=*` (or your `.up.railway.app` domain)
   - `CORS_ORIGINS=http://localhost:3000` (update after deploying Vercel)
   - `GITHUB_TOKEN=<optional read-only token>`
4. Under **Settings > Networking**, click **Generate Domain** and copy your Railway HTTPS URL (e.g., `https://opensourcemate-api.up.railway.app`).

---

## 3. Step 2: Deploy the Frontend (Vercel)

Vercel's Hobby plan hosts Next.js frontends for free:

1. Click **Deploy with Vercel** above (or go to [Vercel Dashboard](https://vercel.com) > **Add New... > Project** and import your fork).
2. Confirm **Root Directory** is set to:
   ```text
   frontend
   ```
3. Configure **Environment Variables**:

| Variable | Example Value | Required | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | `https://opensourcemate-api-xxxx.onrender.com` | **Yes** | Your deployed backend URL, **without** a trailing `/`. |
| `NEXT_PUBLIC_SITE_URL` | `https://your-app.vercel.app` | Recommended | Canonical URL used in `sitemap.xml` and OpenGraph metadata. |
| `NEXT_PUBLIC_USE_MOCKS` | `false` | Optional | Keep `false` in production so live GitHub data is queried. |

4. Click **Deploy** and copy your assigned Vercel URL (e.g., `https://your-app.vercel.app`).

> **Important**: `NEXT_PUBLIC_*` variables are embedded at build time and visible in client JavaScript. **Never** put `GITHUB_TOKEN`, `SECRET_KEY`, or `AI_API_KEY` in Vercel frontend variables.

---

## 4. Step 3: GitHub Token & CORS Checklist

After both services are deployed, connect them securely using this checklist:

### GitHub Token Checklist
- [ ] Create a **Fine-Grained Personal Access Token** (or Classic PAT with no sensitive write scopes) at GitHub **Settings > Developer settings > Personal access tokens**.
- [ ] Grant **read-only access to public repositories** only (no private repo, admin, or write permissions are used by OpenSourceMate).
- [ ] Add `GITHUB_TOKEN` to your **backend** host environment variables (Render or Railway) — **never** on Vercel.
- [ ] Verify token status at `https://<your-backend-domain>/api/health/diagnostics`:
  - `token_configured` should be `true`
  - `rate_limit.core.limit` should be `5000` (instead of `60` unauthenticated)

### CORS & Allowed Hosts Checklist
- [ ] Update `CORS_ORIGINS` on your backend host to match your exact Vercel URL(s):
  ```text
  CORS_ORIGINS=https://your-app.vercel.app
  ```
  - Include `https://` and omit any trailing `/`.
  - To allow multiple origins (e.g., preview + custom domain), use comma-separated values (`https://app-1.vercel.app,https://opensourcemate.dev`) or a JSON array (`["https://app-1.vercel.app","https://opensourcemate.dev"]`).
- [ ] If you enable optional **Sign in with GitHub** OAuth (`GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`), set:
  ```text
  CORS_ALLOW_CREDENTIALS=true
  FRONTEND_URL=https://your-app.vercel.app
  OAUTH_REDIRECT_URI=https://<your-backend-domain>/api/auth/callback
  ```
  *(Browsers reject wildcard `*` origins when `CORS_ALLOW_CREDENTIALS=true`, so explicit origins in `CORS_ORIGINS` are required.)*
- [ ] Restrict `ALLOWED_HOSTS` on your backend to your deployed API hostname once verified:
  ```text
  ALLOWED_HOSTS=opensourcemate-api-xxxx.onrender.com
  ```
- [ ] Restart / redeploy the backend service so updated environment variables take effect.

---

## 5. Alternative: Docker Compose / Self-Hosted VPS

You can also run both services together using [`docker-compose.yml`](../docker-compose.yml), [`backend/Dockerfile`](../backend/Dockerfile), and [`frontend/Dockerfile`](../frontend/Dockerfile):

```bash
# Optional: set GITHUB_TOKEN in your shell to avoid 60 req/hr rate limits
export GITHUB_TOKEN="github_pat_example_readonly"
docker compose up --build
```

For a single Ubuntu VPS, run Uvicorn behind Nginx with `ENVIRONMENT=production`, `DEBUG=False`, a unique `SECRET_KEY`, and HTTPS via Let's Encrypt.

---

## 6. Complete Environment Variable Reference

### Backend Variables (`backend/app/config.py`)

| Variable | Required in Prod? | Safe Example Value | Description |
|---|---|---|---|
| `ENVIRONMENT` | **Yes** | `production` | Enables strict production startup invariants (`development` / `production` / `testing`). |
| `DEBUG` | **Yes** | `False` | **Must be `False`** when `ENVIRONMENT=production` (startup fails if `True`). |
| `SECRET_KEY` | **Yes** | `9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d` | Random secret (`>= 16` chars, non-default). Generate via `python3 -c "import secrets; print(secrets.token_hex(32))"`. |
| `CORS_ORIGINS` | **Yes** | `https://your-app.vercel.app` | Comma-separated list or JSON array of allowed frontend origins. |
| `ALLOWED_HOSTS` | Recommended | `your-api.onrender.com` | Hostnames accepted by `TrustedHostMiddleware` (default `["*"]`). |
| `GITHUB_TOKEN` | Recommended | `github_pat_example_readonly` | Raises GitHub REST API quota from 60 to 5,000 requests/hour. |
| `GITHUB_CACHE_TTL` | Optional | `300` | In-memory cache TTL in seconds (`0` disables caching). |
| `API_DOCS_ENABLED` | Optional | `false` | Defaults off in production; set `true` to expose `/docs`, `/redoc`, and `/openapi.json`. |
| `CORS_ALLOW_CREDENTIALS` | Optional | `false` | Set `true` only if enabling GitHub OAuth session cookies. |
| `GITHUB_CLIENT_ID` | Optional | `Ov23liExampleClientId` | GitHub OAuth App Client ID for optional "Sign in with GitHub". |
| `GITHUB_CLIENT_SECRET` | Optional | `example_oauth_client_secret` | GitHub OAuth App Client Secret. |
| `OAUTH_REDIRECT_URI` | Optional | `https://your-api.onrender.com/api/auth/callback` | Registered OAuth callback URL matching your GitHub OAuth App settings. |
| `FRONTEND_URL` | Optional | `https://your-app.vercel.app` | Frontend redirect target after OAuth login. |
| `AI_API_KEY` | Optional | `sk-proj-example` | OpenAI key for LLM match explanations (falls back to deterministic templates if unset). |
| `AI_MODEL` | Optional | `gpt-4o-mini` | Model identifier used when `AI_API_KEY` is configured. |
| `GEMINI_API_KEY` | Optional | `AIzaExampleKey` | Optional Gemini API key fallback in `AISettings`. |
| `METRICS_ENABLED` | Optional | `false` | Enables `/metrics` endpoint when set to `true`. |

### Frontend Variables (`frontend/.env.example`)

| Variable | Required in Prod? | Safe Example Value | Description |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | **Yes** | `https://your-api.onrender.com` | Base URL of your deployed FastAPI backend (no trailing slash). |
| `NEXT_PUBLIC_SITE_URL` | Recommended | `https://your-app.vercel.app` | Public frontend URL used for canonical links, `sitemap.xml`, and OpenGraph metadata. |
| `NEXT_PUBLIC_USE_MOCKS` | Optional | `false` | Enables offline MSW mocks for local frontend-only development (`false` in production). |

---

## 7. Verification & Troubleshooting

### Verify Your Instance

1. **Liveness & Readiness**:
   ```bash
   curl -i https://your-api.onrender.com/health
   curl -i https://your-api.onrender.com/ready
   ```
2. **Diagnostics** (confirms GitHub reachability and `token_configured`):
   ```bash
   curl -i https://your-api.onrender.com/api/health/diagnostics
   ```
3. **End-to-End Flow**:
   Open `https://your-app.vercel.app`, enter `octocat`, click **Analyze Profile**, and verify the profile card, skill chart, and recommended issues render without CORS errors in browser DevTools.
4. *(Optional)* Configure the automated [Post-Deployment Smoke Test](smoke-test.md) workflow via repository variables.

### Common Issues

| Symptom | Cause | Fix |
|---|---|---|
| Browser shows `blocked by CORS policy` | `CORS_ORIGINS` does not exactly match Vercel URL | Set `CORS_ORIGINS=https://your-app.vercel.app` (exact scheme, no trailing `/`) and redeploy backend. |
| Backend crashes at startup with `ValueError: SECRET_KEY...` | Default or short `SECRET_KEY` with `ENVIRONMENT=production` | Set a unique 32+ character `SECRET_KEY` (or let `render.yaml` generate one). |
| Backend crashes at startup with `ValueError: DEBUG must be set to False` | `DEBUG=True` while `ENVIRONMENT=production` | Set `DEBUG=False` in backend env vars. |
| `400 Invalid host header` on requests | `ALLOWED_HOSTS` does not include the Render/Railway domain | Include your backend hostname in `ALLOWED_HOSTS` (or `*` temporarily while testing). |
| `429 RATE_LIMIT_EXCEEDED` errors | Missing `GITHUB_TOKEN` (60 req/hr limit hit) | Add a read-only `GITHUB_TOKEN` on the backend or enable optional visitor OAuth sign-in. |
