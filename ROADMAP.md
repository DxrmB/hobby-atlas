# Hobby Atlas Roadmap

Living plan for evolving **Hobby Atlas** from a 200-hobby curated catalog into a complete, well-connected atlas of active hobbies and passive interests.

## Current Snapshot
- **Explore catalog** (`data/hobbies.json`): **200** rich, actionable hobbies across 8 domains.
- **Directory reference map** (`data/directory.json`): **866** hobbies across 11 categories (only **4** linked via `atlasId` today; **~68** likely partial-name overlaps such as *Archery* ↔ *Target Archery*).
- **Interests** (`data/interests.json`): **32** curated passive topics across 6 themes (light tracking: following, curious, dismissed, notes).
- **App & build**: Local-first vanilla JS, offline service worker (`sw.js`), validator (`scripts/validate_catalog.py`), test suite (`tests/run_tests.mjs`), and single-file bundle (`hobby-atlas-standalone.html`).

---

## Phase 1 — Deduplicate & Audit Directory vs. Explore
Goal: Know the exact gap before adding hundreds of entries.
- Map existing **4** `atlasId` links and review the **~68** partial-name overlaps (link matching entries instead of creating duplicates).
- Decide domain mapping from the 11 Directory categories to Explore's 8 domains (or decide whether any new domain is warranted, e.g., *Performance* or *Wellness*).
- Check for passive topics inside Directory (especially *Collecting & Appreciation* and *Science & Curiosity*) that belong in **Interests**, cross-linked to Explore, or both.
- Update `data/directory.json` so every already-covered hobby has an accurate `atlasId`.

## Phase 2 — Bring All 866 Directory Hobbies Into Explore
Goal: Every Directory entry is browsable, filterable, and comparable in Explore—without dropping data quality.
- **Define the enrichment bar** for migrated entries (`tagline`, `summary`, `setting`, `social`, `cost`, `setupMinutes`, `sessionMinutes`, `commitment`, `energy`, `mentalLoad`, `skillCeiling`, `gear`, `tags`, `firstTenMinutes` ≥ 2 steps, `resources`, `related`).
- **Build in batches by category** (easiest/richest first, validating after every batch):
  1. Games & Strategy (50) + Science & Curiosity (46) + Wellness & Mindfulness (25)
  2. Food & Drink (68) + Collecting & Appreciation (56)
  3. Craft & Making (83) + Maker & Engineering (94)
  4. Nature & Outdoors (103) + Arts & Expression (102)
  5. Performance (108) + Sport & Fitness (127)
- **Decide Directory's long-term role**: Keep Directory as a quick cost-tier/persona overview where every row links directly into Explore, or eventually merge/simplify it once parity hits 866/866.
- **Update hardcoded counts & tests**: Replace hardcoded `200` checks in `index.html`, `README.md`, and `tests/run_tests.mjs` with dynamic or updated counts, and enforce full Directory→Explore coverage in `scripts/validate_catalog.py`.

## Phase 3 — Scale Explore & Performance for ~1,000 Hobbies
Goal: Keep the app instant when Explore grows ~5×.
- Add pagination or incremental rendering ("Show more" / virtualized rows) to Grid, Compact, and Table views in `js/views/catalog.js`.
- Keep `Triage`, `Match Quiz`, and `Command Palette` fast and uncluttered at 1,000+ items.
- Check standalone bundle size (`hobby-atlas-standalone.html`) and JSON load time; compress or trim redundant fields if needed.
- Improve discovery at scale (e.g., cost-tier distribution, "New from Directory" or completeness filter).

## Phase 4 — Grow & Deepen Interests
Goal: Expand passive curiosity alongside the bigger hobby catalog.
- Grow `data/interests.json` beyond the initial 32 topics (more Horror sub-interests, regional folklore traditions, niche rabbit holes, and popular topics).
- Replace generic starter reference links with richer curated picks (podcasts, documentaries, books, video essays) as the list matures.
- Keep cross-links tight so Interests act as a bridge into the expanded Explore catalog.

## Phase 5 — Ideas to Discuss Later
Open backlog (not committed yet):
- Personal tracking improvements for Interests (saved links / watch-read queue, optional ratings).
- Better cross-view recommendations (e.g., suggesting Explore hobbies based on followed Interests).
- Filtering/editing quality-of-life (bulk actions, custom interest creation, richer export/backup summaries).
