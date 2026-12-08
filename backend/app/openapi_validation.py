"""Offline structural/reference check for the generated FastAPI OpenAPI document.

Run from backend: python -m app.openapi_validation [optional-document.json].
Uses FastAPI's installed OpenAPI models, without adding a validator dependency or
fetching external references. This is a bounded check of this app's generated
schema, not a claim to implement every OpenAPI/JSON-Schema semantic rule.
"""

import argparse
import json
from pathlib import Path
from typing import Any

from fastapi.openapi.models import OpenAPI, Operation, Response


def validate_document(document: dict[str, Any]) -> None:
    """Reject invalid structure, version and unresolved local schema references."""
    OpenAPI.model_validate(document)
    if not document["openapi"].startswith(("3.0.", "3.1.")):
        raise ValueError("Expected an OpenAPI 3.0/3.1 document")
    if not isinstance(document.get("paths"), dict) or not document["paths"]:
        raise ValueError("The API document must contain paths")

    # FastAPI permits raw dict extensions in its root OpenAPI model. Validate
    # actual operations/responses too, so a malformed dict cannot bypass it.
    methods = {"get", "put", "post", "delete", "options", "head", "patch", "trace"}
    for path_item in document["paths"].values():
        if not isinstance(path_item, dict):
            raise ValueError("Path items must be objects")
        for method in methods & path_item.keys():
            operation = path_item[method]
            Operation.model_validate(operation)
            if (
                not isinstance(operation.get("responses"), dict)
                or not operation["responses"]
            ):
                raise ValueError("Operations must document their responses")
            for response in operation["responses"].values():
                if not isinstance(response, dict):
                    raise ValueError("Responses must be objects")
                if "$ref" not in response:
                    Response.model_validate(response)

    def walk(value: Any) -> None:
        if isinstance(value, list):
            for item in value:
                walk(item)
        elif isinstance(value, dict):
            reference = value.get("$ref")
            if reference is not None:
                if not isinstance(reference, str) or not reference.startswith("#/"):
                    raise ValueError(
                        "Only local references are allowed in this generated schema"
                    )
                target: Any = document
                try:
                    for segment in reference[2:].split("/"):
                        target = target[segment.replace("~1", "/").replace("~0", "~")]
                except (KeyError, TypeError) as exc:
                    raise ValueError(
                        f"Unresolved local reference: {reference}"
                    ) from exc
            for child in value.values():
                walk(child)

    walk(document)


def _schema_signature(schema: dict[str, Any]) -> tuple[set[str], set[str]]:
    properties = schema.get("properties", {})
    required = schema.get("required", [])
    return (
        set(properties.keys()) if isinstance(properties, dict) else set(),
        set(required) if isinstance(required, list) else set(),
    )


def _operation_signature(operation: dict[str, Any]) -> tuple[set[tuple[str, str, bool]], str | None]:
    params = {
        (p.get("name", ""), p.get("in", ""), bool(p.get("required", False)))
        for p in operation.get("parameters", [])
        if isinstance(p, dict)
    }
    resp_200 = (
        operation.get("responses", {})
        .get("200", {})
        .get("content", {})
        .get("application/json", {})
        .get("schema", {})
    )
    resp_ref = resp_200.get("$ref") if isinstance(resp_200, dict) else None
    return params, resp_ref


def verify_schema_sync(live_doc: dict[str, Any], committed_doc: dict[str, Any]) -> list[str]:
    """Compare live FastAPI OpenAPI output against the committed schema snapshot."""
    errors: list[str] = []
    methods = {"get", "put", "post", "delete", "options", "head", "patch", "trace"}

    live_paths = live_doc.get("paths", {})
    committed_paths = committed_doc.get("paths", {})

    for path in sorted(set(live_paths) | set(committed_paths)):
        if path not in committed_paths:
            errors.append(f"Missing path in committed openapi.json: {path}")
            continue
        if path not in live_paths:
            errors.append(f"Stale path in committed openapi.json: {path}")
            continue

        live_item = live_paths[path]
        committed_item = committed_paths[path]
        for method in sorted(methods):
            in_live = method in live_item
            in_committed = method in committed_item
            if in_live != in_committed:
                errors.append(
                    f"Method mismatch on {path} ({method.upper()}): live={in_live}, committed={in_committed}"
                )
                continue
            if in_live:
                live_params, live_ref = _operation_signature(live_item[method])
                comm_params, comm_ref = _operation_signature(committed_item[method])
                if live_params != comm_params:
                    errors.append(
                        f"Parameters out of sync for {method.upper()} {path}: "
                        f"live={sorted(live_params)} vs committed={sorted(comm_params)}"
                    )
                if live_ref != comm_ref:
                    errors.append(
                        f"Response schema mismatch for {method.upper()} {path}: "
                        f"live={live_ref} vs committed={comm_ref}"
                    )

    ignored_internal = {"HTTPValidationError", "ValidationError"}
    live_schemas = live_doc.get("components", {}).get("schemas", {})
    committed_schemas = committed_doc.get("components", {}).get("schemas", {})

    for name in sorted((set(live_schemas) | set(committed_schemas)) - ignored_internal):
        if name not in committed_schemas:
            errors.append(f"Missing component schema in committed openapi.json: {name}")
            continue
        if name not in live_schemas:
            errors.append(f"Stale component schema in committed openapi.json: {name}")
            continue
        live_props, live_req = _schema_signature(live_schemas[name])
        comm_props, comm_req = _schema_signature(committed_schemas[name])
        if live_props != comm_props or live_req != comm_req:
            errors.append(
                f"Schema '{name}' out of sync: "
                f"live_props={sorted(live_props)} vs committed_props={sorted(comm_props)}; "
                f"live_required={sorted(live_req)} vs committed_required={sorted(comm_req)}"
            )

    return errors


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("document", nargs="?", type=Path)
    parser.add_argument(
        "--export",
        type=Path,
        help="Write the validated FastAPI OpenAPI schema to PATH with sorted keys.",
    )
    parser.add_argument(
        "--verify-sync",
        type=Path,
        help="Fail if the committed OpenAPI JSON at PATH differs from app.openapi().",
    )
    args = parser.parse_args(argv)
    try:
        if args.document:
            document = json.loads(args.document.read_text(encoding="utf-8"))
        else:
            from app.main import app

            document = app.openapi()
        validate_document(document)
        if args.export:
            args.export.parent.mkdir(parents=True, exist_ok=True)
            args.export.write_text(
                json.dumps(document, indent=2, sort_keys=True) + "\n",
                encoding="utf-8",
            )
            print(f"Exported OpenAPI schema to {args.export}")
        if args.verify_sync:
            committed = json.loads(args.verify_sync.read_text(encoding="utf-8"))
            validate_document(committed)
            sync_errors = verify_schema_sync(document, committed)
            if sync_errors:
                raise ValueError(
                    "Committed OpenAPI schema is out of date:\n  - "
                    + "\n  - ".join(sync_errors)
                )
            print(f"Committed OpenAPI schema matches live app ({args.verify_sync})")
    except (OSError, ValueError, TypeError, KeyError) as exc:
        parser.exit(1, f"OpenAPI check failed: {exc}\n")
    print(
        f"OpenAPI structure and local references valid: {len(document['paths'])} paths"
    )


if __name__ == "__main__":
    main()
