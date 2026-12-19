# Hobby Atlas — Development Guide

Local-first vanilla JS catalog (no build step, no bundler, no accounts). Runs over a static HTTP server or via the single-file bundle `hobby-atlas-standalone.html`.

## Quick Commands
```bash
make check     # Validate catalogs, rebuild standalone HTML, run tests
make validate  # python3 scripts/validate_catalog.py
make build     # python3 scripts/build_standalone.py
make test      # node --test tests/run_tests.mjs
make audit     # python3 scripts/audit_directory.py (--json, --limit N)
make serve     # python3 -m http.server 8000
```

## Key Files
- `data/hobbies.json` — Active, practical hobbies shown in Explore, Quiz, and My Bench. Adding new hobbies is paused (see `ROADMAP.md`).
- `data/directory.json` — Broad 866-hobby reference map (cost tiers, personas, `atlasId` links to Explore).
- `data/interests.json` — Passive topics/curiosity browser shown in the separate **Interests** tab.
- `js/state.js` — `localStorage` persistence (`hobby_atlas_state_v2`), sanitization, undo stack, URL sync.
- `js/engine.js` — Filtering, gear classification, quiz scoring, similarity/affinity maps.
- `js/location.js` — Find Nearby: venue search (OpenStreetMap Overpass + Nominatim) and map links, driven by the optional `location` field in `data/hobbies.json`.
- `js/views/` — One ES module per view (`catalog.js`, `quiz.js`, `bench.js`, `interests.js`).
- `styles/tokens.css` — Single source of truth for CSS custom properties (Terracotta light/dark themes).
- `sw.js` — Offline service worker asset list and cache version.
- `ROADMAP.md` — Project direction and phased plan for bringing Directory hobbies into Explore.

## Data Schemas & Rules
- **`data/hobbies.json`** entries must have unique `id`, valid `domain` (8 domains in `validate_catalog.py`), `setting`, `social`, `cost`, `commitment`, `energy`, `mentalLoad`, `skillCeiling`, at least 2 `firstTenMinutes` steps, valid `http(s)` resource URLs, and valid `related` hobby IDs.
- **`data/interests.json`** entries must have unique `id`, valid `theme` from `themes`, `cadence` (`timeless` or `news-driven`), valid `formats`, at least 2 `rabbitHoles`, valid `http(s)` `starterPicks` URLs, valid `relatedInterests`, and valid `relatedHobbies` IDs in `data/hobbies.json`.
- **No hardcoded counts**: Drive UI counts from loaded JSON (`#hero-eyebrow`, `#stat-total`, `#badge-*`) rather than baking totals into HTML or tests.

## Keeping Docs Current
After any change to the data, features or direction, and whenever a domain is finished, update `README.md` and `ROADMAP.md` in the same commit. Recount from `data/*.json` (hobbies, `location` entries, Reddit/Wikipedia-only hobbies, interests, starter picks); never copy old numbers.

## Conventions
- **CSS tokens**: Only use variables defined in `styles/tokens.css` (tests fail on undefined `var(--...)`).
- **XSS safety**: Escape user/data strings with `escapeHtml()` and validate external URLs with `safeUrl()`.
- **Standalone bundle**: Whenever HTML, CSS, JS, or `data/*.json` changes, run `make build` and commit `hobby-atlas-standalone.html`. If you add a new JS/CSS/data file, add it to `scripts/build_standalone.py`, `sw.js`, and bump `CACHE_NAME` in `sw.js`.
- **Local state**: Keep `sanitizeState()` in `js/state.js` backwards-compatible so older JSON backups import cleanly.
- **Run `make check`** before committing. CI runs the same checks plus verifies `hobby-atlas-standalone.html` is up to date.
- **Merge and push**: Always merge changes into `main` and push to `origin/main` (which deploys the GitHub Pages site) unless intentionally working on a separate workspace/branch.
