# Milestone 13: checking the defaults on unseen data

The Milestone 12 problem-phrase rule and the average-link 0.45 grouping cutoff were both chosen while looking at the synthetic marketplace demo. This report runs them, unchanged, on two public datasets that were never used to tune Soochana, to see whether they only work on the demo.

## Datasets

| Dataset | Use here | Size | Labels |
| --- | --- | --- | --- |
| [Women's E-Commerce Clothing Reviews](https://github.com/AFAgarap/ecommerce-reviews-analysis) (Kaggle, CC0) | Problem-phrase rule, end-to-end app run | 22,641 reviews with text | 1 to 5 star rating |
| [Banking77](https://github.com/PolyAI-LDN/task-specific-datasets) test split (PolyAI, CC BY 4.0) | Grouping | 300 queries: 30 intents × 10, fixed seed | 77 fine intents, mapped to 8 coarse product areas by intent name |

Neither dataset is committed. Embeddings use the pinned `Xenova/all-MiniLM-L6-v2` q8 file (SHA-256 `afdb6f1a…`), and grouping calls the app's own `similarityMatrix` and `cluster` functions.

## Grouping: average-link at 0.45

Pairwise precision and recall against the reference labels. "Grouped" counts reviews placed in a group of two or more.

| Data | Labels | Groups | Grouped | Precision | Recall | F1 | Largest group |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Demo, 100 reviews (seen while tuning) | 10 topics | 14 | 79 | 0.90 | 0.65 | 0.75 | 18 |
| Banking77, 300 queries (unseen) | 8 product areas | 24 | 293 | 0.73 | 0.32 | 0.45 | 64 |
| Banking77, 300 queries (unseen) | 30 fine intents | 24 | 293 | 0.26 | 0.71 | 0.38 | 64 |

Findings:

- **The cutoff is partly fitted to the demo.** Precision falls from 0.90 to 0.73 at the product-area level. The unseen F1 of 0.45 matches the frozen holdout's 0.446, so the holdout already gave an honest estimate.
- **Groups are themes, not single defects.** On Banking77, 0.45 merges neighbouring intents such as pending, failed and reverted top-ups into one "top-up problems" group. That is a usable theme for a PM, but it needs splitting before it becomes one ticket.
- **One group is too broad.** 64 of 300 queries (21%) landed in one group covering card linking, card activation, compromised cards and spare cards. Its average similarity (0.51) was the lowest of any group.
- At 0.50 the largest group drops to 35, product-area precision reaches 0.81 and recall drops to 0.22. That trade-off is already exposed by the stricter/broader control, so the default stays at 0.45. Retuning on Banking77 would just fit a second dataset.

## Problem-phrase rule

The rule only changes a review when the sentiment model says Neutral. The sentiment model could not be downloaded in this environment (see Not verified), so this measures how often the phrase list fires at all, by star rating. That is an upper bound on its effect.

| Version | Fires on 1–2★ | Fires on 4–5★ | Rate on 1–2★ | Rate on 4–5★ |
| --- | ---: | ---: | ---: | ---: |
| Milestone 12 | 115 | 154 | 4.9% | 0.9% |
| This change | 65 | 74 | 2.7% | 0.4% |

Most 4–5★ matches came from everyday clothing idioms, not product faults. This change skips five idioms:

- "never received **so many compliments**"
- "my **freezing** office"
- "didn't work **for me**" and "doesn't work **with** my jeans"
- jeans that need to be "**broken in**"

Real faults are still caught: "I never received my order", "the app freezes", "the code didn't work" and "the zipper was broken". On the demo, the rule matches the same 37 reviews before and after. Unit tests cover both the idioms and the real faults.

The remaining 4–5★ matches are mostly real complaints in otherwise positive reviews, such as "wrong size" or "a broken seam".

## End-to-end run on a new CSV

A 300-row sample of the clothing reviews (200 rated 1–2★ and 100 rated 4–5★), with ISO timestamps added as a `Created` column, went through the production build in Chromium:

- Column mapping picked Review Text, Rating, Department Name and Created automatically.
- ISO timestamps imported with their dates, so the 28-day trend appeared.
- Discovery produced 36 suggested groups. The largest (72 reviews) was about sizing and fit, labelled by its first review's text.
- One scored issue exported to a valid Jira import CSV with one row and repeated Labels columns, and to the tracker CSV and Markdown files.

## Not verified

- **Sentiment.** The RoBERTa model can't be downloaded in this sandbox, so the rule's real effect after the model runs on unseen data is unmeasured. Run `npm run evaluate:sentiment` with model access to close this gap.
- **The Jira import.** No Jira site was available, so the import into Jira itself is untested. The column layout follows Atlassian's CSV importer documentation: Summary is required, and multi-value fields repeat the column header.
