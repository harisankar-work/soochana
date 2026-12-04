# Milestone 16: product, design and QA changes

This report covers the work merged on 4 December 2026 after the Milestone 14 evaluation: PRs 6 and 8 to 17. These changes are about getting feedback in, getting results out, and making the app easier to read. They don't change the models, the grouping presets or the sentiment rules, so the [Milestone 14 accuracy results](milestone-14-generalisation.md) still apply.

All numbers below were measured on 4 December 2026 on a local production build of `main` at `e220b15` (the build served at https://soochana.vercel.app), with Chromium and Playwright. Where a number comes from a pull request's own checks, the PR is named.

## What changed

| Area | Change | PR |
| --- | --- | --- |
| Getting feedback in | Paste rows from a spreadsheet, load a shared Google Sheets or CSV link, and recognise exports from Google Play, Zendesk, Freshdesk, Intercom, Typeform, Trustpilot, Canny and Google Forms. Adds a title/subject field, UTF-16 files and more date formats, and reads day/month order from the whole column. | 9 |
| Trends | Each issue shows Rising, Falling, No clear change or why there is no trend. It compares the issue's share of dated feedback in the latest period with the period before, using a one-sided binomial test at 95%. | 8, 11 |
| Exports | Ticket wording follows the group's sentiment, the Markdown table renders, automatic groups say whether a person reviewed them, and there is a plain-text summary for Slack, Teams or email. | 6, 9 |
| Issue titles | Discovered groups are named by a short clause from their own reviews that contains the group's distinctive words. If no clause fits, the title falls back to keywords, then to the start of the representative review. | 6, 17 |
| Suggested scores | Severity and evidence confidence are suggested from the data, with reasons, and only fill blank fields. Business impact, urgency and effort are never suggested. | 6 |
| Sentiment review flags | A Positive label on a 1–2★ review or a Negative label on a 4–5★ review is flagged for review. The label isn't changed, because the rating can be wrong too. | 17 |
| Design | Minimal design with a teal accent, the system font, a dark theme that follows the system, a light/dark switch, Liquid Glass navigation and a shorter home page. | 10, 12 to 16 |
| QA fixes | Fixed eight bugs from the 4 December QA report: the dark sidebar and chart tracks, the sentiment-by-source table width, the manual issue form, a sample CSV link, plural counts, and the browser now asks before closing when work would be lost. | 17 |

## Results

### Automated tests

147 of 147 unit and component tests pass in 15 files. The count grew from 121 at PR 6 to 147 at PR 17, and to 148 with the PR 20 navigation test.

### Accessibility and layout

axe-core 4 checked WCAG 2.0 and 2.1 A and AA rules on five views: home, plus the four pages with the prepared demo loaded. Each view was checked in light and dark mode at 1440 px and 390 px wide.

| Width | Light | Dark |
| --- | --- | --- |
| 1440 px | No violations on 5 of 5 views | No violations on 5 of 5 views |
| 390 px (phone) | 1 rule fails on every view | 1 rule fails on every view |

**New finding, since fixed:** on phones, three of the four tab-bar links showed a short label ("Home", "Issues", "Priorities") that was not part of their accessible name ("Dashboard", "Issue Explorer", "Prioritization"). ("Feedback" passed because it is part of "Feedback Analysis".) axe reports this as `label-content-name-mismatch` (WCAG 2.5.3, Label in Name). A speech-input user who says "click Issues" might not reach the link. PRs 15 to 17 reported no violations because they checked desktop widths only.

**Fix (PR 20):** each link is now named by the label it shows. Phones show and announce the short label, and wider screens show and announce the full name. After the fix, axe found no violations in all 20 combinations of view, theme and width, and `npm run qa:demo` passes at 320, 390 and 1440 px. The QA scripts now find navigation links by either label.

None of the 20 view, theme and width combinations had horizontal page scroll.

### The prepared demo (100 rated reviews)

- **Sentiment relabels:** 4 reviews the model called Neutral were relabelled Negative because of a 2★ rating, and each one shows that reason. All demo reviews have ratings, so the problem-report check for unrated text did not run.
- **Rating conflicts:** 1 prediction is flagged because it disagrees with its star rating.
- **Issue titles:** the 12 groups include 4 demo issues with hand-written titles. Of the 8 titled automatically, 4 read as a short clause (for example "Search ignores my size filter"). The other 4 fall back to a cut-off review ending in "…".
- **Trends:** no issue is Rising or Falling. Every group shows "No clear change" or "Too few dated reviews". This is the expected honest result for 100 reviews spread over 8 weeks (about 12 a week). Rising and Falling are covered only by unit tests (PR 8).
- **Scores:** the four scored issues keep their earlier scores of 93.25, 79.50, 63.75 and 51.75 (PR 17).

### Getting feedback in

From a page on soochana.vercel.app, a link-shared Google Sheet's CSV export URL returned 200 `text/csv`, so loading a shared sheet works without a server (PR 9).

## Not verified

- **Header recognition:** the headers for each tool come from their documentation and commonly reported column lists, not from real customer exports. A "Publish to web" link was not tested against a live sheet.
- **Rising and Falling trends** have not been seen on real data.
- **Browsers and devices:** checks ran in Chromium only, not Safari or real phones.
- **Models:** the sandbox can't reach Hugging Face, so these checks used the prepared demo, not a live model download. Large files (1,000 to 10,000 rows) were not stress-tested in this round.
- **Colour contrast:** the contrast ratios in PRs 12 and 13 (text 4.26:1 to 15.7:1, charts at least 3:1) were computed from the design tokens. They were not re-measured here, beyond axe's own contrast rule, which passed.
