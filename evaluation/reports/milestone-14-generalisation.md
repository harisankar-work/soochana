# Milestone 14: grouping control, sentiment evidence and a generalisation check

This milestone follows the [overfitting check](https://claude.ai/artifact/8snN8jXT7E866GEMrrhs2u) of 4 December 2026, which found that the Milestone 12 problem-phrase rule and the 0.45 grouping cutoff were both fitted to the data they were chosen on. Three changes were made, and each is measured on data that was not used to choose it.

1. **Grouping control.** Issue Explorer offers Broad (0.30), Balanced (0.35, the new default for the demo and imports) and Tight (0.45) average-link grouping, and always says how many analysed reviews are not in any group. The exact cutoff and complete-link stay under Advanced grouping settings.
2. **Sentiment evidence.** When the sentiment model says Neutral, a 1–2★ rating turns the review Negative, and a 3–5★ rating keeps the model's label. Feedback with no rating goes through a problem-report check: the review's MiniLM vector is compared with five general "something is wrong" sentences and five general "question, request, thanks, fixed, okay" sentences, and it becomes Negative if the closest problem sentence is at least 0.05 closer than the closest other sentence. The demo-tuned phrase list is removed. Every changed label shows its reason and the model's own label.
3. **This report and the README evaluation section.**

## How overfitting was guarded against

- **The check sentences and the 0.05 margin were committed before any scoring** (commit "Freeze problem-report sentences before evaluation") and were not changed afterwards. The sentences are generic and contain no wording from any test set. The 0.05 margin comes from the overfitting check.
- **One rule was changed after seeing results**, and it is disclosed here. The first version also ran the problem-report check on 3★ reviews. On the demo it flagged eight mild 3★ comments as Negative ("the checkout works, but switching tabs feels sluggish"), so the final rule treats any rating as the customer's verdict and runs the check only on unrated feedback. That decision used the demo and the app-review set, so their "after" numbers are in-sample for this one rule. It cannot affect the unrated sets.
- **Two fresh public samples nobody had tuned on** were drawn with a fixed seed for sentiment, and two more for grouping. Their ids are in [public-sample-ids.json](../generalisation/public-sample-ids.json) (the source texts are not committed).
- The three Broad, Balanced and Tight values were picked in the overfitting check after looking at the app-review, ticket, airline and mixed-language sets, so those sets are not unseen for the presets. The two fresh grouping samples are.

## Sentiment

Accuracy is the share of rows whose label matches the reference. "Before" is the shipped app on main (model plus the phrase rule). "After" is this change. Clothing reviews have only Negative (1–2★) and Positive (4–5★) labels, taken from the reviewer's own stars; the rating was hidden from the app, so this set tests the text-only path, and any Neutral prediction counts as wrong.

| Set | Rows | Role | Model only | Before | After | Negatives caught (before → after) | Non-negative rows newly flagged Negative |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| Marketplace demo | 100 | Phrase rule tuned on it; rating rule chosen on it | 0.67 | 0.87 | **0.89** | 67 → 69 of 69 | 0 |
| Benchmark-100 (authored) | 100 | Seen by the phrase rule | 0.62 | 0.63 | **0.57** | 26 → 28 of 44 | 9 |
| Meditation app reviews | 48 | Overfitting check; rating rule chosen on it | 0.83 | 0.81 | **1.00** | 21 → 29 of 29 | 0 |
| SaaS support tickets | 45 | Overfitting check | 0.51 | 0.53 | **0.60** | 11 → 15 of 30 | 1 |
| Mixed-language reviews | 40 | Overfitting check | 0.20 | 0.23 | **0.38** | 4 → 10 of 28 | 2 |
| Airline tweets | 120 | Overfitting check | 0.88 | 0.88 | **0.87** | 33 → 35 of 40 | 3 |
| Airline tweets, fresh sample | 120 | **Unseen** | 0.85 | 0.86 | **0.85** | 32 → 34 of 40 | 3 |
| Clothing reviews, fresh sample | 120 | **Unseen** | 0.81 | 0.81 | **0.81** | 40 → 40 of 60 | 0 |

What this shows:

- **Star ratings are the big, reliable gain** where a rating exists: the demo goes from 0.87 to 0.89 without any demo-specific wording, and the app reviews from 0.81 to 1.00. The app-review ratings were written together with the labels, so treat 1.00 as a direction, not a measured accuracy.
- **The problem-report check is a small, mixed gain on unrated text.** It helps support tickets (0.53 → 0.60) and mixed-language reviews (0.23 → 0.38), is flat on tweets and clothing reviews, and hurts the authored benchmark (0.63 → 0.57) because it flags short factual statements such as "I'm using version 4.2.1 on Android 15" and "I have attached the requested invoice to my support case". Summed over the six unrated sets, it gets 402 of 545 rows right against 401 for the phrase rule: a tie within noise. It is kept because it does not depend on demo vocabulary and it shows its reason, not because it is clearly better.
- **The overfitting check's ticket result (0.51 → 0.84) did not reproduce.** That candidate's sentences were written while looking at the ticket set. With generic sentences frozen in advance, tickets reach 0.60. The difference is the size of the overfitting risk.
- On long reviews (clothing, about 310 characters on average) the check never fired: every margin was below 0.05.
- Non-English text is still mostly wrong. The model is English-only, and two of the check's wrong flags were positive Tamil-English and French reviews.

## Grouping

Pairwise precision, recall and F1 against the reference topics, and the share of rows left ungrouped. The demo uses its prepared browser vectors. The other sets use the same pinned MiniLM file in Node's ONNX runtime, which matched the browser numbers in the overfitting check to within 0.015 F1.

| Set | Rows | Role | Broad 0.30 F1 · ungrouped | Balanced 0.35 F1 · ungrouped | Tight 0.45 F1 · ungrouped |
| --- | ---: | --- | ---: | ---: | ---: |
| Marketplace demo | 100 | Seen (0.45 tuned with it) | 0.60 · 5% | 0.78 · 9% | 0.79 · 21% |
| Frozen holdout | 46 | Seen (0.45 tuned on it) | 0.37 · 4% | 0.34 · 4% | 0.44 · 22% |
| BANKING77 sample | 80 | Overfitting check | 0.53 · 0% | 0.53 · 0% | 0.70 · 4% |
| Meditation app reviews | 48 | Overfitting check (presets chosen on it) | 0.49 · 19% | 0.48 · 23% | 0.23 · 60% |
| SaaS support tickets | 45 | Overfitting check (presets chosen on it) | 0.37 · 22% | 0.34 · 31% | 0.11 · 71% |
| Airline complaint tweets | 80 | Overfitting check (presets chosen on it) | 0.31 · 10% | 0.31 · 15% | 0.23 · 41% |
| Mixed-language reviews | 40 | Overfitting check | 0.17 · 5% | 0.12 · 10% | 0.08 · 18% |
| BANKING77, 10 fresh intents | 80 | **Unseen** | 0.58 · 0% | 0.71 · 0% | 0.77 · 1% |
| Airline complaints, fresh sample | 90 | **Unseen** | 0.29 · 12% | 0.23 · 21% | 0.12 · 50% |

What this shows:

- **No single cutoff is right.** On the two unseen sets, short templated bank queries do best at Tight and real complaint tweets do best at Broad. Their mean F1 is 0.44 at Broad, 0.47 at Balanced and 0.45 at Tight, so Balanced is a reasonable default and the control matters more than the default.
- **Tight leaves a lot out.** On reviews, tickets and complaint tweets it leaves 41 to 71% of rows ungrouped, which the old screen did not make obvious. The new "N of M analysed reviews are not in any group" line, and the hint to try Broad when more than 40% are left out, address that.
- **Lower cutoffs merge more.** Broad and Balanced raise recall but lower precision (on the holdout, precision is 0.22 at Balanced against 0.42 at Tight), and the largest group grows. Read the evidence before turning a broad group into a ticket.
- The overfitting check called 0.40 "a dip on most sets". On the fresh bank sample it is not (F1 0.73), so that claim was itself partly a property of the sets it was measured on. 0.40 stays available under Advanced settings.
- Mixed-language feedback still groups by language rather than by problem.

## How it was run

- Sentiment: the pinned `Xenova/twitter-roberta-base-sentiment-latest` (f3ec4d09) and `Xenova/all-MiniLM-L6-v2` (751bff37), q8, through Transformers.js 4.3.2 in single-threaded WASM, in a desktop browser on 4 December 2026. The cloud sandbox cannot reach Hugging Face. Per-row model labels and margins are in [milestone-14-browser-predictions.json](milestone-14-browser-predictions.json). The demo numbers use the prepared scores in `public/demo/marketplace-analysis.json`, via `npm run evaluate:marketplace`.
- The stored check vectors in `src/features/sentiment/problem-prototypes.json` were made in Node with the checksum-verified MiniLM file (`scripts/embed-problem-prototypes.mjs`). On 133 texts, browser and Node margins differed by 0.0014 on average (at most 0.015), and no Negative decision changed.
- Grouping calls the app's own `similarityMatrix` and `cluster` functions.

## Not verified

- **The full live flow in a browser.** The new worker path (RoBERTa, then MiniLM for unrated Neutral rows) passed unit tests and a production build, but was not run end to end through the UI with live model downloads, so the extra 22 MiB download and its timing on large files are unmeasured.
- **Label quality.** The app, ticket, mixed-language and benchmark sets were written and labelled by an assistant. Airline crowd labels are noisy, and the Kaggle copy replaces "late" and "cancel" with "Late Flight" and "Cancelled Flight", which flatters grouping. Clothing labels come from stars, which is a different question from tone.
- **Scale.** Sets have 40 to 120 rows, so one row moves accuracy by 1 to 2.5 points. Treat differences under about 0.05 as noise.
- **Real customer data.** None of these sets is a real company's feedback export.
