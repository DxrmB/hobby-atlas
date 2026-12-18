# Hobby Atlas

Local-first catalog of **200 hobbies** across 8 domains with faceted filtering, swipe triage, weighted matching, side-by-side comparison, 10-minute action steps, session timer, and activity logging. Zero accounts and offline-capable.

Photos come from Wikimedia Commons; see [credits.html](./credits.html) for authors and licences.

## Features
- **Explore**: Search, 13 filter facets (status, domain, cost, gear readiness, setting, setup time, session length, commitment, physical energy, mental load, social mode, skill ceiling, tags), quick presets, custom saved filter views, similarity search (`Find Similar`), and grid/compact/table layouts.
- **Compare**: Select up to 4 hobbies (`⇄`) for side-by-side comparison across cost, setup friction, session length, load, gear, and first steps.
- **Triage**: Keyboard (`←/↓/↑/→/Z`) and touch-swipe sorting deck synced with active Explore filters.
- **Match Quiz**: Client-side 7-factor weighted scorer with top-match preview and direct top-3 comparison.
- **My Bench**: Shortlisted and tried tracking, in-progress action steps, domain coverage bars, 12-week activity heatmap, streak metrics, and editable session logs.
- **Directory**: Broad reference map of **866 hobbies** across 11 categories with USD startup costs, an interactive cost-tier distribution chart, 8 Hobby Personas (with core drives, childhood signals, and daily-life counterweights), curated beginner budget tips, subreddit links (A–F), cross-links to existing Atlas entries, and one-click **+ Add to Atlas**.
- **Local Data & Backup**: Export/import JSON state, copy filtered Markdown, or export logged sessions to CSV.

## Run Locally
```bash
python3 -m http.server 8000
```
Open `http://localhost:8000` (or open `hobby-atlas-standalone.html` directly).

## Validate, Test & Bundle
```bash
python3 scripts/validate_catalog.py
node --test tests/run_tests.mjs
python3 scripts/build_standalone.py
```

## Deploy to GitHub Pages
1. Push this repo to GitHub (`main` branch).
2. Open **Settings → Pages → Build and deployment**.
3. Set Source to **Deploy from a branch** (`main`, `/ (root)`), then Save.
