# Visual Regression Testing with Playwright

## Overview
Visual regression testing ensures that intentional UI updates look pixel-perfect and unintentional style regressions or layout shifts (in cards, badges, charts, and pages) are caught before landing in production.

This suite covers:
- **Pages (Issue #267)**:
  - Landing Page: Top hero banner, search form, feature cards, and footer.
  - Profile Analyzer: Results cards, skill proficiency distribution, and matched issue cards.
  - Compare Profiles: Dual comparison column layout, diff indicators, and badges.
- **Components in Light and Dark Themes (Issue #485)**:
  - **Issue Card**: Repository tag, responsiveness signal, issue title, difficulty badge, match score, description, and action buttons.
  - **Skill Badge List**: Detected skills, proficiency badges, repository count, and evidence drilldown toggles.
  - **Difficulty Badges**: Beginner, Intermediate, and Advanced difficulty badges.
  - **Skill Chart**: Color-blind safe donut chart and breakdown.
  - **Storybook Stories**: Component visual states documented in `frontend/stories/`.

---

## Configuration & Determinism Guarantees

In `frontend/playwright.config.ts`:
1. **Disabled Animations**: `animations: "disabled"` suppresses CSS transitions, pulses, and framer-motion transforms to ensure deterministic screenshot captures.
2. **Deterministic Fonts**: Configured to standard sans-serif system fallbacks (`Inter, -apple-system, sans-serif`) to prevent cross-platform font rendering shifts.
3. **Viewport Matrix**:
   - `desktop-dark`: 1280x800, Dark Theme
   - `desktop-light`: 1280x800, Light Theme
   - `mobile-dark`: 375x667 (iPhone 13), Dark Theme
   - `mobile-light`: 375x667 (iPhone 13), Light Theme
4. **Tolerance Threshold**: `maxDiffPixelRatio: 0.02` (2% threshold) allows negligible subpixel anti-aliasing variations while immediately flagging intentional layout or color shifts.
5. **Masking Dynamic Content**: Volatile dynamic content such as build timestamps, version badges (`[data-testid="build-version-badge"]`), or dynamic dates are automatically masked during comparison.

---

## Running Visual Tests

### Run Full Visual Comparison Suite
```bash
cd frontend
npm run test:visual
```

### Run Component Visual Tests
```bash
cd frontend
npx playwright test e2e/componentsVisual.spec.ts
```

### Run in a Specific Theme/Viewport Project
```bash
npx playwright test e2e/componentsVisual.spec.ts --project=desktop-dark
npx playwright test e2e/componentsVisual.spec.ts --project=desktop-light
```

---

## How to Review and Update Snapshots

### Reviewing Visual Diffs
When a test fails due to visual mismatch:
1. Playwright generates an HTML report and saves diff images in `frontend/test-results/`.
2. Open the HTML report:
   ```bash
   npx playwright show-report
   ```
3. Inspect the three-panel comparison:
   - **Expected (Baseline)**: The approved screenshot reference.
   - **Actual**: The current rendering in your branch.
   - **Diff**: Highlighted red pixels showing the exact layout or color mutation.

### Updating Baseline Snapshots
When an intentional UI redesign, badge styling change, or chart refactoring occurs:
1. Run Playwright with the `--update-snapshots` flag:
   ```bash
   cd frontend
   npx playwright test e2e/componentsVisual.spec.ts --update-snapshots
   ```
2. Review the modified image files in `frontend/e2e/snapshots/` to verify they represent the desired visual change.
3. Commit the updated snapshot files alongside your feature code in the PR.

---

## CI Pipeline Integration

In GitHub Actions (`.github/workflows/ci.yml`):
- The `visual` workflow job runs component visual regression tests across both light and dark themes.
- If an unexpected visual difference exceeds the threshold, the test fails.
- **Artifact Upload**: The workflow automatically preserves the HTML report and diff images as a downloadable artifact named `visual-regression-diff-report` (`if: failure()`). Reviewers can download the artifact and view the diff image without checking out the branch locally.
