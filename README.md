# Hobby Atlas

Local-first catalog of **951 active hobbies** across 8 domains and **64 passive interests** across 6 themes — focused on helping you discover hobbies, jump to curated **off-app guides**, jot down **quick personal notes**, and **find nearby venues** for location-based activities. Zero accounts and offline-capable.

> **Current focus**: Adding new hobbies is **paused** while we deepen external documentation links and add local venue metadata for the existing 951 hobbies.

## Features
- **Explore**: Search, focused filter drawer (status, domain, budget, **venue / location**, setting, setup, session, learning curve, commitment, energy, mental load, social mode, skill ceiling), quick toggles (`Free`, `Flexible`, `Do anywhere`), quick presets, **Pick for Me**, similarity search (`Find Similar`), pagination, bidirectional interest links, and grid/list layouts.
- **Find Nearby (Location-Based)**: **140 real-world venue hobbies** (climbing walls, bouldering gyms, archery ranges, pottery studios, courts, dojos, etc.) include structured `location` metadata. Set a city or use browser geolocation (saved in your browser; searches send it to OpenStreetMap) to search nearby OpenStreetMap venues sorted by distance, with instant Google Maps and OpenStreetMap links.
- **Off-App Documentation & Light Notes**: Hobby drawers prioritize external **Guides & Links** over long in-app walkthroughs, keeping a compact **Rating & Notes** box, typical gear chips, and a collapsible quick-start peek.
- **Compare**: Select up to 4 hobbies (`⇄`) for side-by-side comparison across cost, venue needs, setup, session length, load, and gear.
- **Triage**: Keyboard (`←/↓/↑/→/Z`) and touch-swipe sorting deck synced with active Explore filters.
- **Match Quiz**: Client-side 7-factor weighted scorer with rejection feedback and direct top-3 comparison.
- **My Bench**: Calm overview of your active rotation, shortlisted and tried hobbies, related suggestions, recent sessions, and a gentle 12-week activity strip.
- **Interests**: Passive curiosity browser with 64 topics across 6 themes, 296 multi-format starter picks, follow/curious/dismiss tracking, 1–5 star ratings, custom topics, notes, bookmarkable **Queue**, and cross-links to active hobbies.
- **Local Data & Backup**: Download or file-import JSON backups, copy filtered hobbies or interests as Markdown, or export logged sessions to CSV.
- **Reference Dataset**: `data/directory.json` (866 entries across 11 categories) remains in the repo for `make audit` (**100% `atlasId` coverage**), without adding UI or bundle bloat.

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
