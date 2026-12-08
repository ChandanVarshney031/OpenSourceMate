# Issue Body Clarity Signal

Issue bodies are evaluated deterministically in both the backend (`backend/app/services/matching_service.py`) and frontend (`frontend/utils/issueClarity.ts`) with **no AI or external network calls**.

## Detected Signals

Up to six deterministic signals are extracted from the raw issue description:

| Signal | What is detected |
| :--- | :--- |
| Checklists | Markdown task items such as `- [ ]` or `- [x]` |
| Steps to reproduce | Phrases/headings such as `Steps to reproduce`, `How to reproduce`, or `Reproduction steps` |
| Expected behaviour | Phrases such as `Expected behaviour` / `Expected behavior`, `Expected output`, `Expected result`, or `Acceptance criteria` |
| File paths or code blocks | Fenced code blocks (` ``` `), inline code spans, or source file paths (e.g. `src/main.py`, `components/IssueCard.tsx`) |
| Links to relevant docs | Markdown links (`[label](url)`) or documentation/README/CONTRIBUTING URLs or paths |
| Minimum body length | Trimmed body length of at least `120` characters (`MIN_CLARITY_BODY_LENGTH = 120`) |

Empty, whitespace-only, or `null`/`undefined` bodies safely classify as **`Vague`** with `0` signals and `0` bonus points.

## Classification Thresholds & Capped Ranking Effect

| Rating | Signals Detected | Backend Ranking Bonus | Learning Mode Bonus |
| :--- | :--- | :--- | :--- |
| **Clear** | 4 to 6 signals | `+4` (`MAX_CLARITY_BONUS = 4`) | `+2` (`MAX_LEARNING_CLARITY_BONUS = 2`) |
| **OK** | 2 to 3 signals | `+2` | `+1` |
| **Vague** | 0 to 1 signals | `0` | `0` |

The ranking contribution is intentionally minor and strictly capped (`<= 4` out of `100` in `calculate_issue_score`, and `<= 2` in Learning Mode) so skill alignment and issue relevance remain the primary ranking drivers while clearer tickets surface above vague one-liners.

## UI Badge & Tooltip

Each issue card displays `<IssueClarityBadge />` (`Clarity: Clear`, `Clarity: OK`, or `Clarity: Vague`) with both a native `title` attribute and an accessible `role="tooltip"` popover listing every detected signal (or explaining when a description is empty or brief).
