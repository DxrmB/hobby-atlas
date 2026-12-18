# Hobby Atlas Roadmap

Living plan for evolving **Hobby Atlas** from a 200-hobby curated catalog into a complete, well-connected atlas of active hobbies and passive interests.

## Current Snapshot
- **Explore catalog** (`data/hobbies.json`): **951** rich, actionable hobbies across 8 domains (200 original + 89 Wave 1 + 262 Wave 2 + 400 Wave 3).
- **Directory reference map** (`data/directory.json`): **866** hobbies across 11 categories (**866 / 866 linked via `atlasId` — 100.0%**; **0** unlinked remaining).
  - Existing Directory enrichment is sparse: all 866 have `name`/`cat`/`usd`/`tier`, **54** have `subs`, **15** have `tip`, and **15** have `channels`.
- **Interests** (`data/interests.json`): **64** curated passive topics across 6 themes (296 multi-format starter picks, light tracking: following, curious, dismissed, notes).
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

## Phase 2 — Scale Explore UI & Build the Batch Pipeline ✅
Goal: Prep the app and tooling so ~800 high-quality entries can land cleanly without slowing down the UI or inventing dead links.
- ✅ Incremental pagination (`EXPLORE_PAGE_SIZE = 48`, "Show more" / "Show all") implemented in `js/views/catalog.js` and wired into `js/main.js`.
- ✅ Engine filtering (`filterAndSortHobbies`, `computeAffinityMap`) uses `Set` lookups for instant filtering at ~1,000 entries.
- ✅ Standalone bundle JSON is minified in `scripts/build_standalone.py` while keeping `data/*.json` readable in git.
- ✅ Extended `scripts/validate_catalog.py` to check duplicate/self-referencing IDs, duplicate resource URLs, and broken `directory.json` `atlasId` links.

## Phase 3 — Batch-Enrich Directly (No Stubs) ✅
Goal: Every non-passive, non-duplicate Directory entry is fully enriched, filterable, and comparable in Explore—zero thin stubs, zero overlap.
- ✅ All **866 / 866** Directory entries linked via `atlasId` (**100.0%** coverage; **0** unlinked remaining).
- ✅ All **951 / 951** Explore hobbies have complete schema fields (`costBreakdown`, `gearTiers`, `typicalWeek`, `firstMilestone`, `nextSteps`, `firstTenMinutes`, `resources`, `related`, `tags`, `icon`), zero duplicate names, zero orphan hobbies, and **0 Wikipedia-only entries**.

## Phase 4 — Consolidate & Polish at ~1,000 Hobbies (In Progress)
Goal: Keep the app instant, maintainable, and drift-free once parity is reached.
- ✅ Keep `Explore` fast with incremental pagination and `Set`-based filtering.
- ✅ Shrink standalone bundle (`hobby-atlas-standalone.html`) via JSON minification in `scripts/build_standalone.py`.
- ✅ Update `README.md` and `ROADMAP.md` to match the current 951-hobby / 64-interest catalog.
- **Decide Directory's long-term role**: keep it as a quick cost-tier/persona reference dataset linked 1:1 to `data/hobbies.json` so you don't maintain two overlapping datasets.
- Consider trimming or compressing redundant fields further if the catalog grows well past 1,000 entries.

## Phase 5 — Grow & Deepen Interests
Goal: Expand passive curiosity alongside the bigger hobby catalog.
- Grown from 32 → **64** curated topics across all 6 themes (adding Horror sub-interests, regional folklore traditions, science/history/mind deep dives, and passive topics bridged from Explore) with **296** multi-format starter picks (zero Wikipedia-only entries) and updated Wave 2/3 hobby cross-links.
- Continue deepening starter picks with more specific single-episode/documentary/book deep links and keep cross-links tight as the catalog evolves.

## Phase 6 — Quality-of-Life & Cross-View Features ✅
- ✅ **Saved links / watch-read queue** for Interests (bookmark Starter Picks in drawer, track open/done in **Queue** tab, bulk **Mark all done** / **Clear done**, **Copy Markdown**, persisted in `state.interests.savedLinks`).
- ✅ **Interest ratings (1–5 stars)** persisted in `state.interests.ratings`; boosts related hobby recommendations proportionally (even without explicit follow).
- ✅ **Custom interest creation** (`+ New` button in Interests & Command Palette, persisted in `state.interests.custom`, full search/theme/queue/notes/delete support).
- ✅ **"Pick for Me" Context Picker** modal wired to `pickContextHobby()` from Explore, My Bench, and Command Palette (`Ctrl+K`) — picks a hobby for your current time, energy, setting, Bench preference, and budget, with one-click 10-minute timer launch.
- ✅ **Bidirectional cross-view recommendations**: Hobby drawer lists **Related Interests**, and followed/curious/rated Interests boost their `relatedHobbies` in Explore Smart Rank and My Bench **Related Suggestions**.
- ✅ **Symmetric `relatedInterests` graph** (0 asymmetric edges across all 64 interests) and **full link audit** (0 dead links across 627 checked external URLs + 0 missing/disambig across 712 Wikipedia titles).
- ✅ **Backup summary, JSON file import & Markdown export**: `#io-summary` strip, direct `.json` file import picker, and **Copy Interests** Markdown export inside `#io-modal`.
- ✅ **URL sync fix**: `mentalLoad` and `ceiling` filters now persist in shareable URLs.
