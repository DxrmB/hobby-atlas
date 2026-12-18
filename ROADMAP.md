# Hobby Atlas Roadmap

Living plan for evolving **Hobby Atlas** from a 200-hobby curated catalog into a complete, well-connected atlas of active hobbies and passive interests.

## Current Snapshot
- **Explore catalog** (`data/hobbies.json`): **289** rich, actionable hobbies across 8 domains (200 original + 89 Wave 1 entries from Directory).
- **Directory reference map** (`data/directory.json`): **866** hobbies across 11 categories (**204** linked via `atlasId` — **23.6%**; **Games & Strategy**, **Science & Curiosity**, and **Wellness & Mindfulness** are at **100%**; **662** unlinked remaining).
  - Existing Directory enrichment is sparse: all 866 have `name`/`cat`/`usd`/`tier`, **54** have `subs`, **15** have `tip`, and **15** have `channels`.
- **Interests** (`data/interests.json`): **32** curated passive topics across 6 themes (light tracking: following, curious, dismissed, notes).
- **App & build**: Local-first vanilla JS, offline service worker (`sw.js`), validator (`scripts/validate_catalog.py`), audit tool (`scripts/audit_directory.py`), test suite (`tests/run_tests.mjs`), and single-file bundle (`hobby-atlas-standalone.html`).
- **Chosen migration strategy**: **Batch-enrich directly (no stubs).** Every entry added to Explore must meet the full curation bar from day one, with strict deduplication so there is zero overlap.
- **Confirmed decisions**:
  - **Workflow**: Use existing **Claude + Gemini Pro** subscriptions — pilot 1 batch first, then run **3–5 paced batches at a time** into disjoint `batches/*.json` files (never concurrent edits to `data/hobbies.json`).
  - **Batch order**: Strictly **by category** (using the 5 buckets in Phase 3).
  - **Passive / borderline items**: **Cross-link** between Explore and Interests where both fit (e.g., *Collecting & Appreciation* stays a hobby in Explore; topics like *Anime* can live in Interests and cross-link to Explore).
  - **Domains**: Open to **adding new domains** beyond the current 8 where cleaner (e.g., *Wellness*, *Performance*).
  - **Currency**: Keep Explore cost labels in **€** (no currency toggle; map Directory USD into € tiers via `directoryCostToAtlasTier`).

---

## Phase 1 — Deduplicate, Audit & Enforce Zero Overlap
Goal: Know the exact net-new list and lock down overlap rules before adding a single entry.
- Review all **68** partial-name overlaps from `python3 scripts/audit_directory.py --json` (including the **4** multi-candidate matches) and link matching Directory entries via `atlasId` instead of duplicating them.
- Do a second manual/fuzzy pass for **synonyms and near-duplicates** that substring matching misses (e.g., phrasing variants or overlapping sub-hobbies), and record merge decisions cleanly.
- Extend `scripts/validate_catalog.py` / `scripts/audit_directory.py` with stricter overlap checks (duplicate slugs, normalized-name collisions, and flagging unreviewed partial matches).
- Triage passive/borderline topics inside Directory (especially *Collecting & Appreciation* (56), *Science & Curiosity* (46), and *Wellness & Mindfulness* (25)): keep active hobbies (including collecting) in Explore and **cross-link** dual-nature topics (like *Anime*) between Explore and **Interests** instead of dropping them blindly.
- Finalize domain taxonomy: decide whether to **add new domains** beyond the current 8 (e.g., *Wellness* or *Performance*), plus explicit overrides for items belonging in *Logic, Math & Computing* (none of the 11 Directory categories default there). Keep Explore cost labels in **€**.

## Phase 2 — Scale Explore UI & Build the Batch Pipeline
Goal: Prep the app and tooling so ~800 high-quality entries can land cleanly without slowing down the UI or inventing dead links.
- Add pagination or incremental rendering ("Show more") to Grid, Compact, and Table views in `js/views/catalog.js` (reusing the `DIRECTORY_PAGE_SIZE = 48` pattern in `js/views/directory.js`).
- Build a lightweight scaffolding/merge helper that auto-derives the mechanical fields:
  - `id` (slug), `cost` (reusing `directoryCostToAtlasTier`), baseline `domain`/`setting` from category defaults, and starter `resources` from the **54** entries that already have `subs`.
  - Keep existing `tip`/`channels` (**15** entries each) as bonus context during enrichment.
- Add a post-pass script to **auto-wire `related` IDs** using shared tags, domain, and name similarity instead of hand-maintaining a ~1,000-node graph.
- Add a **URL verification step** for new `resources` (prefer verified subreddits, Wikipedia, and canonical org hubs; verify live links before merging so no broken or invented URLs slip in).

## Phase 3 — Batch-Enrich Directly (No Stubs)
Goal: Every non-passive, non-duplicate Directory entry is fully enriched, filterable, and comparable in Explore—zero thin stubs, zero overlap.
- **Full quality bar per entry**: specific `tagline`, `summary`, accurate `setting`, `social`, `cost`, `setup` (`quick`/`prep`/`heavy`), `session` (`flexible`/`short`/`block`/`half-day`/`full-day`), `learningCurve` (`easy`/`moderate`/`steep`), `commitment`, `energy`, `mentalLoad`, `skillCeiling`, `gear`, `tags`, `firstTenMinutes` (≥ 2 concrete steps), verified `resources`, and `related` IDs.
- **Small, focused batches (25–40 entries each)**: pilot 1 batch first with 3–5 gold-standard examples from `data/hobbies.json` to lock down tone and schema, then run **3–5 paced batches at a time** on disjoint `batches/*.json` files using existing **Claude + Gemini Pro** subscriptions (stronger pass for Phase 1 dedup and final spot-checks). Run `make check` and `make audit` once per merged wave and update `atlasId` links in `data/directory.json` immediately after each merge.
- **Category order** (remaining unlinked counts):
  1. Games & Strategy (50 remaining) + Science & Curiosity (46 remaining) + Wellness & Mindfulness (25 remaining)
  2. Food & Drink (68 remaining) + Collecting & Appreciation (56 remaining)
  3. Craft & Making (83 remaining) + Maker & Engineering (94 remaining)
  4. Nature & Outdoors (103 remaining) + Arts & Expression (102 remaining)
  5. Performance (108 remaining) + Sport & Fitness (127 remaining)
- **Strict overlap gate**: reject or merge any candidate that overlaps an existing Explore hobby during batch review.
- **Enforce coverage at the end**: update `scripts/validate_catalog.py` to assert every non-excluded Directory entry has a valid `atlasId` (or cross-link to `data/interests.json`).

## Phase 4 — Consolidate & Polish at ~1,000 Hobbies
Goal: Keep the app instant, maintainable, and drift-free once parity is reached.
- Keep `Triage`, `Match Quiz`, and `Command Palette` fast and uncluttered at ~1,000 items.
- Measure standalone bundle size (`hobby-atlas-standalone.html`, projected ~1.5 MB at ~1,000 compact hobbies) and trim redundant fields if needed.
- **Decide Directory's long-term role**: keep it as a quick cost-tier/persona overview driven from (or linked 1:1 to) `data/hobbies.json` so you don't maintain two overlapping datasets.
- Update remaining hardcoded copy (`README.md` currently says `200 hobbies`) and review test assertions (e.g., `tests/run_tests.mjs` checks `>= 200`).

## Phase 5 — Grow & Deepen Interests
Goal: Expand passive curiosity alongside the bigger hobby catalog.
- Grow `data/interests.json` beyond the initial 32 topics (more Horror sub-interests, regional folklore traditions, niche rabbit holes, and popular topics—plus passive items triaged out of Directory in Phase 1).
- Replace generic starter reference links with richer curated picks (podcasts, documentaries, books, video essays) as the list matures.
- Keep cross-links tight so Interests act as a bridge into the expanded Explore catalog.

## Phase 6 — Ideas to Discuss Later
Open backlog (not committed yet):
- Personal tracking improvements for Interests (saved links / watch-read queue, optional ratings).
- Better cross-view recommendations (e.g., suggesting Explore hobbies based on followed Interests).
- Filtering/editing quality-of-life (bulk actions, custom interest creation, richer export/backup summaries).
