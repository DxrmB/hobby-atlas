# Otium — Development Guide

The app was called Hobby Atlas until 23 Dec 2026. The repository, `hobby-atlas-standalone.html`, the cache name and the storage key keep the old name.

Local-first vanilla JS catalog (no build step, no bundler, no accounts). Runs over a static HTTP server; `make build` also makes a single-file copy, `hobby-atlas-standalone.html` (not committed).

## Quick Commands
```bash
make check     # Validate catalogs, build standalone HTML, run tests
make validate  # python3 scripts/validate_catalog.py
make build     # python3 scripts/build_standalone.py
make test      # node --test tests/*.mjs
make serve     # python3 -m http.server 8000
```

## Key Files
- `data/hobbies.json` — Active, practical hobbies shown in Explore, Quiz, and My Bench. Add new hobbies only when Charlie specifically approves them (see `ROADMAP.md`).
- `data/interests.json` — Passive topics/curiosity browser shown in the separate **Interests** tab.
- `data/useful.json` — Useful section: `only` (hobby IDs hidden from For fun), `checklists` for every `dailyLife` hobby, `areas` (each Useful item in exactly one, for its quiz), and `entries` (Useful-only skills; add only with Charlie's approval).
- `data/shopping.json` — Starter shopping list in My Bench. `items` maps id to label; `hobbies` lists `{item, eur}` for every hobby, empty when `startupEurMin` is 0, adding up to about that figure. Reuse an item id only for genuinely the same purchase.
- `data/pairs.json` — "Pairs well with" on hobby pages: one or two `{id, idea}` per hobby ID; skip a hobby rather than force a weak pair.
- `js/state.js` — `localStorage` persistence (`hobby_atlas_state_v2`), sanitization, undo stack, URL sync.
- `js/engine.js` — Filtering, gear classification, quiz scoring, similarity/affinity maps.
- `js/search.js` — Search: typos, everyday words, whole sentences, help lines. `js/common-words.js` lists real words the typo fixer leaves alone.
- `js/quiz-rank.js` — Orders quiz results: ties, variety, near-misses and the wildcard.
- `js/location.js` — Find Nearby: venue search (OpenStreetMap Overpass + Nominatim) and map links, driven by the optional `location` field in `data/hobbies.json`.
- `js/main.js` — Start-up and page-wide wiring (menus, keys, pop-ups).
- `js/app/` — The rest of the app: drawing the views, the side panel and history, pop-ups and each area’s event wiring. Values the modules share and change live on `app` in `js/app/context.js`.
- `js/views/` — One ES module per view (`home.js`, `catalog.js`, `quiz.js`, `bench.js`, `interests.js`, `useful.js`). A bare URL opens `DEFAULT_VIEW` (in `js/state.js`).
- `styles/tokens.css` — Single source of truth for CSS custom properties (Terracotta light/dark themes).
- `sw.js` — Offline service worker asset list and cache version.
- `ROADMAP.md` — Project direction and phased plan for bringing Directory hobbies into Explore.

## Data Schemas & Rules
- **`data/hobbies.json`** entries must have unique `id`, valid `domain` (13 domains in `validate_catalog.py`), a `subdomain` from `SUBDOMAINS` there (all domains except Logic; same list in `js/utils.js`), `setting`, `social`, `cost`, `commitment`, `energy`, `mentalLoad`, `noise`, `mess`, `space` (what it is like at home; the quiz asks), `skillCeiling`, at least 2 `firstTenMinutes` steps, valid `http(s)` resource URLs, and valid `related` hobby IDs. A resource may set `level` (`start`, `further`, `advanced`; never on Reddit/Wikipedia); domains in `THREE_LEVEL_DOMAINS` in `validate_catalog.py` need all three.
- **`data/interests.json`** entries must have unique `id`, valid `theme` from `themes`, `cadence` (`timeless` or `news-driven`), valid `formats`, at least 2 `rabbitHoles`, valid `http(s)` `starterPicks` URLs, at least 8 picks outside Wikipedia/Reddit (12 for deeper topics) including one `"hub": true` (leads to more sources), valid `relatedInterests`, and valid `relatedHobbies` IDs in `data/hobbies.json`.
- **No hardcoded counts**: Drive UI counts from loaded JSON (`#hero-eyebrow`, `#stat-total`, `#badge-*`) rather than baking totals into HTML or tests.

## Keeping Docs Current
After any change to the data, features or direction, and whenever a domain is finished, update `README.md` and `ROADMAP.md` in the same commit. Recount from `data/*.json` (hobbies, `location` entries, Reddit/Wikipedia-only hobbies, interests, starter picks); never copy old numbers.

## Conventions
- **CSS tokens**: Only use variables defined in `styles/tokens.css` (tests fail on undefined `var(--...)`).
- **XSS safety**: Escape user/data strings with `escapeHtml()` and validate external URLs with `safeUrl()`.
- **New files**: if you add a JS/CSS/data file, add it to `scripts/build_standalone.py` and `sw.js`, and bump `CACHE_NAME` in `sw.js`. A new JS module also needs a `modulepreload` line in `index.html`. Do not commit `hobby-atlas-standalone.html`.
- **Local state**: Keep `sanitizeState()` in `js/state.js` backwards-compatible so older JSON backups import cleanly.
- **Run `make check`** before committing. CI runs the same checks.
- **Merge and push**: Always merge changes into `main` and push to `origin/main` (which deploys the GitHub Pages site) unless intentionally working on a separate workspace/branch.
