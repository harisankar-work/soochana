# Soochana: case study

Soochana is a customer-feedback tool I built solo. It groups reviews and support tickets into ranked product issues, and the AI runs entirely in the user's browser. After an outside audit I fixed its three biggest trust problems. Then I re-tested each fix on data it was never tuned on, and reported where the gains did not hold up.

[Live app](https://soochana.vercel.app) · [Evaluation reports](../evaluation/reports) · Stack: Next.js, TypeScript, Transformers.js (open-source models, no paid APIs)

## Problem and target user

Reviews and support tickets arrive in separate tools and describe the same problem in different words. A product manager reading them by hand cannot easily tell which complaints are common, which are growing, or which one to fix first.

Soochana is built for product managers, product and business analysts, CX and operations teams, and founders at small companies. They have a CSV export of feedback, no data team, and no budget for an enterprise feedback platform. The job to be done: turn a pile of feedback into a short, ranked list of issues, each linked back to the original reviews as evidence.

## Key product decisions and trade-offs

| Decision | Why | What it costs |
| --- | --- | --- |
| Run both AI models in the browser, with no upload endpoint | Customer feedback often holds personal data. Keeping it on the user's machine removes a privacy review and makes the app free to host. | A first-run download of about 140 MiB of models, English-only models, and slower analysis on large files. |
| Use open-source models (RoBERTa for sentiment, MiniLM for grouping), pinned to exact versions | No paid API bills, and results are reproducible. | Lower accuracy than a large hosted model on unusual text, such as support tickets and non-English feedback. |
| Link every number back to the original CSV rows | A PM has to defend a priority to engineers. Evidence they can click beats a black-box score. | More UI to build, and denser screens. |
| Show a transparent priority formula and let the PM adjust it | Rankings should be explainable, not magic. | The audit found the score still leans heavily on manual inputs. |
| Offer a Broad / Balanced / Tight grouping control, rather than one hidden cutoff | Testing showed no single cutoff works for every kind of feedback. | One more choice for the user. The screen always shows how many reviews were left ungrouped, so the trade-off is visible. |

Analysis is processed in a background worker so the page stays responsive. Sentiment runs on up to 10,000 rows; grouping runs on up to 5,000, because comparing every pair of reviews grows with the square of the count. In testing, 5,000 rows grouped in about 8 seconds.

## What the audit found

I ran a structured, AI-assisted read-only audit of the app as it stood on 27 November 2026. Its verdict: useful for one-off triage of about 100 reviews, but not yet a tool someone would open weekly. It scored engineering 7/10 and AI/ML 4/10, and named three trust problems to fix first.

1. **Obvious complaints were labelled Neutral.** In the demo, 18 of 40 two-star reviews came out Neutral, including "charged my card twice". (The audit first said 22; a recount found 18.)
2. **The demo and real imports grouped differently.** The demo used a looser setting than real CSV imports. On a 46-review test set that was held back from tuning, the import setting found 0 groups.
3. **Only the first 100 rows were analysed.** A file sorted oldest-first would only ever show old feedback.

It also flagged fragmented themes, a priority score that depends on manual input, no saved work between sessions, and a README that read like a changelog.

## How the fixes were measured honestly

The first fixes looked great on the demo, so I checked whether they had simply been tuned to it. I built new test sets (253 texts for sentiment) that none of the rules had seen, plus fresh public samples drawn with a fixed seed. The check found two cases of overfitting: the complaint-phrase rule fired on only 4 of the 253 new texts, and 2 of those were wrong. The grouping cutoff worked well on bank queries but poorly on reviews and tickets.

I then replaced the demo-tuned parts, froze the new rules in a commit before scoring them, and re-measured. Accuracy below is the share of rows labelled correctly.

| What changed | Where it was measured | Before | After | Honest read |
| --- | --- | ---: | ---: | --- |
| Sentiment: phrase rule (first fix) | Demo, 100 reviews | 0.67 | 0.87 | In-sample; the phrases were written while reading the demo |
| Sentiment: phrase rule (first fix) | Separate 100-review benchmark | 0.62 | 0.63 | Barely moved out of sample |
| Sentiment: use 1–2★ ratings, plus a generic problem check for unrated text | Demo, 100 reviews | 0.87 | 0.89 | Ratings are the real gain, with no demo wording |
| Same | Support tickets, 45 | 0.53 | 0.60 | Better, but an earlier 0.84 result did not reproduce |
| Same | Two fresh public samples (airline tweets, clothing reviews), 240 rows | 0.86 / 0.81 | 0.85 / 0.81 | Flat on unseen data |
| Same | Six sets without ratings, 545 rows | 401 correct | 402 correct | A tie; kept because it shows its reason and does not depend on demo vocabulary |
| Grouping: one shared default | Held-back 46-review set, F1 | 0.00 | 0.45 | From finding nothing to usable themes |
| Grouping: Broad / Balanced / Tight control | Two unseen samples, mean F1 | — | 0.44 / 0.47 / 0.45 | No single cutoff wins, so the control matters more than the default |
| Coverage | Rows analysed per file | 100 | 10,000 sentiment; 5,000 grouping | 5,000 rows grouped in about 8 s without freezing the page |

Every result, including the ones that got worse, is published in the evaluation reports ([Milestone 12](../evaluation/reports/milestone-12-trust-fixes.md), [13](../evaluation/reports/milestone-13-unseen-data.md), [14](../evaluation/reports/milestone-14-generalisation.md)). Limits stated there: most test sets are small (40–120 rows) and assistant-labelled, none is a real company's data, and non-English feedback is still mostly wrong (0.38 accuracy on the mixed-language set).

## What's next, and what I learned

Next, from the audit backlog:

1. **Test on real customer data**, ideally a consenting small team's export, since every test set so far is synthetic or public.
2. **Save work between sessions** with opt-in local storage, so the tool becomes something a PM reopens weekly.
3. **Make the priority score less manual**: frequency as a share of the dataset, confidence as a multiplier, and severity pre-filled from the data.
4. **Flag rising issues** with a period-over-period change, so regressions show up early.
5. **Handle non-English feedback**, shipped only if a multilingual model holds up on a held-back test set.

What I learned:

- **A good demo number is not evidence.** The fix that took the demo from 0.67 to 0.87 barely moved unseen data. Measuring on data I had not looked at changed which fix I shipped.
- **Use the signal the user already gave you.** A customer's star rating beat clever text rules for spotting complaints.
- **When no default fits everyone, show the trade-off.** A visible "N reviews not in any group" count is more honest than a tuned cutoff.
