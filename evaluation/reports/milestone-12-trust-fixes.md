# Milestone 12 trust fixes

Three fixes from the December 2026 audit: a problem-phrase rule for sentiment, one grouping default for the demo and CSV imports, and analysis beyond the first 100 rows. Labels remain author-assigned synthetic references with no independent human adjudication.

## 1. Problem-phrase rule for sentiment

When the model predicts Neutral and the review contains a problem phrase (for example "charged my card twice", "hasn't arrived", "payment error", "takes nearly a minute"), the app labels the review Negative and shows the matched phrase and the model's own label. Positive predictions are never changed. Reviews that say the problem was fixed, resolved or reversed are left alone. The rule is in `src/features/sentiment/protocol.ts`.

Measured on stored model outputs, so no new inference was needed. The demo phrases were written while reading the demo reviews, so the demo result is in-sample. Benchmark-100 is the out-of-sample check. The resolution guard was added after seeing three resolved-problem reviews flipped on benchmark-100.

| Set | Measure | Before | After |
| --- | --- | ---: | ---: |
| Demo, 40 two-star reviews | Labelled Neutral | 18 | 2 |
| Demo, 29 one-star reviews | Labelled Neutral | 4 | 0 |
| Demo, 3–5 star reviews | Labels changed | — | 0 |
| Demo, 100 reviews vs reference labels | Accuracy | 0.67 | 0.87 |
| Demo, 69 reference-Negative reviews | Labelled Negative | 47 | 67 |
| Demo, 20 reference-Neutral reviews | Wrongly labelled Negative | 4 | 4 |
| Benchmark-100 | Accuracy | 0.62 | 0.63 |
| Benchmark-100, 44 reference-Negative | Labelled Negative | 25 | 26 |
| Benchmark-100, 27 reference-Neutral | Wrongly labelled Negative | 0 | 0 |

The two two-star demo reviews still Neutral are search-ranking complaints with no problem phrase. On benchmark-100 the rule fixes one review and 16 negative reviews stay Neutral, so the rule is a narrow patch for factual complaints rather than a general accuracy gain. The demo's potential issues at average-link 0.45 rise from 7 to 10.

## 2. One grouping default

The demo used average-link at 0.45 and CSV imports used complete-link at 0.75, with a fallback to average-link only when strict grouping found nothing. Both now use average-link at 0.45. Complete-link at 0.75 stays available under Advanced grouping settings as the stricter option. The fallback switch is removed.

The frozen 46-review holdout was re-run in Chromium through the production build with the pinned MiniLM q8 model (SHA-256 `afdb6f1a…bdb1` checked before use). The ONNX file and tokenizer were staged from a local copy because the test sandbox could not reach huggingface.co.

| Holdout setting | Precision | Recall | F1 | False merges | False splits | Groups / unassigned |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Old import default, complete-link 0.75 | 0.000 | 0.000 | 0.000 | 0 | 54 | 0 / 46 |
| New default, average-link 0.45 | 0.431 | 0.463 | 0.446 | 33 | 29 | 10 / 11 |

The numbers match the Milestone 11 run, and the holdout imported through the UI with automatic discovery showed "Average-link · Cutoff 0.45", 10 suggested issues and 11 unassigned. Average-link still misses the 0.80 precision floor, so the explorer keeps its caution that groups can merge different topics.

## 3. Analysing more than 100 rows

Sentiment now covers every accepted row (the importer stops at 10,000). Issue discovery covers up to 2,000 rows per run. Grouping compares every pair of reviews in the tab, so time and memory grow with the square of the count. To make 2,000 practical, the similarity matrix and the greedy merge loop were rewritten. Results were identical to the previous code in 120 configurations (all four methods, six cutoffs, synthetic sets of 60–500 reviews and the demo embeddings).

| Grouping, Node 22 | Matrix | Average-link 0.45 | Complete-link 0.75 |
| --- | ---: | ---: | ---: |
| 2,000 reviews, previous code | 1,859 ms | 1,964 ms | — |
| 2,000 reviews, new code | 982 ms | 409 ms | 17 ms |

In Chromium, a 2,100-row CSV ran discovery on 2,000 rows in 31 seconds with live progress ("N of 2000 attempted"). The longest frame stall was 1.0 seconds, while grouping ran. A 400-row CSV embedded and grouped all 400 rows in 7.6 seconds.

## Not verified

- Sentiment inference beyond 100 rows in a browser. The sentiment model could not be downloaded in the test sandbox. The row cap, progress text and scope text were checked in the UI; the per-row path is unchanged.
- Firefox and Safari.
- Real customer data.
