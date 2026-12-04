# Soochana

**Turn customer feedback into clear product decisions.**

Soochana finds the recurring problems in your reviews and support tickets, ranks them, and turns them into tickets your team can act on. Everything runs in your browser: no account, no upload, no paid AI API.

**[Open the live app](https://soochana.vercel.app)** · [Case study](docs/case-study.md) · [Evaluation reports](evaluation/reports)

Soochana means a clue, indication or signal.

![Soochana home page in light mode](docs/screenshots/home-light.png)

## Try it in a minute

1. Open [soochana.vercel.app](https://soochana.vercel.app) and select **See a finished example**. It loads 100 synthetic marketplace reviews with results already computed, so nothing needs to download.
2. Look through **Dashboard**, **Feedback Analysis**, **Issue Explorer** and **Prioritization**.
3. Select **Run live analysis** to rerun both AI models in your browser, or bring your own feedback with **Upload Feedback**.

## Screenshots

| Dashboard (light) | Issue Explorer (dark) |
| --- | --- |
| ![Dashboard with feedback volume, sentiment and source charts](docs/screenshots/dashboard-light.png) | ![Issue Explorer listing discovered issues in dark mode](docs/screenshots/issues-dark.png) |
| **Prioritization (light)** | **Sentiment review (dark)** |
| ![Ranked issues with scores and trends](docs/screenshots/prioritization-light.png) | ![Sentiment results with review flags in dark mode](docs/screenshots/sentiment-dark.png) |

<p>
  <img src="docs/screenshots/phone-home-light.png" alt="Home page on a phone in light mode" width="260">
  &nbsp;
  <img src="docs/screenshots/phone-issues-dark.png" alt="Issue list on a phone in dark mode" width="260">
</p>

## What it does

- **Bring feedback in your way.** Upload a CSV, paste rows from Google Sheets, Excel, Airtable or Notion, or load a shared Google Sheets link. Exports from Google Play, Zendesk, Freshdesk, Intercom, Typeform, Trustpilot, Canny and Google Forms are recognised and their columns filled in for you.
- **Sentiment that reads the stars.** Each review is marked negative, neutral or positive. When the model says Neutral but the customer gave 1 or 2 stars, the review becomes Negative and shows why. Low-confidence predictions and ones that disagree with the rating are flagged for review.
- **Recurring issues, grouped for you.** Similar reviews are grouped into issues with short readable titles. Choose **Broad**, **Balanced** or **Tight** grouping, and the page always says how many reviews were left ungrouped. Merge, split, move or exclude feedback, and every issue links back to the original rows.
- **Priorities you can explain.** Each issue gets a score from review count, severity, business impact and evidence confidence. The formula and weights are on the page, each score is explained in plain words, and trends show whether an issue is growing.
- **Hand off to the tools you already use.** Export a Jira import CSV, a CSV for Linear, Asana, Notion or Trello, or one Markdown file. Or write a short summary of the top issues to paste into Slack, Teams or email.
- **Comfortable to use.** A calm minimal design with a teal accent, light and dark themes with a one-tap switch, glass navigation, and a layout that works on a phone.

## How it works and privacy

| Step | What runs |
| --- | --- |
| Import | Parsing and checks run in the browser, up to 10,000 rows and 5 MiB. |
| Sentiment | [Twitter RoBERTa sentiment](https://huggingface.co/cardiffnlp/twitter-roberta-base-sentiment-latest), pinned and quantised, via Transformers.js in a Web Worker. |
| Grouping | [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) embeddings and average-link clustering, up to 5,000 rows, in a background worker. |
| Prioritization | A transparent weighted formula, computed locally. |

**Your feedback never leaves your browser.** The only downloads are the open-source model files (about 140 MiB on first run, then cached). There is no server, database or analytics. Work lives in the tab and clears on refresh, so export anything you want to keep.

Built with Next.js, React, TypeScript, Tailwind CSS and Transformers.js.

## How well it works

The models are open-source and small, so the results are measured and reported honestly, including where they fall short. The [case study](docs/case-study.md) tells the full story.

- **Ratings are the reliable win.** On app reviews with stars, sentiment accuracy rose from 0.81 to 1.00 once 1–2★ ratings were used. On unseen public samples it held steady (airline tweets 0.85, clothing reviews 0.81).
- **Unrated support tickets and non-English text are weak spots** (0.60 and 0.38). Both models are English-only.
- **No single grouping setting fits every dataset.** Balanced scores F1 0.71 on unseen bank queries but 0.23 on unseen airline complaints, which is why the Broad / Balanced / Tight control and the ungrouped count are always visible.
- Most test sets are small (40 to 120 rows) and none is a real company's export, so differences under about 5 points are noise.
- **Product and QA checks** (latest round): 147 of 147 tests pass, and axe finds no WCAG A/AA violations on desktop in light or dark mode. On phones, one rule fails: the short tab labels don't match the links' accessible names. On the demo, 1 review is flagged because its label disagrees with its star rating, and 4 of 8 automatic issue titles still fall back to a cut-off review.

Read more: [Milestone 16 product and QA report](evaluation/reports/milestone-16-product-and-qa.md) · [Milestone 14 before-and-after report](evaluation/reports/milestone-14-generalisation.md) · [Unseen-data check](evaluation/reports/milestone-13-unseen-data.md) · [Technical notes and full evaluation history](docs/technical-notes.md) · [Demo walkthrough](docs/demo/walkthrough.md)

## Run it locally

Use Node.js 22.13+ or 24+.

```sh
git clone --recurse-submodules https://github.com/harisankar-work/soochana.git
cd soochana
npm ci          # if the optional ONNX GPU download is blocked: ONNXRUNTIME_NODE_INSTALL=skip npm ci
npm run dev     # http://localhost:3000
```

Checks: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`. Browser evaluation and QA scripts are described in the [technical notes](docs/technical-notes.md).

## License

Soochana is available under the [MIT License](LICENSE). The pinned models keep their own licences (RoBERTa sentiment: CC BY 4.0, MiniLM: Apache-2.0).
