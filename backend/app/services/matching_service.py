import math
import re
from collections import Counter
from datetime import UTC, datetime
from typing import Any

from app.services.scoring_config import DEFAULT_SCORING_CONFIG, ScoringConfig

SCORE_METHOD = "keyword-tfidf"
MAX_TEXT_POINTS = DEFAULT_SCORING_CONFIG.max_text_points
MAX_EMBEDDING_POINTS = DEFAULT_SCORING_CONFIG.max_embedding_points
MIN_CLARITY_BODY_LENGTH = 120
MAX_CLARITY_BONUS = 4

_CLARITY_CHECKLIST_RE = re.compile(r"(?m)^\s*(?:[-*+]|\d+\.)\s+\[[ xX]\]")
_CLARITY_STEPS_RE = re.compile(
    r"(?i)\b(?:steps?\s+to\s+reproduce|how\s+to\s+reproduce|reproduction\s+steps?|repro\s+steps?|to\s+reproduce)\b"
)
_CLARITY_EXPECTED_RE = re.compile(
    r"(?i)\b(?:expected\s+beha(?:viou?r|vior)|expected\s+(?:output|result|outcome)|acceptance\s+criteria)\b"
)
_CLARITY_CODE_FENCE_RE = re.compile(r"```[\s\S]*?```")
_CLARITY_INLINE_CODE_RE = re.compile(r"`[^`\n]{2,}`")
_CLARITY_FILE_PATH_RE = re.compile(
    r"(?<![A-Za-z0-9:/])(?:[A-Za-z0-9_.-]+/)+[A-Za-z0-9_.-]+\.[A-Za-z0-9]{1,8}\b"
    r"|\b[A-Za-z0-9_-]+\.(?:py|ts|tsx|js|jsx|rs|go|java|rb|md|json|yml|yaml|css|scss|html|sql|sh)\b"
)
_CLARITY_MD_LINK_RE = re.compile(r"\[[^\]]+\]\((?:https?://|/|#|\.)[^)]+\)")
_CLARITY_DOC_URL_RE = re.compile(
    r"https?://\S*(?:docs|documentation|readme|contributing|wiki|guide|manual|mdn|react\.dev|fastapi|nextjs|python\.org)\S*",
    re.IGNORECASE,
)
_CLARITY_DOC_PATH_RE = re.compile(
    r"\b(?:README\.md|CONTRIBUTING\.md|docs/[A-Za-z0-9_./-]+)\b",
    re.IGNORECASE,
)


def evaluate_issue_clarity(body: str | None) -> dict[str, Any]:
    """Deterministically evaluate issue body clarity for beginner-friendly ranking.

    No AI or external network service is called. Checks six structured signals:
    checklists, steps to reproduce, expected behaviour, file paths or code blocks,
    links to relevant docs, and minimum body length (120 characters).

    Classification thresholds:
    - Clear: >= 4 signals -> +4 ranking bonus (capped at MAX_CLARITY_BONUS = 4)
    - OK:    2-3 signals -> +2 ranking bonus
    - Vague: 0-1 signals (including empty bodies) -> 0 ranking bonus
    """
    text = body.strip() if isinstance(body, str) else ""
    if not text:
        return {
            "label": "Vague",
            "score": 0,
            "max_score": 6,
            "signals": [],
            "ranking_bonus": 0,
            "summary": "No clarity signals detected (empty or brief description).",
        }

    signals: list[str] = []
    if _CLARITY_CHECKLIST_RE.search(text):
        signals.append("Checklists")
    if _CLARITY_STEPS_RE.search(text):
        signals.append("Steps to reproduce")
    if _CLARITY_EXPECTED_RE.search(text):
        signals.append("Expected behaviour")
    if (
        _CLARITY_CODE_FENCE_RE.search(text)
        or _CLARITY_INLINE_CODE_RE.search(text)
        or _CLARITY_FILE_PATH_RE.search(text)
    ):
        signals.append("File paths or code blocks")
    if (
        _CLARITY_MD_LINK_RE.search(text)
        or _CLARITY_DOC_URL_RE.search(text)
        or _CLARITY_DOC_PATH_RE.search(text)
    ):
        signals.append("Links to relevant docs")
    if len(text) >= MIN_CLARITY_BODY_LENGTH:
        signals.append("Minimum body length")

    signal_count = len(signals)
    if signal_count >= 4:
        label = "Clear"
        raw_bonus = 4
    elif signal_count >= 2:
        label = "OK"
        raw_bonus = 2
    else:
        label = "Vague"
        raw_bonus = 0

    ranking_bonus = min(raw_bonus, MAX_CLARITY_BONUS)
    summary = (
        f"{label} ({signal_count}/6 signals: {', '.join(signals)})"
        if signals
        else "No clarity signals detected (empty or brief description)."
    )

    return {
        "label": label,
        "score": signal_count,
        "max_score": 6,
        "signals": signals,
        "ranking_bonus": ranking_bonus,
        "summary": summary,
    }

_TOKEN = re.compile(r"[a-z0-9][a-z0-9+#.\-]*")


def _tokens(text: str | None) -> list[str]:
    return [t.strip(".-") for t in _TOKEN.findall((text or "").lower())]


def _skill_entries(user_skills: list) -> dict[str, float]:
    """Accept plain names or {"name", "weight"} dicts; return lower-case name -> weight."""
    entries = {}

    for skill in user_skills:
        if isinstance(skill, dict):
            entries[skill["name"].lower()] = float(skill.get("weight", 1.0))
        else:
            entries[str(skill).lower()] = 1.0

    return entries


def _issue_term_counts(
    issue: dict,
    skill_names: set[str],
    config: ScoringConfig = DEFAULT_SCORING_CONFIG,
) -> Counter[str]:
    """Weighted mentions of each skill: title counts 3x, labels and repo name 2x, body 1x."""
    fields = (
        (issue.get("title"), config.title_term_weight),
        (" ".join(issue.get("labels", [])), config.labels_term_weight),
        (issue.get("repository"), config.repo_term_weight),
        (issue.get("body"), config.body_term_weight),
    )
    counts: Counter[str] = Counter()

    for text, weight in fields:
        tokens = _tokens(text)
        joined = " " + " ".join(tokens) + " "

        for name in skill_names:
            if " " in name:
                counts[name] += weight * joined.count(f" {name} ")
            else:
                counts[name] += weight * tokens.count(name)

    return counts


def categorize_issue_freshness(
    updated_at_str: str | None,
    now: datetime | None = None,
    config: ScoringConfig = DEFAULT_SCORING_CONFIG,
) -> dict:
    """
    Categorize issue freshness into 'Active', 'Recent', or 'Stale'
    along with days since last update, human-readable label, and is_stale flag.
    """
    if not updated_at_str:
        return {
            "status": "Unknown",
            "days_ago": None,
            "label": "Unknown activity",
            "is_stale": False,
        }

    try:
        updated = datetime.fromisoformat(updated_at_str.replace("Z", "+00:00"))
        current_time = now or datetime.now(UTC)
        days = max(0, (current_time - updated).days)

        if days <= config.freshness_active_days_threshold:
            status = "Active"
            is_stale = False
        elif days <= config.freshness_stale_days_threshold:
            status = "Recent"
            is_stale = False
        else:
            status = "Stale"
            is_stale = True

        if days == 0:
            label = "Updated today"
        elif days == 1:
            label = "Updated yesterday"
        else:
            label = f"Updated {days}d ago"

        return {
            "status": status,
            "days_ago": days,
            "label": label,
            "is_stale": is_stale,
        }
    except (ValueError, TypeError):
        return {
            "status": "Unknown",
            "days_ago": None,
            "label": "Unknown activity",
            "is_stale": False,
        }


def build_idf(
    issues: list[dict],
    user_skills: list,
    config: ScoringConfig = DEFAULT_SCORING_CONFIG,
) -> dict[str, float]:
    """Inverse document frequency of each skill over the fetched issues.

    A skill that shows up in every issue (the one we searched for) says little
    about which issue fits best, so it gets a lower weight than a rare one.
    """
    names = set(_skill_entries(user_skills))
    document_frequency: Counter[str] = Counter()

    for issue in issues:
        for name, count in _issue_term_counts(issue, names, config=config).items():
            if count:
                document_frequency[name] += 1

    total = len(issues)

    return {
        name: math.log((total + 1) / (document_frequency[name] + 1)) + 1
        for name in names
    }


def calculate_issue_score(
    issue: dict,
    user_skills: list,
    idf: dict[str, float] | None = None,
    embedding_similarity: float | None = None,
    config: ScoringConfig = DEFAULT_SCORING_CONFIG,
) -> dict:
    """
    Calculate a transparent compatibility score between
    a GitHub issue and a user's skills using configurable weights.
    """

    score = 0
    reasons = []
    skills = _skill_entries(user_skills)

    labels = {label.lower() for label in issue.get("labels", [])}

    # -----------------------------------
    # 1. Skill / language match
    # -----------------------------------

    issue_language = issue.get("language")

    # The language only counts when it is known and in the profile, and
    # a skill the user relies on more is worth more.
    if issue_language and issue_language.lower() in skills:
        score += round(config.language_match_weight * skills[issue_language.lower()])
        reasons.append(f"Your profile includes {issue_language}.")

    # -----------------------------------
    # 1b. Skills mentioned in the title, body, labels or repo name
    # -----------------------------------

    counts = _issue_term_counts(issue, set(skills), config=config)
    idf = idf or {}
    matched_skills = []
    text_points = 0.0

    for name, count in counts.items():
        if not count:
            continue

        matched_skills.append(name)
        # Repeated mentions help, with diminishing returns.
        text_points += (
            config.text_term_multiplier
            * skills[name]
            * idf.get(name, 1.0)
            * (1 + math.log(count))
            / config.text_log_scale_divisor
        )

    text_points = min(round(text_points), config.max_text_points)

    # Optional semantic score, only present when the embedding model is available.
    if embedding_similarity is not None:
        embedding_points = round(config.max_embedding_points * embedding_similarity)
        if embedding_points:
            score += embedding_points
            reasons.append("The issue is semantically close to your skills.")

    if text_points:
        score += text_points
        reasons.append("The issue mentions " + ", ".join(sorted(matched_skills)) + ".")

    # -----------------------------------
    # 2. Good first issue
    # -----------------------------------

    if "good first issue" in labels:
        score += config.good_first_issue_bonus
        reasons.append("This issue is marked as a good first issue.")

    # -----------------------------------
    # 3. Help wanted
    # -----------------------------------

    if "help wanted" in labels:
        score += config.help_wanted_bonus
        reasons.append("The repository is actively looking for contributors.")

    # -----------------------------------
    # 4. Issue activity
    # -----------------------------------

    updated_at = issue.get("updated_at")

    if updated_at:
        try:
            updated = datetime.fromisoformat(updated_at.replace("Z", "+00:00"))

            days_old = (datetime.now(UTC) - updated).days

            if days_old <= config.activity_recent_days_threshold:
                score += config.activity_recent_bonus
                reasons.append("This issue has been active recently.")

            elif days_old <= config.activity_moderate_days_threshold:
                score += config.activity_moderate_bonus
                reasons.append("This issue has recent activity.")

        except ValueError:
            pass

    # -----------------------------------
    # 5. Comment count
    # -----------------------------------

    comments = issue.get("comments", 0)

    if comments <= config.comments_max_threshold:
        score += config.comments_manageable_bonus
        reasons.append("The issue has a manageable discussion size.")

    # -----------------------------------
    # 6. Issue body clarity (capped beginner-friendly factor)
    # -----------------------------------

    clarity = evaluate_issue_clarity(issue.get("body"))
    clarity_bonus = min(clarity["ranking_bonus"], MAX_CLARITY_BONUS)
    if clarity_bonus > 0:
        score += clarity_bonus
        reasons.append(
            f"Issue description clarity rated {clarity['label']} (+{clarity_bonus} clarity bonus)."
        )

    # Keep the uncapped value so results that both reach 100 can still be ordered.
    raw_score = score

    # Clamp score strictly within [min_score, max_score]
    score = max(config.min_score, min(score, config.max_score))

    freshness = categorize_issue_freshness(updated_at, config=config)

    return {
        "score": score,
        "freshness": freshness,
        "clarity": clarity,
        "raw_score": raw_score,
        "matched_skills": sorted(matched_skills),
        "score_method": (
            "keyword-tfidf+embeddings"
            if embedding_similarity is not None
            else SCORE_METHOD
        ),
        "reasons": reasons,
    }


DEFAULT_MAX_ISSUES_PER_REPO: int = 3


def _get_issue_repository(issue: dict) -> str:
    """Extract normalized repository identifier from issue dictionary."""
    repo = issue.get("repository") or issue.get("repo")
    if isinstance(repo, dict):
        return str(repo.get("full_name") or repo.get("name") or "unknown").strip().lower()
    return str(repo or "unknown").strip().lower()


def apply_repository_diversity_cap(
    issues: list[dict],
    max_per_repo: int = DEFAULT_MAX_ISSUES_PER_REPO,
) -> tuple[list[dict], list[dict]]:
    """
    Apply a configurable diversity cap on issues per repository in the ranked list.
    Keeps the highest scoring ones while strictly preserving the relative order
    of the remaining items.

    Args:
        issues: List of issue dictionaries sorted by score descending.
        max_per_repo: Maximum allowed issues per repository in the primary list (default 3).
                      If None or <= 0, no cap is applied (all issues kept).

    Returns:
        tuple[list[dict], list[dict]]: (capped_issues, hidden_issues)
        where:
        - capped_issues contains at most `max_per_repo` items per repository,
          preserving their original relative ordering.
        - hidden_issues contains the issues exceeding the cap for each repository,
          preserving their original relative ordering.
    """
    if max_per_repo is None or max_per_repo <= 0:
        return list(issues), []

    repo_counts: dict[str, int] = {}
    kept: list[dict] = []
    hidden: list[dict] = []

    for issue in issues:
        repo_key = _get_issue_repository(issue)
        current_count = repo_counts.get(repo_key, 0)
        if current_count < max_per_repo:
            repo_counts[repo_key] = current_count + 1
            kept.append(issue)
        else:
            hidden.append(issue)

    return kept, hidden
