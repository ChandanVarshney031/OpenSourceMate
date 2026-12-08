"""Tests for dependency licence deny list, exceptions, summary output, and CycloneDX SBOM CI config."""

import importlib.util
import json
import re
from datetime import date
from pathlib import Path

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
SCRIPT_PATH = REPO_ROOT / "scripts" / "third_party_licenses.py"
WORKFLOW_PATH = REPO_ROOT / ".github" / "workflows" / "security.yml"
EXCEPTIONS_PATH = REPO_ROOT / ".github" / "license-exceptions.json"
SECURITY_DOCS_PATH = REPO_ROOT / "docs" / "security-scanning.md"

spec = importlib.util.spec_from_file_location("third_party_licenses", SCRIPT_PATH)
assert spec and spec.loader
licenses = importlib.util.module_from_spec(spec)
spec.loader.exec_module(licenses)


class TestLicensePolicyAndExceptions:
    @pytest.mark.parametrize(
        "expr",
        [
            "MIT",
            "Apache-2.0",
            "BSD-3-Clause",
            "ISC",
            "0BSD",
            "PSF-2.0",
            "Unlicense",
            "Apache-2.0 AND LGPL-3.0-or-later",
            "(MIT OR GPL-3.0-only)",
            "MIT OR Apache-2.0",
            "Mozilla Public License 2.0 (MPL 2.0)",
        ],
    )
    def test_allowed_licenses_pass(self, expr: str):
        status, denied = licenses.classify_license(expr)
        assert status == "allowed"
        assert denied == []
        assert licenses.license_is_compatible(expr)

    @pytest.mark.parametrize(
        ("expr", "expected_denied"),
        [
            ("GPL-3.0-only", "GPL-3.0-only"),
            ("GPL-3.0-or-later", "GPL-3.0-or-later"),
            ("AGPL-3.0-only", "AGPL-3.0-only"),
            ("SSPL-1.0", "SSPL-1.0"),
            ("BSL-1.1", "BSL-1.1"),
            ("WTFPL", "WTFPL"),
            ("UNLICENSED", "UNLICENSED"),
            ("GNU General Public License v3 (GPLv3)", "GPL-3.0-only"),
            ("(GPL-2.0-only OR GPL-3.0-only)", "GPL-2.0-only"),
            ("(MIT AND GPL-3.0-only)", "GPL-3.0-only"),
        ],
    )
    def test_denied_licenses_fail_with_explicit_reason(
        self, expr: str, expected_denied: str
    ):
        status, denied = licenses.classify_license(expr)
        assert status == "denied"
        assert expected_denied in denied

        failures, active = licenses.validate_packages(
            [{"name": "bad-pkg", "version": "1.0.0", "license": expr, "url": ""}],
            "backend",
        )
        assert active == []
        assert len(failures) == 1
        assert "denied licence" in failures[0]
        assert expected_denied in failures[0]

    def test_unknown_license_fails_as_unverified(self):
        failures, active = licenses.validate_packages(
            [{"name": "mystery", "version": "0.2.0", "license": "Unknown", "url": ""}],
            "frontend",
        )
        assert active == []
        assert len(failures) == 1
        assert "unverified/incompatible licence" in failures[0]

    def test_active_exception_allows_package_and_records_in_summary(
        self, tmp_path: Path
    ):
        exc_file = tmp_path / "exceptions.json"
        exc_file.write_text(
            json.dumps(
                {
                    "exceptions": [
                        {
                            "ecosystem": "backend",
                            "package": "special-lib",
                            "version": "2.1.0",
                            "license": "GPL-3.0-only",
                            "reason": "Isolated dev utility pending removal",
                            "issue": "https://github.com/Muskankr/OpenSourceMate/issues/999",
                            "approved_by": "@maintainer",
                            "expires_on": "2099-01-01",
                        }
                    ]
                }
            ),
            encoding="utf-8",
        )
        loaded, errors = licenses.load_exceptions(exc_file, today=date(2026, 12, 1))
        assert errors == []
        assert len(loaded) == 1

        pkgs = [
            {"name": "fastapi", "version": "0.162.7", "license": "MIT", "url": ""},
            {
                "name": "special-lib",
                "version": "2.1.0",
                "license": "GPL-3.0-only",
                "url": "",
            },
        ]
        failures, active = licenses.validate_packages(pkgs, "backend", loaded)
        assert failures == []
        assert len(active) == 1
        assert active[0]["package"] == "special-lib@2.1.0"

        summary = licenses.summarize_licenses([], pkgs, active, failures)
        console_text = licenses.format_console_summary(summary)
        md_text = licenses.format_markdown_summary(summary)
        assert "Backend packages scanned:  2" in console_text
        assert "Active exceptions (1):" in console_text
        assert "special-lib@2.1.0" in console_text
        assert "Active Licence Exceptions" in md_text
        assert "@maintainer" in md_text

    def test_expired_exception_fails_validation(self, tmp_path: Path):
        exc_file = tmp_path / "exceptions.json"
        exc_file.write_text(
            json.dumps(
                {
                    "exceptions": [
                        {
                            "ecosystem": "frontend",
                            "package": "legacy-pkg",
                            "version": "*",
                            "license": "GPL-3.0-only",
                            "reason": "Expired waiver",
                            "approved_by": "@maintainer",
                            "expires_on": "2025-01-01",
                        }
                    ]
                }
            ),
            encoding="utf-8",
        )
        loaded, errors = licenses.load_exceptions(exc_file, today=date(2026, 12, 1))
        assert loaded == []
        assert len(errors) == 1
        assert "expired on 2025-01-01" in errors[0]

    def test_repo_exceptions_file_is_valid(self):
        assert EXCEPTIONS_PATH.exists()
        loaded, errors = licenses.load_exceptions(EXCEPTIONS_PATH)
        assert isinstance(loaded, list)
        assert errors == []


class TestSecurityWorkflowAndDocs:
    def test_security_workflow_generates_sboms_on_main_and_release(self):
        workflow = yaml.safe_load(WORKFLOW_PATH.read_text(encoding="utf-8"))
        triggers = workflow.get("on") or workflow.get(True)
        assert "main" in triggers["push"]["branches"]
        assert "published" in triggers["release"]["types"]

        jobs = workflow["jobs"]
        assert "license-compliance" in jobs
        assert "sbom" in jobs

        sbom_steps = jobs["sbom"]["steps"]
        sbom_script = "\n".join(str(step.get("run", "")) for step in sbom_steps)
        assert "cyclonedx-npm" in sbom_script
        assert "frontend-sbom.cdx.json" in sbom_script
        assert "cyclonedx-py" in sbom_script
        assert "backend-sbom.cdx.json" in sbom_script

        upload_steps = [
            step
            for step in sbom_steps
            if "actions/upload-artifact" in str(step.get("uses", ""))
        ]
        assert len(upload_steps) == 1
        assert upload_steps[0]["with"]["name"] == "cyclonedx-sbom"
        assert "sbom/*.cdx.json" in upload_steps[0]["with"]["path"]

        for job in jobs.values():
            for step in job.get("steps", []):
                uses = step.get("uses", "")
                if uses:
                    assert re.search(r"@[0-9a-f]{40}$", uses), (
                        f"Action must be pinned to a 40-char SHA: {uses}"
                    )

    def test_deny_list_and_exceptions_are_documented(self):
        doc_text = SECURITY_DOCS_PATH.read_text(encoding="utf-8")
        for marker in [
            "DENIED_LICENSES",
            "GPL-3.0-only",
            "AGPL-3.0-only",
            "SSPL-1.0",
            ".github/license-exceptions.json",
            "cyclonedx-sbom",
            "frontend-sbom.cdx.json",
            "backend-sbom.cdx.json",
        ]:
            assert marker in doc_text, f"Expected {marker!r} in docs/security-scanning.md"
