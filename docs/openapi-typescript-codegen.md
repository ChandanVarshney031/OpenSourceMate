# OpenAPI TypeScript Types & Thin Client Generation

## Overview

OpenSourceMate generates strongly-typed TypeScript interfaces, path maps (`ApiPaths`), and a thin typed API client (`createGeneratedApiClient`) directly from the backend's OpenAPI 3.1 schema (`backend/openapi.json`) into the committed [`frontend/generated/`](../frontend/generated/) folder (Issues #268, #526).

This bridges the frontend and backend contracts:
- Changing a route, query parameter, or Pydantic serializer field on the backend is flagged automatically in CI unless the schema and generated client are regenerated.
- Migrated calls in [`frontend/utils/apiClient.ts`](../frontend/utils/apiClient.ts) (`fetchHealth`, `fetchUserProfile`, and `fetchRepositoryDetails`) inherit compiler-checked endpoint paths, parameters, and response types while preserving request cancellation, retries, and error handling.

---

## Architecture & Workflow

```text
FastAPI app.openapi() (backend/app/main.py + backend/app/schemas/)
        │
        ▼ (python -m app.openapi_validation --export openapi.json)
backend/openapi.json
        │
        ▼ (npm --prefix frontend run codegen:types)
frontend/generated/
  ├── api-types.ts   (OpenAPI component schemas + ApiPaths)
  ├── client.ts      (thin createGeneratedApiClient wrapper)
  └── index.ts       (re-exports)
        │
        ▼ (consumed by)
frontend/utils/apiClient.ts
```

---

## Commands

### 1. Export Backend OpenAPI Schema

From `backend/`, validate and write the updated OpenAPI snapshot whenever routes or Pydantic serializers change:

```bash
cd backend
python -m app.openapi_validation --export openapi.json
```

### 2. Regenerate TypeScript Types & Thin Client

Generates `frontend/generated/{api-types.ts,client.ts,index.ts}` and `frontend/types/generated-api.ts` directly from `backend/openapi.json`:

```bash
npm --prefix frontend run codegen:types
```

### 3. CI Verification Checks

Both halves are enforced in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml):

- **Backend (`backend` job):** fails if live `app.openapi()` drifts from committed `backend/openapi.json`:
  ```bash
  python -m app.openapi_validation --verify-sync openapi.json
  ```
- **Frontend (`frontend` job):** fails if committed files in `frontend/generated/` are missing or stale relative to `backend/openapi.json`:
  ```bash
  npm run codegen:check
  ```

---

## Unit Testing

Code generation, `anyOf`/`allOf` schema parsing, thin client runtime execution, and FastAPI OpenAPI sync verification are tested in:
- [`frontend/__tests__/openApiCodegen.test.ts`](../frontend/__tests__/openApiCodegen.test.ts)
- [`backend/tests/test_openapi_codegen_sync.py`](../backend/tests/test_openapi_codegen_sync.py)
