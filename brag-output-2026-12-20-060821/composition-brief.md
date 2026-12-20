# Hyperframes Composition Brief: Soochana

## Objective
Create a short launch-style brag video for Soochana.

## Output
- Composition directory: `composition/`
- Rendered video: `brag.mp4`
- Format: landscape — 1920x1080, 30 fps
- Duration: 23 seconds

## Source Material
- Project root: the soochana repo (`src/app/globals.css`, `README.md`, `docs/case-study.md`, `src/lib/csv.ts`)
- Product screens: dark-mode captures of https://soochana.vercel.app on the synthetic demo (A-home, B-evidence, C3-ranked, D-slack). The ranked table is captured with Type and Trend hidden; data and styling are unchanged.
- Product name: Soochana
- Strongest claim: "In testing, 5,000 rows grouped in about 8 seconds." (grouping step only)
- Copy that must appear verbatim:
  - "Grouping step only, measured in testing. Excludes the first-run model download."
  - "CSV or public Google Sheets link · runs in your browser"
  - "Demo: 100 synthetic reviews"
  - "*Small test set. Says so when the data is too thin to call a trend."

## Creative Direction
- Tone preset: polished
- Creative direction: quiet dark-mode product film
- Angle: one complaint in a hundred wordings → groups, evidence, ranking, tickets
- Hook: 5,000 reviews / grouped into recurring problems / in ~8 seconds
- Outro: logo → Free. No sign-up. → Nothing leaves your browser. → soochana.vercel.app
- Avoid: generic SaaS language, abstract filler, claims not in the project (no App Store or Zendesk integrations, no Excel upload)

## Visual Identity
- Background #0f1417, surface #182024, border #2a3439
- Text #e8edf0, muted #98a2a9
- Accent #4fb3cc, accent-deep #7cc8db, tint #12323b
- Font: Inter (bundled; the app uses system-ui)

## Storyboard
See `brag-plan.md`. Scenes: Hook 3.82 · Reveal 2.74 · Evidence 4.37 · Ranking 4.36 · Export 3.27 · Outro 4.44.

## Audio
- Music: `assets/music/happy-beats-business-moves-vol-12-by-ende-dot-app.mp3`, volume 0.32, fade-out at the end
- Cue source: bundled preset (vol-12). Beat-locked: 8.74 (chip), 13.11 (row 1), 18.56 (outro logo).
- Audio-reactive: a 10 Hz RMS+bass envelope extracted with media-use `extract-audio-data.py` → `assets/audio-env.js`. It drives the accent glow opacity behind the product windows at build time.
- SFX (Kenney CC0): impactSoft_medium_001/004, card-slide-1, drop_001/002, impactBell_heavy_000
- Credit: "Music: Sascha Ende, ende.app (CC BY 4.0)"
