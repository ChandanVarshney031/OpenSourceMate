import re
from urllib.parse import urlparse
from app.exceptions import InvalidUsernameError

GITHUB_USERNAME_REGEX = re.compile(
    r"^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$"
)

RESERVED_GITHUB_PATHS = {
    "about",
    "account",
    "collections",
    "contact",
    "customer-stories",
    "enterprise",
    "events",
    "explore",
    "features",
    "issues",
    "join",
    "login",
    "marketplace",
    "notifications",
    "organizations",
    "orgs",
    "pricing",
    "pulls",
    "readme",
    "search",
    "security",
    "session",
    "sessions",
    "settings",
    "site",
    "sponsors",
    "team",
    "topics",
    "trending",
}


def parse_github_profile_url(raw_input: str | None) -> tuple[str | None, str | None]:
    """Parse a raw input that may be a plain username or a GitHub profile URL.

    Returns:
        (extracted_username, error_message):
        - If input is a valid profile URL or plain username: (username, None)
        - If input is a repository URL or invalid non-profile URL: (None, error_message)
    """
    if not raw_input:
        return None, "Please enter a GitHub username."

    clean = raw_input.strip()
    if not clean:
        return None, "Please enter a GitHub username."

    lower = clean.lower()
    is_url_like = (
        bool(re.match(r"^https?://", clean, re.I))
        or lower.startswith("www.")
        or "github.com" in lower
    )

    if not is_url_like:
        return clean.lstrip("@"), None

    url_str = clean
    if not re.match(r"^https?://", url_str, re.I):
        url_str = f"https://{url_str}"

    try:
        parsed = urlparse(url_str)
    except Exception:
        return None, "Invalid URL format. Please enter a valid GitHub profile URL or username."

    hostname = (parsed.hostname or "").lower()
    if hostname not in ("github.com", "www.github.com"):
        return None, "Only GitHub profile URLs (github.com/<username>) are supported."

    segments = [s.strip() for s in parsed.path.split("/") if s.strip()]

    if not segments:
        return None, "Please enter a GitHub username or profile URL."

    first_segment = segments[0]
    if first_segment.lower() in RESERVED_GITHUB_PATHS:
        return None, f"The URL path '/{first_segment}' is a reserved GitHub page, not a user profile."

    if len(segments) > 1:
        return None, "Please enter a user profile URL, not a repository URL (e.g. 'github.com/torvalds')."

    return first_segment.lower(), None


def is_valid_github_username(username: str | None) -> bool:
    """Check if a username satisfies GitHub username conventions.

    GitHub username requirements:
    - 1 to 39 characters long.
    - May contain alphanumeric characters or single hyphens.
    - Cannot begin or end with a hyphen.
    - Cannot contain consecutive hyphens.
    """
    if not username:
        return False
    clean = username.strip()
    return bool(GITHUB_USERNAME_REGEX.fullmatch(clean))


def normalize_github_username(username: str | None) -> str:
    """Normalize a GitHub username to its canonical lowercase form, stripping leading @ and whitespace."""
    if not username:
        return ""
    clean = username.strip().lstrip("@")
    return clean.lower()


def validate_github_username(username: str | None) -> str:
    """Validate and return normalized canonical lowercase GitHub username, raising InvalidUsernameError if invalid."""
    if not username:
        raise InvalidUsernameError(username="")

    extracted, error = parse_github_profile_url(username)
    if error:
        raise InvalidUsernameError(username=username, message=error)

    clean = normalize_github_username(extracted)
    if not is_valid_github_username(clean):
        raise InvalidUsernameError(username=username)
    return clean.lower()


SKILL_REGEX = re.compile(r"^[a-zA-Z0-9+#.\- ]{1,50}$")


def is_valid_skill(skill: str | None) -> bool:
    """Check if a skill name satisfies standard naming conventions (1-50 chars, alphanumeric + symbols)."""
    if not skill or not isinstance(skill, str):
        return False
    clean = skill.strip()
    if not clean or len(clean) > 50:
        return False
    return bool(SKILL_REGEX.fullmatch(clean))


def validate_skill(skill: str | None) -> str:
    """Validate and return cleaned skill string, raising ValueError if invalid."""
    if not skill or not isinstance(skill, str):
        raise ValueError("Skill name cannot be empty.")
    clean = skill.strip()
    if not is_valid_skill(clean):
        raise ValueError(
            f"Invalid skill name '{skill}'. Must be 1-50 characters containing letters, numbers, +, #, ., -, or spaces."
        )
    return clean


GITHUB_REPO_NAME_REGEX = re.compile(r"^[a-zA-Z0-9._-]{1,100}$")


def parse_github_issue_or_repo_url(raw_url: str | None) -> dict[str, str | int]:
    """Strictly parse a GitHub repository or issue URL on github.com.

    Accepted formats:
    - https://github.com/<owner>/<repo>
    - https://github.com/<owner>/<repo>/issues/<number>

    Raises:
        ValueError: With a clear user-facing explanation for empty, malformed,
            non-GitHub, pull-request, or unsupported path URLs.
    """
    if not raw_url or not isinstance(raw_url, str) or not raw_url.strip():
        raise ValueError("Please enter a GitHub issue or repository URL.")

    clean = raw_url.strip()
    if not re.match(r"^https?://", clean, re.IGNORECASE):
        raise ValueError(
            "Invalid URL format. Include https:// (e.g. https://github.com/owner/repo or https://github.com/owner/repo/issues/123)."
        )

    try:
        parsed = urlparse(clean)
    except Exception as exc:
        raise ValueError("Invalid URL format. Please enter a valid GitHub URL.") from exc

    if parsed.scheme.lower() not in ("http", "https"):
        raise ValueError("Only http:// or https:// GitHub URLs are supported.")

    if parsed.username or parsed.password:
        raise ValueError("URL must not include credentials.")

    hostname = (parsed.hostname or "").lower()
    if hostname not in ("github.com", "www.github.com"):
        raise ValueError(
            "Only github.com repository or issue URLs are supported (non-GitHub hosts are rejected)."
        )

    segments = [seg.strip() for seg in parsed.path.split("/") if seg.strip()]
    if len(segments) < 2:
        raise ValueError(
            "URL must point to a GitHub repository (github.com/owner/repo) or issue (github.com/owner/repo/issues/123)."
        )

    owner, repo = segments[0], segments[1]
    if owner.lower() in RESERVED_GITHUB_PATHS:
        raise ValueError(
            f"The path '/{owner}' is a reserved GitHub page, not a repository owner."
        )
    if not is_valid_github_username(owner):
        raise ValueError(f"Invalid GitHub repository owner '{owner}'.")

    if repo in (".", "..") or not GITHUB_REPO_NAME_REGEX.fullmatch(repo):
        raise ValueError(f"Invalid GitHub repository name '{repo}'.")

    repo_slug = f"{owner}/{repo}"
    canonical_repo_url = f"https://github.com/{repo_slug}"

    if len(segments) == 2:
        return {
            "kind": "repository",
            "owner": owner,
            "repo": repo,
            "repository": repo_slug,
            "canonical_url": canonical_repo_url,
        }

    if len(segments) == 4 and segments[2].lower() == "issues":
        issue_num_str = segments[3]
        if not re.fullmatch(r"[1-9]\d*", issue_num_str):
            raise ValueError(
                "Invalid GitHub issue number in URL. Expected a positive integer (e.g. /issues/123)."
            )
        issue_number = int(issue_num_str)
        return {
            "kind": "issue",
            "owner": owner,
            "repo": repo,
            "repository": repo_slug,
            "issue_number": issue_number,
            "canonical_url": f"{canonical_repo_url}/issues/{issue_number}",
        }

    if len(segments) >= 3 and segments[2].lower() in ("pull", "pulls"):
        raise ValueError(
            "Pull request URLs are not supported. Please paste a GitHub repository or issue URL."
        )

    raise ValueError(
        "Unsupported GitHub URL path. Only repository (github.com/owner/repo) and issue (github.com/owner/repo/issues/123) URLs are supported."
    )
