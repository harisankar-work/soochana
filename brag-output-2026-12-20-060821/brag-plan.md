# Brag Plan: Soochana

## What is this app?
A free, browser-only tool that takes customer feedback (a CSV or a public Google Sheets link), groups similar comments into recurring problems, ranks them with a score you can explain, and exports the top ones as Jira-ready tickets.

## The angle
Product teams do read feedback. The trouble is that one complaint shows up in a hundred wordings. Soochana gives that pile a shape: groups, evidence, a ranked list and tickets. The video is the product doing exactly that on its own demo data, in its own dark theme, with every claim kept to what the project actually says.

## Hook (first 2-3 seconds)
"5,000 reviews." → "Grouped into recurring problems." → "In ~8 seconds." The three lines arrive per word, and a one-line footnote follows: "Grouping step only, measured in testing. Excludes the first-run model download." Source: `docs/case-study.md:23`.

## Key moments (the middle)
- The real home screen in a window, with the input pill "CSV or public Google Sheets link · runs in your browser".
- Issue evidence: "21 supporting reviews". The real review rows behind a group light up one at a time.
- The ranked table: the Score column lights up first, then the top three rows in rank order.
- Export: a Jira import CSV, Linear/Asana/Notion/Trello and Slack/Teams/email chips, with the real Slack summary screen.

## Outro / punchline
The logo lands on a strong beat, then "Free. No sign-up." / "Nothing leaves your browser." / the soochana.vercel.app pill. A caveated accuracy line follows: "Sentiment accuracy 81% → 100% once star ratings are used*", with the footnote "*Small test set. Says so when the data is too thin to call a trend."

## User flow worth showing
Bring feedback (CSV or sheet link) → see recurring problems with the reviews behind them → ranked list → export tickets and a summary.

## Tone
- Preset: polished (with app-store clarity for the feature beats)
- Creative direction: quiet dark-mode product film; confident, honest, no hype
- Interpretation: fewer, longer holds. Every line gets its reading floor. Motion comes from UI reveals and camera moves on the screenshots, not from titles wobbling.

## Format: landscape — 1920x1080, 30 fps
## Duration: 23 seconds

## Visual identity (from the project, dark theme in `src/app/globals.css`)
- Background: #0f1417 (surface #182024, border #2a3439)
- Accent: #4fb3cc (accent-deep #7cc8db, tint #12323b)
- Text: #e8edf0 (muted #98a2a9)
- Display font: system-ui in the app → Inter (closest bundled face)
- Body font: Inter
- Strongest visual element: the app's own dark-mode screens (home, issue evidence, ranked table, Slack summary), captured live from soochana.vercel.app

## Share copy (draft)
Soochana groups customer feedback from a CSV or a public Google Sheets link into recurring problems, ranks them, and exports the top ones as Jira-ready tickets. In testing, grouping 5,000 reviews took about 8 seconds. Free, no sign-up, runs in your browser: soochana.vercel.app

## Audio direction
- Role: warm bed plus sparse professional accents
- Music: happy-beats-business-moves-vol-12 (steady, clean, about 110 BPM)
- Music treatment: starts at 0, volume about 0.32, fades out under the end card
- Music cue guidance: preset `cues/happy-beats-business-moves-vol-12-by-ende-dot-app.music-cues.json`. Strong cues 8.74s (evidence chip), 13.11s (top-ranked row), 18.56s (outro logo). The beat grid is every ~0.545s, so scene cuts go on beats: 3.82, 6.56, 10.93, 15.29, 18.56.
- Audio-reactive treatment: subtle. The music's RMS and bass drive the accent glow behind each product window. No waveform visuals.
- SFX posture: sparse, motion-matched, low HF risk.
- Audio-coupled moments: hook landing, logo reveal, window slides, chip drops, outro logo payoff.
- Restraint rule: no sound on every row highlight, nothing louder than the bed by more than ~6 dB, no chimes.

## Storyboard

### Scene 1 — Hook — 3.82s (0–3.82)
"5,000 reviews." / "Grouped into recurring problems." (accent) / "In ~8 seconds.", per-word blur-in, then the footnote.
Sequential/interaction: yes. Three lines on successive beats; held together from ~1.6s.
Audio intent: a confident start; a soft impact on the first line.
Transition mood: blur swap → Scene 2

### Scene 2 — Reveal — 2.74s (3.82–6.56)
The Soochana logo, then the real home screen rising into a window. Pill: "CSV or public Google Sheets link · runs in your browser".
Sequential/interaction: the logo, then the window, then the pill.
Audio intent: a soft reveal hit on the logo.
Transition mood: the window carries across → Scene 3

### Scene 3 — Evidence — 4.37s (6.56–10.93)
Caption: "Every issue links back to the real reviews." Sub: "Show engineers the evidence, not just “users are unhappy”." The evidence window shows a "21 supporting reviews" chip; three review rows highlight one by one. Footer: "Demo: 100 synthetic reviews".
Sequential/interaction: row highlights on every other beat (accents, not text).
Audio intent: a card slide as the window lands; a drop when the chip lands at 8.74.
Transition mood: whip → Scene 4

### Scene 4 — Ranking — 4.36s (10.93–15.29)
Caption: "Ranked by a score you can explain." Sub: "Review count, severity, business impact and evidence confidence, each weighted." The table window shows only real columns, with Type and Trend hidden. The Score column lights up, then rows 1–3. Footer: "Demo: 100 synthetic reviews · illustrative assessments".
Sequential/interaction: the column, then the rows, the first row beat-locked at 13.11.
Audio intent: let the bed carry it; one soft accent on the column.
Transition mood: dip cut → Scene 5

### Scene 5 — Export — 3.27s (15.29–18.56)
"Jira tickets. Slack summary. One click." Chips: "Jira import CSV", "Linear · Asana · Notion · Trello", "Slack · Teams · email". The real Slack-summary window.
Sequential/interaction: the three chips on successive beats, then held.
Audio intent: a soft drop on each chip.
Transition mood: colour flood → Scene 6

### Scene 6 — Outro — 4.44s (18.56–23.0)
Logo slam beat-locked at 18.56, then "Free. No sign-up." / "Nothing leaves your browser." / the soochana.vercel.app pill / the accuracy line with its footnote.
Audio intent: a bell payoff on the logo; the music fades under the last line.

**Music mood for this video:** upbeat but steady
**Audio summary:** a clean 110 BPM bed under the whole film. Soft impacts mark the hook and the reveal, and paper and drop sounds follow the UI moving. One bell lands the logo, and the bed fades under the end card.

## Privacy
All on-screen data is Soochana's bundled synthetic demo (100 made-up marketplace reviews). No real customer data appears.
