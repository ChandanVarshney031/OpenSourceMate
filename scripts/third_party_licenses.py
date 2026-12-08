#!/usr/bin/env python3
"""Generate and validate third-party dependency licence notices."""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
NOTICE_PATH = ROOT / "THIRD_PARTY_NOTICES.md"
EXCEPTIONS_PATH = ROOT / ".github" / "license-exceptions.json"

# These licences are permissive and compatible with distributing an MIT project
# when their attribution and notice requirements are retained. Unknown values
# deliberately fail validation instead of being treated as permissive.
ALLOWED_LICENSES = {
    "0BSD",
    "Apache-2.0",
    "BSD-2-Clause",
    "BSD-3-Clause",
    "BSD License",
    "CC0-1.0",
    "CC-BY-4.0",
    "ISC",
    "LGPL-3.0-or-later",
    "MIT",
    "MIT-0",
    "MPL-2.0",
    "PSF-2.0",
    "Unlicense",
}

# Explicit deny list of strong copyleft, network copyleft, source-available,
# ambiguous, and proprietary identifiers that conflict with distributing an MIT
# codebase unless a documented maintainer exception exists.
DENIED_LICENSES = {
    "AGPL-1.0",
    "AGPL-1.0-only",
    "AGPL-1.0-or-later",
    "AGPL-3.0",
    "AGPL-3.0-only",
    "AGPL-3.0-or-later",
    "BSL-1.1",
    "CPAL-1.0",
    "EUPL-1.1",
    "EUPL-1.2",
    "GPL-2.0",
    "GPL-2.0-only",
    "GPL-2.0-or-later",
    "GPL-3.0",
    "GPL-3.0-only",
    "GPL-3.0-or-later",
    "OSL-3.0",
    "PROPRIETARY",
    "SSPL-1.0",
    "UNLICENSED",
    "WTFPL",
}

ALIASES = {
    "0bsd": "0BSD",
    "apache license 2.0": "Apache-2.0",
    "apache software license": "Apache-2.0",
    "apache software license 2.0": "Apache-2.0",
    "bsd 2-clause license": "BSD-2-Clause",
    "bsd 3-clause license": "BSD-3-Clause",
    "bsd license": "BSD License",
    "cc0 1.0 universal": "CC0-1.0",
    "isc license": "ISC",
    "mozilla public license 2.0": "MPL-2.0",
    "mozilla public license 2.0 (mpl 2.0)": "MPL-2.0",
    "mit license": "MIT",
    "mit-0": "MIT-0",
    "python software foundation license": "PSF-2.0",
    "python software foundation license 2.0": "PSF-2.0",
    "the unlicense": "Unlicense",
    "unlicense": "Unlicense",
}

DENIED_ALIASES = {
    "agpl-1.0": "AGPL-1.0",
    "agpl-1.0-only": "AGPL-1.0-only",
    "agpl-1.0-or-later": "AGPL-1.0-or-later",
    "agpl-3.0": "AGPL-3.0",
    "agpl-3.0-only": "AGPL-3.0-only",
    "agpl-3.0-or-later": "AGPL-3.0-or-later",
    "agplv3": "AGPL-3.0-only",
    "gnu affero general public license v3": "AGPL-3.0-only",
    "gnu affero general public license v3 (agplv3)": "AGPL-3.0-only",
    "bsl-1.1": "BSL-1.1",
    "business source license 1.1": "BSL-1.1",
    "cpal-1.0": "CPAL-1.0",
    "common public attribution license 1.0": "CPAL-1.0",
    "eupl-1.1": "EUPL-1.1",
    "eupl-1.2": "EUPL-1.2",
    "european union public licence 1.2": "EUPL-1.2",
    "gpl-2.0": "GPL-2.0",
    "gpl-2.0-only": "GPL-2.0-only",
    "gpl-2.0-or-later": "GPL-2.0-or-later",
    "gplv2": "GPL-2.0-only",
    "gnu general public license v2 (gplv2)": "GPL-2.0-only",
    "gnu general public license v2 or later (gplv2+)": "GPL-2.0-or-later",
    "gpl-3.0": "GPL-3.0",
    "gpl-3.0-only": "GPL-3.0-only",
    "gpl-3.0-or-later": "GPL-3.0-or-later",
    "gplv3": "GPL-3.0-only",
    "gnu general public license v3 (gplv3)": "GPL-3.0-only",
    "gnu general public license v3 or later (gplv3+)": "GPL-3.0-or-later",
    "osl-3.0": "OSL-3.0",
    "open software license 3.0": "OSL-3.0",
    "proprietary": "PROPRIETARY",
    "proprietary license": "PROPRIETARY",
    "commercial": "PROPRIETARY",
    "sspl-1.0": "SSPL-1.0",
    "server side public license": "SSPL-1.0",
    "server side public license 1.0": "SSPL-1.0",
    "unlicensed": "UNLICENSED",
    "wtfpl": "WTFPL",
    "do what the f*ck you want to public license": "WTFPL",
}


def executable(name: str) -> str:
    """Use the Windows executable suffix when running locally on Windows."""

    if os.name != "nt":
        return name
    return f"{name}.cmd" if name in {"npm", "npx"} else f"{name}.exe"


def run_json(command: list[str], *, cwd: Path, env: dict[str, str] | None = None) -> Any:
    result = subprocess.run(
        command,
        cwd=cwd,
        check=False,
        capture_output=True,
        text=True,
        encoding="utf-8",
        env=env,
    )
    if result.returncode:
        raise RuntimeError(
            f"Command failed ({result.returncode}): {' '.join(command)}\n"
            f"{result.stderr.strip()}"
        )
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise RuntimeError(
            f"Command did not return JSON: {' '.join(command)}\n"
            f"{result.stdout[:500]}"
        ) from exc


def frontend_packages() -> list[dict[str, str]]:
    with tempfile.TemporaryDirectory(prefix="license-checker-cache-") as cache:
        env = os.environ.copy()
        env["npm_config_cache"] = cache
        data = run_json(
            [
                executable("npx"),
                "--yes",
                "--package=license-checker@25.0.1",
                "license-checker",
                "--json",
                "--production",
                "--start",
                str(ROOT / "frontend"),
            ],
            cwd=ROOT / "frontend",
            env=env,
        )
    packages = []
    project_name = json.loads(
        (ROOT / "frontend" / "package.json").read_text(encoding="utf-8")
    )["name"]
    for package_key, metadata in data.items():
        name, separator, version = package_key.rpartition("@")
        if not separator:
            name, version = package_key, "unknown"
        if name == project_name:
            continue
        if name.startswith("@img/sharp-libvips-"):
            name = "@img/sharp-libvips-platform-variants"
        elif name.startswith("@img/sharp-"):
            name = "@img/sharp-platform-variants"
        raw_license = metadata.get("licenses")
        packages.append(
            {
                "name": name,
                "version": version,
                "license": license_value(raw_license),
                "url": metadata.get("repository", ""),
            }
        )
    return sorted(packages, key=lambda package: (package["name"].lower(), package["version"]))


def backend_packages() -> list[dict[str, str]]:
    data = run_json(
        [sys.executable, "-m", "piplicenses", "--format=json", "--with-urls"],
        cwd=ROOT / "backend",
    )
    packages = []
    for metadata in data:
        packages.append(
            {
                "name": metadata.get("Name", ""),
                "version": metadata.get("Version", "unknown"),
                "license": license_value(metadata.get("License")),
                "url": metadata.get("URL", ""),
            }
        )
    return sorted(packages, key=lambda package: (package["name"].lower(), package["version"]))


def license_value(raw_value: Any) -> str:
    if isinstance(raw_value, list):
        return " OR ".join(str(value).strip() for value in raw_value if value)
    if raw_value is None:
        return "Unknown"
    return str(raw_value).strip() or "Unknown"


def normalize_license(value: str) -> str | None:
    stripped = value.strip()
    if stripped == "UNLICENSED":
        return None
    normalized = re.sub(r"\s+", " ", stripped).lower()
    return ALIASES.get(normalized) or (stripped if stripped in ALLOWED_LICENSES else None)


def normalize_denied_license(value: str) -> str | None:
    stripped = value.strip()
    base = re.split(r"\s+WITH\s+", stripped, maxsplit=1, flags=re.IGNORECASE)[0].strip()
    normalized = re.sub(r"\s+", " ", base).lower()
    return DENIED_ALIASES.get(normalized) or (base if base in DENIED_LICENSES else None)


_OP_RE = re.compile(r"\s+(?:AND|OR)\s+|;|,|&", flags=re.IGNORECASE)


def _tokenize_spdx(expr: str) -> list[str]:
    tokens: list[str] = []
    buf: list[str] = []
    in_name_parens = 0
    open_group_parens = 0
    i = 0
    n = len(expr)

    def flush_buf() -> None:
        text = "".join(buf).strip()
        buf.clear()
        if text:
            tokens.append(text)

    while i < n:
        ch = expr[i]
        if in_name_parens > 0:
            buf.append(ch)
            if ch == "(":
                in_name_parens += 1
            elif ch == ")":
                in_name_parens -= 1
            i += 1
            continue

        if ch == "(":
            if not "".join(buf).strip():
                buf.clear()
                tokens.append("(")
                open_group_parens += 1
            else:
                buf.append(ch)
                in_name_parens = 1
            i += 1
            continue

        if ch == ")" and open_group_parens > 0:
            flush_buf()
            tokens.append(")")
            open_group_parens -= 1
            i += 1
            continue

        match = _OP_RE.match(expr, i)
        if match:
            flush_buf()
            sep = match.group(0).strip().upper()
            tokens.append("OR" if sep in {"OR", ";", ","} else "AND")
            i = match.end()
            continue

        buf.append(ch)
        i += 1

    flush_buf()
    return tokens


def classify_license(value: str) -> tuple[str, list[str]]:
    """Classify a licence expression as ('allowed' | 'denied' | 'unverified', denied_hits)."""

    if not value or value.strip().lower() in {"unknown", "none", "n/a"}:
        return ("unverified", [])

    if normalize_license(value) in ALLOWED_LICENSES:
        return ("allowed", [])
    direct_denied = normalize_denied_license(value)
    if direct_denied in DENIED_LICENSES:
        return ("denied", [direct_denied])

    tokens = _tokenize_spdx(value)
    if not tokens:
        return ("unverified", [])

    index = 0
    denied_hits: list[str] = []

    def parse_or() -> bool:
        result = parse_and()
        while index < len(tokens) and tokens[index] == "OR":
            consume()
            right = parse_and()
            result = result or right
        return result

    def parse_and() -> bool:
        result = parse_atom()
        while index < len(tokens) and tokens[index] == "AND":
            consume()
            right = parse_atom()
            result = result and right
        return result

    def consume() -> str:
        nonlocal index
        tok = tokens[index]
        index += 1
        return tok

    def parse_atom() -> bool:
        if index >= len(tokens):
            return False
        if tokens[index] == "(":
            consume()
            inner = parse_or()
            if index < len(tokens) and tokens[index] == ")":
                consume()
            return inner
        if tokens[index] in {"AND", "OR", ")"}:
            return False
        leaf = consume()
        if normalize_license(leaf) in ALLOWED_LICENSES:
            return True
        denied = normalize_denied_license(leaf)
        if denied and denied not in denied_hits:
            denied_hits.append(denied)
        return False

    is_allowed = parse_or()
    if index != len(tokens):
        return ("unverified", denied_hits)
    if is_allowed:
        return ("allowed", [])
    if denied_hits:
        return ("denied", denied_hits)
    return ("unverified", [])


def license_is_compatible(value: str) -> bool:
    status, _ = classify_license(value)
    return status == "allowed"


def load_exceptions(
    exceptions_path: Path | None,
    *,
    today: date | None = None,
) -> tuple[list[dict[str, str]], list[str]]:
    """Load and validate licence exception entries from JSON."""

    if exceptions_path is None or not exceptions_path.exists():
        return ([], [])

    try:
        raw = json.loads(exceptions_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"Invalid exceptions JSON in {exceptions_path}: {exc}") from exc

    entries = raw.get("exceptions")
    if not isinstance(entries, list):
        raise RuntimeError(f"{exceptions_path} must contain a JSON list under 'exceptions'")

    current_date = today or date.today()
    valid: list[dict[str, str]] = []
    errors: list[str] = []

    for idx, entry in enumerate(entries, start=1):
        if not isinstance(entry, dict):
            errors.append(f"{exceptions_path}: exception #{idx} must be a JSON object")
            continue
        ecosystem = str(entry.get("ecosystem", "")).strip().lower()
        package = str(entry.get("package", "")).strip()
        version = str(entry.get("version", "*")).strip() or "*"
        lic = str(entry.get("license", "")).strip()
        reason = str(entry.get("reason", "")).strip()
        approved_by = str(entry.get("approved_by", "")).strip()
        issue = str(entry.get("issue", "")).strip()
        expires_raw = str(entry.get("expires_on", "")).strip()

        if ecosystem not in {"frontend", "backend"} or not package or not lic or not reason or not approved_by:
            errors.append(
                f"{exceptions_path}: exception #{idx} ({package or 'unknown'}) missing required fields "
                "(ecosystem, package, license, reason, approved_by)"
            )
            continue

        if expires_raw:
            try:
                expires_date = date.fromisoformat(expires_raw)
            except ValueError:
                errors.append(
                    f"{exceptions_path}: exception #{idx} ({package}) has invalid expires_on date {expires_raw!r}"
                )
                continue
            if expires_date < current_date:
                errors.append(
                    f"{exceptions_path}: exception for {ecosystem} {package}@{version} "
                    f"({lic}) expired on {expires_raw} (issue: {issue or 'none'})"
                )
                continue

        valid.append(
            {
                "ecosystem": ecosystem,
                "package": package,
                "version": version,
                "license": lic,
                "reason": reason,
                "approved_by": approved_by,
                "issue": issue,
                "expires_on": expires_raw,
            }
        )

    return (valid, errors)


def find_matching_exception(
    package: dict[str, str],
    source: str,
    exceptions: list[dict[str, str]],
) -> dict[str, str] | None:
    pkg_name = package["name"].lower()
    pkg_version = package["version"]
    pkg_license = package["license"].strip()
    pkg_denied = normalize_denied_license(pkg_license)

    for exc in exceptions:
        if exc["ecosystem"] != source.lower():
            continue
        if exc["package"].lower() != pkg_name:
            continue
        if exc["version"] not in {"*", pkg_version}:
            continue
        exc_lic = exc["license"].strip()
        if exc_lic == pkg_license or (pkg_denied and exc_lic == pkg_denied):
            return exc
    return None


def validate_packages(
    packages: list[dict[str, str]],
    source: str,
    exceptions: list[dict[str, str]] | None = None,
) -> tuple[list[str], list[dict[str, str]]]:
    failures: list[str] = []
    active_exceptions: list[dict[str, str]] = []
    exception_list = exceptions or []

    for package in packages:
        status, denied_hits = classify_license(package["license"])
        if status == "allowed":
            continue

        matched = find_matching_exception(package, source, exception_list)
        if matched is not None:
            active_exceptions.append(
                {
                    "ecosystem": source,
                    "package": f"{package['name']}@{package['version']}",
                    "license": package["license"],
                    "approved_by": matched["approved_by"],
                    "issue": matched.get("issue", ""),
                    "expires_on": matched.get("expires_on", ""),
                }
            )
            continue

        if status == "denied":
            failures.append(
                f"{source}: {package['name']}@{package['version']} "
                f"uses denied licence {package['license']!r} (matched deny list: {', '.join(denied_hits)})"
            )
        else:
            failures.append(
                f"{source}: {package['name']}@{package['version']} "
                f"has unverified/incompatible licence {package['license']!r}"
            )

    return (failures, active_exceptions)


def validate(packages: list[dict[str, str]], source: str) -> list[str]:
    failures, _ = validate_packages(packages, source)
    return failures


def summarize_licenses(
    frontend: list[dict[str, str]],
    backend: list[dict[str, str]],
    active_exceptions: list[dict[str, str]],
    failures: list[str],
) -> dict[str, Any]:
    return {
        "frontend_total": len(frontend),
        "backend_total": len(backend),
        "frontend_counts": Counter(pkg["license"] for pkg in frontend),
        "backend_counts": Counter(pkg["license"] for pkg in backend),
        "active_exceptions": active_exceptions,
        "failures": failures,
    }


def format_console_summary(summary: dict[str, Any]) -> str:
    lines = [
        "=== Dependency Licence Summary ===",
        f"Frontend packages scanned: {summary['frontend_total']}",
        f"Backend packages scanned:  {summary['backend_total']}",
    ]
    for label, counts in [
        ("Frontend licences", summary["frontend_counts"]),
        ("Backend licences", summary["backend_counts"]),
    ]:
        lines.append(f"{label}:")
        for lic, count in sorted(counts.items(), key=lambda item: (-item[1], item[0].lower())):
            lines.append(f"  - {lic}: {count}")
    if summary["active_exceptions"]:
        lines.append(f"Active exceptions ({len(summary['active_exceptions'])}):")
        for exc in summary["active_exceptions"]:
            lines.append(
                f"  - [{exc['ecosystem']}] {exc['package']} ({exc['license']}) "
                f"approved by {exc['approved_by']}"
            )
    else:
        lines.append("Active exceptions: 0")
    lines.append(f"Denied/unverified violations: {len(summary['failures'])}")
    return "\n".join(lines)


def format_markdown_summary(summary: dict[str, Any]) -> str:
    lines = [
        "### 📜 Dependency Licence Compliance Summary",
        "",
        f"- **Frontend production packages:** {summary['frontend_total']}",
        f"- **Backend production packages:** {summary['backend_total']}",
        f"- **Active exceptions:** {len(summary['active_exceptions'])}",
        f"- **Violations:** {len(summary['failures'])}",
        "",
        "| Ecosystem | Licence | Package Count |",
        "|---|---|---:|",
    ]
    for ecosystem, counts in [
        ("Frontend (npm)", summary["frontend_counts"]),
        ("Backend (Python)", summary["backend_counts"]),
    ]:
        for lic, count in sorted(counts.items(), key=lambda item: (-item[1], item[0].lower())):
            lines.append(f"| {ecosystem} | `{lic}` | {count} |")

    if summary["active_exceptions"]:
        lines.extend(
            [
                "",
                "#### Active Licence Exceptions",
                "",
                "| Ecosystem | Package | Licence | Approved By | Expires | Issue |",
                "|---|---|---|---|---|---|",
            ]
        )
        for exc in summary["active_exceptions"]:
            lines.append(
                f"| {exc['ecosystem']} | `{exc['package']}` | `{exc['license']}` | "
                f"{exc['approved_by']} | {exc['expires_on'] or 'N/A'} | {exc['issue'] or 'N/A'} |"
            )

    if summary["failures"]:
        lines.extend(["", "#### Policy Failures", ""])
        for failure in summary["failures"]:
            lines.append(f"- ❌ {failure}")

    return "\n".join(lines) + "\n"


def package_table(packages: list[dict[str, str]]) -> str:
    lines = [
        "| Package | Version | Licence identifier | Project URL |",
        "| --- | --- | --- | --- |",
    ]
    for package in packages:
        url = package["url"] or ""
        url_cell = f"[Project]({url})" if url.startswith(("http://", "https://")) else ""
        lines.append(
            f"| `{package['name']}` | `{package['version']}` | "
            f"`{package['license']}` | {url_cell} |"
        )
    return "\n".join(lines)


def render(frontend: list[dict[str, str]], backend: list[dict[str, str]]) -> str:
    return f"""# Third-Party Dependency Notices

This report is generated from the installed dependency environments. It covers
the frontend production dependency tree installed by `frontend/package-lock.json`
and the backend production dependencies installed by `backend/requirements.txt`.
Developer-only tools from `backend/requirements-dev.txt`, optional ML
dependencies in `backend/requirements-optional.txt`, and notebook dependencies
are not redistributed by the application and are outside this report.

The licence identifiers below are metadata summaries, not a replacement for
the full licence text or any package-specific attribution notice. Review the
upstream package licence when redistributing a dependency.

## Obligations requiring full-text review

Identifiers alone do not satisfy licence obligations. In particular, retain
the upstream attribution and licence text for `caniuse-lite` (CC-BY-4.0),
`certifi` (MPL-2.0), and the Sharp platform package (Apache-2.0 AND
LGPL-3.0-or-later). The generated table records package names, versions, and
project URLs, but it does not embed every upstream licence or NOTICE file.
Those texts must remain available from the installed packages or be included
in any redistributable artifact according to the package's terms.

Optional platform-specific Sharp packages are represented as stable
`@img/sharp-*-platform-variants` rows so the report does not change between
Windows, macOS, and Linux installations. The row preserves the shared version,
licence, and project attribution for those variants.

## Frontend dependencies

{package_table(frontend)}

## Backend dependencies

{package_table(backend)}

## Regenerating this report

From the repository root, create a clean environment for the production
backend dependencies, install the report tools, and run:

```bash
npm --prefix frontend ci
python -m venv .license-venv
npm exec --yes --package=license-checker@25.0.1 -- license-checker --version
# Windows PowerShell:
.license-venv\\Scripts\\python.exe -m pip install -r backend/requirements.txt pip-licenses==5.5.0
.license-venv\\Scripts\\python.exe scripts/third_party_licenses.py --write
.license-venv\\Scripts\\python.exe scripts/third_party_licenses.py --check
# macOS/Linux:
.license-venv/bin/python -m pip install -r backend/requirements.txt pip-licenses==5.5.0
.license-venv/bin/python scripts/third_party_licenses.py --write
.license-venv/bin/python scripts/third_party_licenses.py --check
```

`--check` regenerates the report in memory and fails if this file is stale or
if a dependency has missing, unknown, or unverified licence metadata. The
validator accepts common permissive or notice-bearing licences compatible with
distributing this MIT project: MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause,
ISC, 0BSD, PSF-2.0, CC0-1.0, MIT-0, Unlicense, CC-BY-4.0, MPL-2.0, and
LGPL-3.0-or-later. The latter licences carry attribution, file-level, or
library-level obligations; this report does not replace review of their full
licence texts. Dual-licence expressions pass only when they provide a known
compatible option; unknown licence values are never silently accepted.
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--write", action="store_true", help="write the generated report")
    mode.add_argument("--check", action="store_true", help="validate report freshness")
    mode.add_argument("--summary-only", action="store_true", help="run licence policy check and print summary without touching THIRD_PARTY_NOTICES.md")
    parser.add_argument(
        "--exceptions-file",
        type=Path,
        default=EXCEPTIONS_PATH,
        help="path to JSON file listing approved licence exceptions",
    )
    parser.add_argument(
        "--step-summary",
        type=Path,
        default=None,
        help="optional Markdown summary output file (defaults to $GITHUB_STEP_SUMMARY when set)",
    )
    args = parser.parse_args(argv)

    try:
        exceptions, exception_errors = load_exceptions(args.exceptions_file)
        frontend = frontend_packages()
        backend = backend_packages()
        fe_failures, fe_exceptions = validate_packages(frontend, "frontend", exceptions)
        be_failures, be_exceptions = validate_packages(backend, "backend", exceptions)
        failures = exception_errors + fe_failures + be_failures
        active_exceptions = fe_exceptions + be_exceptions
        summary = summarize_licenses(frontend, backend, active_exceptions, failures)

        print(format_console_summary(summary))
        summary_target = args.step_summary or (
            Path(os.environ["GITHUB_STEP_SUMMARY"]) if os.environ.get("GITHUB_STEP_SUMMARY") else None
        )
        if summary_target is not None:
            summary_target.parent.mkdir(parents=True, exist_ok=True)
            with summary_target.open("a", encoding="utf-8") as handle:
                handle.write(format_markdown_summary(summary))

        if failures:
            print("Licence validation failed:", file=sys.stderr)
            print("\n".join(f"- {failure}" for failure in failures), file=sys.stderr)
            return 1

        if args.summary_only:
            return 0

        report = render(frontend, backend)
        if args.check:
            if not NOTICE_PATH.exists() or NOTICE_PATH.read_text(encoding="utf-8") != report:
                print(f"{NOTICE_PATH} is stale; run with --write", file=sys.stderr)
                return 1
        else:
            NOTICE_PATH.write_text(report, encoding="utf-8", newline="\n")
            print(f"Wrote {NOTICE_PATH}")
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
