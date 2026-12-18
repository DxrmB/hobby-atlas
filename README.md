# Hobby Atlas

Local-first catalog of **951 active hobbies** across 8 domains and **64 passive interests** across 6 themes — with faceted filtering, swipe triage, weighted matching, side-by-side comparison, 10-minute action steps, session timer, reading/watch queue, and activity logging. Zero accounts and offline-capable.

## Features
- **Explore**: Search, 14 filter facets (status, domain, cost, gear readiness, setting, setup, session, learning curve, commitment, physical energy, mental load, social mode, skill ceiling, tags), quick presets, custom saved filter views, **Pick for Me** context picker, similarity search (`Find Similar`), incremental pagination, bidirectional interest links, and grid/list layouts.
- **Compare**: Select up to 4 hobbies (`⇄`) for side-by-side comparison across cost, setup friction, session length, load, gear, and first steps.
- **Triage**: Keyboard (`←/↓/↑/→/Z`) and touch-swipe sorting deck synced with active Explore filters.
- **Match Quiz**: Client-side 7-factor weighted scorer with rejection feedback, top-match preview, and direct top-3 comparison.
- **My Bench**: Active stack balance, shortlisted and tried tracking, in-progress action steps, projects & milestones, gear inventory & budget tracker, domain coverage bars, 12-week activity heatmap, 30-day mosaic (streak-free mode), editable session logs, and recommendations informed by both hobbies and followed interests.
- **Interests**: Passive curiosity browser with 64 topics across 6 themes, 296 multi-format starter picks, follow/curious/dismiss tracking, 1–5 star ratings, custom interest creation, notes, a bookmarkable **Queue** tab with bulk actions & Markdown export, and cross-links to active hobbies.
- **Local Data & Backup**: Backup summary strip, download or file-import JSON backups, copy filtered hobbies or interests as Markdown, or export logged sessions to CSV.
- **Reference Dataset**: `data/directory.json` (866 entries across 11 categories) is kept in the repository with **100% `atlasId` coverage** linking into Explore (UI tab hidden to keep navigation focused).

## Run Locally
```bash
make serve   # python3 -m http.server 8000
```
Open `http://localhost:8000` (or open `hobby-atlas-standalone.html` directly).

## Validate, Test & Bundle
```bash
make check   # Validate catalogs, rebuild standalone HTML, run tests
make audit   # Check Directory → Explore coverage
```

## Deploy to GitHub Pages
1. Push this repo to GitHub (`main` branch).
2. Open **Settings → Pages → Build and deployment**.
3. Set Source to **Deploy from a branch** (`main`, `/ (root)`), then Save.
