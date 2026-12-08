"""Verify committed backend/openapi.json stays synchronized with FastAPI app.openapi()."""

import copy
import json
from pathlib import Path

from app.main import app
from app.openapi_validation import validate_document, verify_schema_sync

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
COMMITTED_OPENAPI_PATH = REPO_ROOT / "backend" / "openapi.json"


def test_committed_openapi_json_matches_live_fastapi_schema():
    assert COMMITTED_OPENAPI_PATH.exists(), f"Missing {COMMITTED_OPENAPI_PATH}"
    committed = json.loads(COMMITTED_OPENAPI_PATH.read_text(encoding="utf-8"))
    validate_document(committed)

    live = app.openapi()
    errors = verify_schema_sync(live, committed)
    assert errors == [], "Committed OpenAPI schema is out of sync:\n" + "\n".join(errors)


def test_verify_schema_sync_detects_missing_property_or_path():
    live = app.openapi()
    drifted = copy.deepcopy(live)
    drifted["paths"].pop("/api/v1/health", None)

    errors = verify_schema_sync(live, drifted)
    assert any("/api/v1/health" in err for err in errors)
