# Security Scanning

The **Security** workflow (`.github/workflows/security.yml`) runs on every pull request to `main`, on every push to `main`, on every published GitHub release, every Monday at 05:00 UTC, and on demand from the Actions tab (**Run workflow**). It runs independently from `.github/workflows/ci.yml` so security and CodeQL scans do not slow down the main CI checks.

Dependabot (`.github/dependabot.yml`) is also enabled for `/frontend` (`npm`), `/backend` (`pip`), and `/` (`github-actions`) with weekly grouped update pull requests every Monday at 06:00 UTC.

## What runs

| Job | Tool | Scope | Fails the job on |
|---|---|---|---|
| `npm-audit` | `npm audit` | `frontend/package-lock.json` | high or critical advisory in a production dependency |
| `pip-audit` | [pip-audit](https://github.com/pypa/pip-audit) | `backend/requirements.txt` and what it installs | any known vulnerability that is not on the ignore list in the workflow |
| `license-compliance` | `license-checker` + `pip-licenses` (`scripts/third_party_licenses.py`) | frontend production npm tree & backend `requirements.txt` | any denied or unverified licence not covered by an active exception, expired exceptions, or stale `THIRD_PARTY_NOTICES.md` |
| `sbom` | `@cyclonedx/cyclonedx-npm` + `cyclonedx-bom` (`cyclonedx-py`) | frontend production npm tree & backend `requirements.txt` | invalid/empty SBOM output; uploads `cyclonedx-sbom` artifact (`sbom/frontend-sbom.cdx.json` and `sbom/backend-sbom.cdx.json`) |
| `bandit` | [Bandit](https://bandit.readthedocs.io/) | `backend/app` | medium or high severity finding |
| `codeql` | [GitHub CodeQL](https://codeql.github.com/) | Python and JavaScript/TypeScript | see below |

Some steps are report only (`continue-on-error`): `npm audit` including dev dependencies, and Bandit low severity findings. They show a warning on the job and the full output is in the log, but they do not fail it.

CodeQL results are uploaded to **Security > Code scanning**. On a pull request GitHub marks the check as failed for new alerts of high or critical security severity by default. Lower severity alerts are listed in the check but do not block.

## Which severities block a merge

| Severity | Blocks a merge? |
|---|---|
| Critical or high (npm production dependency, pip-audit, CodeQL, Bandit high) | Yes, fix it or get a maintainer to accept the risk in the PR |
| Medium (Bandit, CodeQL) | Bandit medium blocks. CodeQL medium does not block, but fix it if it is in code you changed |
| Low, moderate or informational | No. Fix it when it is cheap, otherwise open an issue |

The jobs only fail. To actually stop a merge, a maintainer has to mark the jobs as required status checks in the branch protection rules for `main`.

## Triaging a finding

1. Open the failed job and read the report. Work out whether the finding is in code or a dependency that your pull request touched, or something that was already on `main`.
2. **Dependency advisory (npm audit, pip-audit)**
   - Check the fixed version in the report. For npm, `cd frontend && npm audit fix` bumps the lockfile for compatible fixes; look at the diff before committing it and do not use `--force` without discussing it. For Python, bump the pin in `backend/requirements.txt` and run the backend tests.
   - If the fix needs a major upgrade or a code change, open an issue with the advisory id, the affected package and the fix version. Only then add the id to the ignore list in `security.yml` (the `--ignore-vuln` lines of the pip-audit step) with a comment that says why. Remove it again when the fix lands.
3. **Bandit**
   - Fix the code if the finding is real.
   - If it is a false positive, add `# nosec B###` on that line with a one line reason, for example `# nosec B324 - not used for security`. Reviewers should be able to see why.
4. **CodeQL**
   - Open the alert under **Security > Code scanning** and read the data flow shown for it.
   - Fix real problems. If the alert is a false positive, dismiss it in the alert page with the reason "false positive" or "won't fix" and a note. Do not dismiss an alert without a note.
5. **Dependabot alerts & weekly grouped PRs**
   - Review weekly grouped PRs every Monday for `frontend` (`npm`), `backend` (`pip`), and `github-actions` (`/`).
   - Verify CI (`ci.yml`) and Security (`security.yml`) checks pass before merging grouped minor/patch updates.
   - For major version bumps or high/critical Dependabot security alerts under **Security > Dependabot**, check breaking changes in release notes, run local tests, and prioritize patching production dependencies first.
   - If a Dependabot alert is a false positive or unreachable in OpenSourceMate's runtime, dismiss it with a clear explanatory comment and link any follow-up tracking issue.
6. **Real vulnerabilities in the project itself**: do not discuss exploitable details in a public issue or pull request. Follow [SECURITY.md](../SECURITY.md).

Findings that are not fixed in the same pull request must be tracked in an issue, so they do not silently pile up.

## Dependency Licence Policy, Deny List & Exceptions

OpenSourceMate is distributed under the **MIT License** ([`LICENSE`](../LICENSE)). The `license-compliance` job in `.github/workflows/security.yml` runs [`scripts/third_party_licenses.py`](../scripts/third_party_licenses.py) using `license-checker` (frontend) and `pip-licenses` (backend), prints a per-ecosystem licence summary to the job log and GitHub Step Summary, verifies [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md), and enforces our licence policy.

### Permitted & Denied Licences

- **Permitted (`ALLOWED_LICENSES`)**: `MIT`, `MIT-0`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `BSD License`, `ISC`, `0BSD`, `PSF-2.0`, `CC0-1.0`, `Unlicense`, `CC-BY-4.0`, `MPL-2.0`, and `LGPL-3.0-or-later`. Dual-licenced packages (for example `MIT OR GPL-3.0-only`) pass when at least one `OR` branch is permitted.
- **Denied (`DENIED_LICENSES`)**: Licences incompatible with MIT redistribution or lacking clear open-source grant **fail the CI job immediately**:
  - **Strong & Network Copyleft**: `GPL-2.0`, `GPL-2.0-only`, `GPL-2.0-or-later`, `GPL-3.0`, `GPL-3.0-only`, `GPL-3.0-or-later`, `AGPL-1.0`, `AGPL-1.0-only`, `AGPL-1.0-or-later`, `AGPL-3.0`, `AGPL-3.0-only`, `AGPL-3.0-or-later`, `EUPL-1.1`, `EUPL-1.2`, `CPAL-1.0`, `OSL-3.0`
  - **Source-Available / Non-OSI**: `SSPL-1.0`, `BSL-1.1`
  - **Ambiguous / Proprietary / Non-Open**: `WTFPL`, `UNLICENSED` *(npm all-rights-reserved)*, `PROPRIETARY`
- **Unverified / Missing**: Missing, `Unknown`, `None`, or unmapped custom strings also fail validation so unrecognized licences cannot slip in silently.

### How to Handle Exceptions

When `license-compliance` fails on a package, follow these steps in order:

1. **Check upstream metadata first**: Confirm whether the package is dual-licenced or has outdated PyPI/npm classifier metadata (`UNKNOWN` when the repository ships an `MIT` `LICENSE` file). Prefer upgrading or replacing the dependency with an MIT/Apache-2.0/BSD alternative.
2. **If no drop-in replacement exists**, open a GitHub issue recording the package name, ecosystem (`frontend` or `backend`), licence identifier, and why its runtime usage complies with OpenSourceMate's MIT distribution.
3. **Register a time-bound exception** in [`.github/license-exceptions.json`](../.github/license-exceptions.json) after maintainer approval:

   ```json
   {
     "exceptions": [
       {
         "ecosystem": "backend",
         "package": "example-pkg",
         "version": "1.2.3",
         "license": "GPL-3.0-only",
         "reason": "Temporary transitive dependency pending upstream migration",
         "issue": "https://github.com/Muskankr/OpenSourceMate/issues/000",
         "approved_by": "@maintainer-handle",
         "expires_on": "2027-06-01"
       }
     ]
   }
   ```

   - `version` may be an exact version (recommended) or `"*"` for all versions.
   - `expires_on` (`YYYY-MM-DD`) is checked on every CI run — expired exceptions fail the job automatically until renewed or removed.
   - All active exceptions are printed in the job summary so maintainers can audit them continuously.

## CycloneDX SBOM Artifacts

On every `main` build, pull request, published GitHub release, weekly Monday scan, and manual workflow dispatch, the `sbom` job in `.github/workflows/security.yml` generates CycloneDX JSON Software Bill of Materials artifacts:

- **Frontend (`sbom/frontend-sbom.cdx.json`)**: generated with `@cyclonedx/cyclonedx-npm` (`--omit dev`) from `frontend/package-lock.json`.
- **Backend (`sbom/backend-sbom.cdx.json`)**: generated with `cyclonedx-bom` (`cyclonedx-py environment`) from an isolated virtual environment containing only `backend/requirements.txt`.

Both files are validated for CycloneDX structure and uploaded together as the `cyclonedx-sbom` workflow artifact (retained for 90 days) in GitHub Actions.

## Running the scans locally

```bash
# frontend (needs only package-lock.json)
cd frontend
npm audit --omit=dev --audit-level=high
npx --yes --package=@cyclonedx/cyclonedx-npm@7.0.1 cyclonedx-npm --omit dev --output-format JSON --output-file ../sbom/frontend-sbom.cdx.json

# backend & licence compliance
pip install pip-audit bandit pip-licenses==5.5.0 cyclonedx-bom==9.0.2
pip-audit -r backend/requirements.txt
bandit -r backend/app -ll
python scripts/third_party_licenses.py --check --exceptions-file .github/license-exceptions.json
```

CodeQL only runs on GitHub.
