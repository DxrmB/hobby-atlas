# Otium Roadmap

Living plan for **Otium** (called Hobby Atlas until 23 Dec 2026).

## Open Now (23 Dec 2026)
Everything planned so far is built. What is left:
- **Weak links**: 16 hobbies still have no better source (see Next up).
- **Untested**: a real phone (needs Charlie), a screen reader, Safari.

Waiting on Charlie:
- Home is now the first screen. To open on For fun instead, set `DEFAULT_VIEW = "explore"` in `js/state.js`.
- Shopping prices are estimates. About 40 hobbies’ starter prices were checked against Irish and EU shops (23 Dec 2026); most other items were not. No usable price found: freediving, timber framing, ski touring, ice climbing, trail riding, windsurfing, RC crawler. Not looked at yet: pinball machine, project car, tractor, PC parts, shed timber, projector, used camera, iPad, road bike.

Decided (23 Dec 2026): no repository rename for now; the aim is making the app very good. Later that day Charlie asked for more casual interests and a better quiz (both done), then for an open-ended improvement run (see Session log).

## Current Direction
- **Free time, not only hobbies** (set 23 Dec 2026): three sections, For fun, Useful and Curious (see Free-time app). New Useful entries need Charlie's approval, like new hobbies.
- **Improve before adding**: keep improving the existing hobbies. New hobbies in `data/hobbies.json` only when Charlie specifically approves them (set 20 Dec 2026). Interests can be added any time.
- **A finished hobby**: its page shows all of its data, and it links to at least one **proper beginner guide** (see below). Where bad advice could hurt someone (food safety, water, heights, flying), it has been fact-checked.
- **Link standard**: every link that counts is backed by reputation in that hobby's community: a recognised person (a well-known teacher, maker or competitor) or organisation (a federation or established club). Check that the reputation is real and the link works. Reddit and Wikipedia can be extras but do not count.
- **Strict guide standard** (set by Charlie, 19 Dec 2026): you should be able to get into any hobby from its page alone. Each hobby needs all three:
  1. **Start here**: a starter guide comprehensive enough to give a basic understanding of the whole hobby. A single trick, move or short clip is not enough.
  2. **Go further**: where to gain more understanding, such as respected content creators to follow, courses, books or community hubs.
  3. **Advanced**: something that shows what an advanced version of the hobby or topic looks like.
- **Interest source standard**: at least 8 reputable sources per interest (12 for the 15 deeper ones), at least one of them a directory or reading list that leads to more (`"hub": true`). Wikipedia and Reddit are extras and do not count. No guide text in the app.
- **Off-app documentation**: detailed tutorials live in curated **Guides & Links**; the app holds concise specs, gear, first steps and personal **Rating & Notes**.
- **Lean, uncluttered UI**: no heavy trackers (projects, gear inventory, session timer). Legacy JSON backups still import via `sanitizeState()`.
- **Location-based discovery**: nearby venues via OpenStreetMap Overpass + Nominatim and map links, no API keys, local-only storage.
- **Free means no spend at all** (set 20 Dec 2026): `free` only when startup and monthly are both €0. Club and class sports move to Low or higher. The tier is derived from numbers and enforced by `make validate` (see B1).
- **Quiz answers are dealbreakers, not hints, but nothing is hidden** (set 20 Dec 2026): a hobby that breaks a budget, Solo/group or setting answer drops far down the list instead of losing a few points (see A1).

## Current Snapshot
- **Explore** (`data/hobbies.json`): 953 hobbies across 13 domains (281 Free, 261 Low, 325 Moderate, 86 High; Logic, Math & Computing 38, Puzzles & Games 59, Sport & Fitness 111, Dance & Circus 46, Outdoors & Nature 134, Science 26, History, Language & Collecting 47, Making, Fixing & Craft 170, Art, Photo & Writing 82, Music & Performance 76, Watching & Reading 25, Food & Drink 68, Home, Garden & Pets 71). 480 have `location` metadata (364 venues, 158 required, 206 optional, 93 with separate `supplies` shop searches; 116 shop-only). None link only to Reddit or Wikipedia. 70 are labelled Daily-life skill. 61 carry a curated `popularity` tier (1–3; 9 tier-3, 32 tier-2, 20 tier-1) for the fresh Explore first screen. 953 have all three guide levels (all 13 domains finished); 235 non-Reddit/Wikipedia tool and site links carry `level: "tool"` (1,485 `start`, 1,597 `further`, 1,323 `advanced`, 235 `tool`, and 1,199 Reddit/Wikipedia extras). 34 carry Ireland `ageLegal` notes (17 with `minAge`, 17 `Legal note` only). All 369 outdoor and hybrid hobbies (231 outdoors, 138 hybrid) have `weather` (205 all-weather, 108 fair-weather, 56 seasonal) and `needsCar` (239 false, 130 true).
- **Interests** (`data/interests.json`): 76 topics across 7 themes, 749 starter picks: 713 sources (197 of them books) plus 36 Wikipedia or Reddit extras.

## Milestones
In order; 1–5 are done.
1. **Finish hobbies one domain at a time** (all eight **done**, 20 Dec 2026; per-domain counts below are pre-B8, current counts are in Current Snapshot): meet the strict guide standard, fact-check risky advice. Once a domain is done, make `scripts/validate_catalog.py` enforce it.
   - Food, Home & Practical: **done** (20 Dec 2026), all 125 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: several Advanced links are a certification body or competition home page; hair braiding's is a magazine feature.
   - Physical & Dexterity: **done** (20 Dec 2026), all 153 have all three levels (enforced by `make validate`) and risky advice was checked. Links resolve and video titles and channels were confirmed; videos were not watched. Weakest picks: some Advanced links are a rulebook, syllabus, records page or leaderboard rather than footage (e.g. acrobatics, adult ballet, breathwork, massage, VR), and a few videos are fan uploads (belly dance, square dancing).
   - Logic, Math & Computing: **done** (20 Dec 2026), all 41 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: a few Advanced links are a showcase, tournament or archive home page (e.g. forecasting, data visualisation, hacking).
   - Puzzles & Games: **done** (20 Dec 2026), all 58 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: some Advanced links are a federation, awards or championship page rather than a showcase, and BoardGameGeek and Liquipedia block automated checks.
   - Science, Observation & Learning: **done** (20 Dec 2026), all 86 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: some Advanced links are a conference, society or collection home page, and Wikipedia editing's is a 2006 conference talk.
   - Outdoors & Nature: **done** (20 Dec 2026), all 141 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: urban exploration's starting links are an event page and a directory, coaster riding's are a hobby blog and a club joining page, and some Advanced links are a society or gallery home page.
   - Making, Fixing & Craft: **done** (20 Dec 2026), all 165 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: several Start or Advanced links sit behind bot checks so were not opened by script (e.g. leather, glass and printmaking shops and museum essays), a few Advanced links are a gallery, press feature or magazine article rather than a master's own work (e.g. miniature food, scrapbooking), and the pinball and scale-model database links block automated checks.
   - Visual, Audio & Expression: **done** (20 Dec 2026), all 181 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: several Advanced links are a gallery, archive, exhibition or press feature rather than an expert's own work (e.g. street-art hunting, poster collecting, instant photography), some sites block automated checks (Blender, RateYourMusic, StoryGraph, MyFigureCollection, Smithsonian Open Access), and two community hubs that stopped answering (Mural Routes, Pan On The Net) were dropped.
   - **Decided**: a hobby page shows Start here / Go further / Advanced / Tools & sites headings, with Reddit or Wikipedia under Also (set per link with `level` in `data/hobbies.json`: `start`, `further`, `advanced`, or `tool`). Interests keep their source standard only.
2. **Expand `location` metadata**: **done** (20 Dec 2026). All 690 hobbies that are not on-screen and had no metadata were reviewed; 337 got venue entries, the rest have no venue worth searching for. Every OSM tag was checked on taginfo (at least 500 uses; Gemini reviewed the first 150, the rest was reviewed by Claude when its quota ran out), and older entries whose tags matched almost nothing (makerspace, BJJ, caving and similar) were repaired. Checked against live Overpass results on 22 and 23 Dec 2026 (see B2).
3. **Find Nearby polish**: **done** (20 Dec 2026): search radius (10 / 25 / 50 km) and km / mi, both remembered in `localStorage`. Checked in the browser pass of 22 Dec 2026.
4. **Link health check** every so often; remove dead links. Last run 20 Dec 2026 over all 5,038 non-Reddit, non-Wikipedia links in hobbies and interests: no 404 or 410 pages; 4,818 load, 40 sit behind bot checks (403, 429, 401), and 180 could not be reached from the test machine (174 Open Library book pages, the whole site refused connections; also amentsoc.org, gardenmothscheme.org.uk and three REI pages). Rechecked 22 Dec 2026: the amentsoc, gardenmothscheme and REI links all load; openlibrary.org still refused connections from two networks. Rechecked 23 Dec 2026: all 180 Open Library links load and are the right books. Reddit blocks automated checks.
5. **Audit follow-ups** (Gemini audit, 20 Dec 2026, re-checked against the code): see **Audit Follow-ups** below. **A, B1–B9, D and E done (21 Dec 2026).** B10 done (first pass 22 Dec, second pass 23 Dec 2026). B11 was replaced by subdomains (see below).
6. **More interests**, with specific starter links cross-linked to hobbies. 12 casual ones added 23 Dec 2026 (Easy & Everyday theme); more only if Charlie asks.

## Audit Follow-ups
**Status: A1–A5, B1–B9, D and E done (21 Dec 2026, built by Gemini Helium and verified by Claude; browser pass on 22 Dec 2026, see below). B10 done (two passes, 22 and 23 Dec 2026). B11 was replaced by subdomains.** The open choices are settled: domain moves applied and `philosophy-reading` removed (B8), B10 covered all hobbies. Raw audit replies and input files are kept in `~/gemini-audit-2/`.

Source: a Gemini 4 Neon audit (20 Dec 2026) of the compact catalog, `js/engine.js`, the quiz code and 20 sample entries. Claude re-checked each claim against `js/` and `data/` the same day and recounted every number below from the repo. Most claims held. A second round the same day (interests, screenshots, domain placement, a 40-entry sample) is folded in below: A5, B7, B8, B10, B11, E. Round-two claims were spot-checked against the data and screenshots; the domain moves and "weak link" verdicts are Gemini's judgement and need Charlie's yes before any change.

**Decided (Charlie, 20 Dec 2026)**
- Free = no spend at all (B1).
- Quiz dealbreakers: heavy penalty, nothing hidden (A1).
- New fields: **age / legal note** (B4) and **weather and getting there** (B5). Accessibility and home impact are not planned (C).
- Near-duplicates: merge the obvious ones (B8).

### A. Code only (no data migration)
Effort: S small, M medium, L large.

**A1. Match Quiz** (M, very high) — **done** (21 Dec 2026)
- Start every answer unanswered and score only answered steps. `DEFAULT_QUIZ` (`js/views/quiz.js:8`) is merged into every draft by `getQuizDraft`, so step 1 already ranks by Solo, Logic & Puzzles, Quick setup and Zero commitment, even if you pick "No Limit" budget.
- Dealbreakers get a heavy multiplicative penalty (nothing hidden): budget, Solo/group and setting. Today `social` is worth 8 points (`js/engine.js:64`) and a hybrid hobby keeps 14 of 20 setting points even when Hybrid was not picked (`js/engine.js:40`).
- Add a "time per session" question (`session`) and a "stay home or go to a venue" choice (uses `location.required`). Add them, do not drop the setup and commitment questions; keep the quiz short (design detail, decide when building).
- Vibe scoring: until tags are cleaned (B3), fix the tactile list mismatch (`js/engine.js:59` leaves out `wood`, `textiles`, `wrenching`). After B3, score vibe from the controlled tags or enum fields. Gemini counted 845 of 950 hobbies with zero `sharp-logic` tag hits, so the 18 tag points are mostly a lottery.
- Fix `commitment` asymmetry (`ongoing` gives `light` hobbies 0 of 14; `light` gives `zero` 11). The `learningCurve` bonus always rewards `easy`; reward `steep` when the user wants `ongoing`.
- Cap the daily-life "Yes" bonus (+30 today, more than budget at 22 or setting at 20) at about +12 to +15.
- `quizRejections` (`js/engine.js:105-109`): a "vibe" rejection penalises the whole domain (rejecting Knitting buries Woodworking); use shared tags plus energy and mental load instead. The "setup" reason also fires on long sessions; split setup and session.
- Reason chips: put distinctive reasons (vibe, domain, daily-life, session) ahead of "Free", "Indoors", "Quick setup".
- Done when: tests cover each rule; a Solo + Free + Indoors answer puts no group hobby in the top 10; step 1 with "No Limit" no longer shows a Logic & Puzzles pick on top.

**A2. Find Similar and recommendations** (S, high) — **done** (21 Dec 2026)
- Added `SIMILARITY_MIN_SCORE` (10), `SIMILARITY_MAX_RESULTS` (24), rarity-weighted tags (leading reason chips), and cost/social/session similarity to `computeSimilarityMap` (median dropped from 754 to 24 capped, 26 uncapped); `computeAffinityMap` seeds only from 4+ stars (or unrated active/shortlisted) and treats 2 stars or less as negative.

**A3. Pick for Me** (S, high) — **done** (21 Dec 2026)
- Split the picker into "From my bench" and "Surprise me (untried)", skips hobbies rated 2 stars or less and `location.required` hobbies when "I'm at home" is checked, tracks a capped `recentPicks` list in `state`, and shares `matchesSettingFilter` with Explore.

**A4. Explore search and filters** (S, high) — **done** (21 Dec 2026)
- Word-start search (`searchRelevance`) ranking name > tags > tagline > summary/domain/setting/`gearTiers.starter`; active-filter pills for `dailyLife`, `status`, and `skillCeiling`; new `skillCeiling` filter; `matchesSettingFilter` includes `hybrid` for Indoors and Outdoors (clarified UI wording as mix of indoor, outdoor, or screen); deterministic fresh Explore tie-break (related in-degree + daily-life + non-Reddit/Wikipedia guide count + average tag frequency, then name) across all 8 domains.

**A5. UI polish from the screenshots** (S each, mostly phone) — **done** (21 Dec 2026)
- Phone hobby page: wrapped link pills (`overflow-wrap: anywhere`, `white-space: normal`), reduced mobile drawer padding, and compacted sticky footer into one row (`Set Active`, `Shortlist`, plus `⋯` popover menu for `Mark Tried`, `Compare`, `Dismiss`).
- Phone Explore: single-column cards (`<= 560px`) and dropped the tiny card icon row (plus list Dismiss icon) to avoid accidental Dismiss taps.
- Quiz step 1: verified no pre-selected answers and `.quiz-teaser-bar` hidden until 3 answers (`TEASER_MIN_ANSWERS = 3`).
- Interests on phone: collapsed status/tone/format/sort/layout controls behind a `Filters` toggle button with active count badge, and hid the `/` search shortcut hint on narrow/touch screens (`hover: none`, `pointer: coarse`).
- Explore labels & discovery: labelled learning curve → skill ceiling (`Curve: … → Ceiling: …` with tooltip), clarified quick toggles (`Flexible session`, `No venue needed` with tooltips), showed the subtitle and dynamic total in `#hero-eyebrow`, unified `Pick for Me` naming/style across Explore, Bench, and Interests, hid the un-taken Match Quiz promo banner (kept in primary nav), and moved `Find Similar` into the hobby drawer header.
- First screen: added optional integer `popularity` (`1–3`, validated in `scripts/validate_catalog.py`) to 59 widely known hobbies across all 8 domains (8 tier-3 flagship hobbies for a varied top 8: Coding Side Projects, Chess, Running, Hiking, Reading, Woodworking, Photography, Home Cooking; now 58 total with 9 tier-3 after B8 — see Current Snapshot); fresh Explore ranks by `popularity` when no quiz/affinity/search is active.

### B. Data passes (each one ends with a `validate_catalog.py` rule so it stays fixed)

**B1. Cost tiers** (M, very high) — **done** (21 Dec 2026)
- Added numeric `startupEurMin/Max` and `monthlyEurMin/Max` to `costBreakdown` for all 950 hobbies (keeping the original display strings intact, including `+` suffixes). Derived `cost` from them: Free only when startup and monthly are both €0; otherwise tiered from `max(startupEurMin, monthlyEurMin)` against `COST_LABELS` (`<€30` low, `€30–150` moderate, `€150+` high; lower bound for ranges that straddle a tier, so Hiking at €120–220 is now Moderate while monthly-fee hobbies like Bouldering stay Moderate).
- Updated 147 hobbies: 39 `free → low`, 57 `moderate → low`, 43 `high → moderate`, 7 `low → moderate`, 1 `high → low`. New baseline (21 Dec 2026, pre-B8): 290 Free, 262 Low, 313 Moderate, 85 High. Subsequent fixes moved `rc-planes`, `glassblowing-and-lampwork` (`free → moderate`), `pigeon-racing` (`free → high`), `tractor-restoration` (`low → high`), and `shed-building` (`moderate → high`), then gear-based fixes for `model-yachting`, `3d-printing-cad`, `cycling-exploration` (to High), `bat-detecting`, `birdwatching`, `moth-trapping` (Free → Moderate) and `high-altitude-ballooning` (Free → Low); see Current Snapshot for live totals.
- Enforced by `scripts/validate_catalog.py` (checks integer bounds, sync with display strings, and derived `cost` tier). Free filter, card badges, filter dropdown/pills (`< €30`, `< €150`), and quiz budget answers all agree on `cost`.

**B2. Find Nearby: venue vs shop** (S, medium to high) — **done** (21 Dec 2026)
- Added `location.kind` (`venue` or `shop`) to all 476 location entries: 363 `venue` (265 venue-only, 96 with a separate `supplies` object splitting out `shop=*` tags, 2 optional venues with empty `osmTags`: `sound-baths`, `fossil-hunting`) and 113 `shop` (all `required: false`, `shop=*` tags only). Reclassified `boardgame-club-meetup` from shop-only to `venue` (`amenity=library`, `amenity=cafe`, `amenity=community_centre`) with `supplies` (`shop=games`). (Later adjusted by D; see Current Snapshot for live totals.)
- Audited `location.required`: 157 `true` and 319 `false` at B2 completion (19 `false → true`, including Track Days and Capoeira; 2 `true → false`: Sound Baths and Barre; 155 `true` / 321 `false` after D). Filled `osmTags` on the remaining 8 `required: true` entries plus `barre` using existing catalog tags.
- Updated `js/location.js`, `js/views/catalog.js`, and `js/main.js` so shops render separately under **Where to buy supplies** (and Compare labels them `Supplies`), and enforced the schema in `scripts/validate_catalog.py` plus tests in `tests/run_tests.mjs`.
- Live Overpass check (22 Dec 2026): both original servers were failing. Now uses overpass.atownsend.org.uk (Britain and Ireland), then overpass-api.de, ovp.dresel.systems and overpass.private.coffee; indoor hobbies skip natural features. Spot-checked around Letterkenny only.
- **Tag check (23 Dec 2026)**: all 241 venue tags counted live around Dublin, London and Letterkenny; 47 entries changed (e.g. window glaziers, print shops and beauty salons no longer come up). Also fixed: indoor hobbies listed sea cliffs, busy areas could miss the closest venues (2,000-result cap), and unnamed bike repair stands were hidden. No OSM tag exists for some activities (sound baths, fossil sites, aerial studios).

**B3. Tag taxonomy** (M, high) — **done** (21 Dec 2026)
- Collapsed 1,149 unique tags (648 used once, 4,155 total occurrences) to **194 controlled tags** (0 used once, 3,235 total occurrences; 3,232 after B8) stored in `scripts/allowed_tags.json` and enforced by `scripts/validate_catalog.py`. Every hobby has at least 2 unique tags.
- Removed tags that repeat structured fields (`#offline`, `#indoor`, `#indoors`, `#outdoors`, `#quick`, `#free`, `#zero-commitment`, `#solo`, `#solo-friendly`, `#group`, `#easy`, `#deep`, `#casual`, `#active`, `#budget`, etc.), merged singular/plural pairs and spelling splits (`relaxation`→`relaxing`, `color`→`colour`, `watercolour`→`painting`, `humour`→`comedy`, `electronic`→`electronics`, `mechanics`→`mechanical`, etc.), and dropped `#balance` from `cocktail-making`.
- Updated `VIBE_TAGS` in `js/engine.js` (`offline`→`mindful` in `chill-unwind`, dropped `wrenching` in `tactile-hands` since it merged to `mechanical`) so every referenced tag is in `scripts/allowed_tags.json`.
- `#safety`: kept at **85** hobbies; 201 candidate hobbies whose summaries mention safety/PPE/hazard/legal cues (177 high-signal, 24 medium-signal) were written to a review list without auto-applying.

**B4. Age / legal note** (M) — **done** (21 Dec 2026)
- Added optional `ageLegal` (`{ note, minAge? }`) to all 21 required hobbies: 9 alcohol (`18+`), 4 firearms/airsoft (`16+`, noting retailer/site 18+ practice on airsoft), 5 vehicles/aviation (`track-days` 18+, `motorcycle-touring` and `trail-motorcycling` 16+, `skydiving` 18+ club rule in RoI vs 16+ NI, `karting` legal note without `minAge` since MI Junior licences start at 6 while rental tracks vary), plus `model-rocketry`, `lockpicking-locksport`, and `stick-insect-keeping` (`Legal note`). Every note mentions Ireland and was fact-checked against official sources (`citizensinformation.ie`, `gov.ie`, `irishstatutebook.ie`, `iaa.ie`, `npws.ie`, `revenue.ie`, `motorsportireland.com`, `coillte.ie`). Later added `Legal note` entries for `metal-detecting` (National Monuments Acts / `archaeology.ie`, `museum.ie`) and `falconry` (Wildlife Act 1976, S.I. No. 8/1984 / `npws.ie`), bringing the total to 23.
- Shown as a badge on cards/list rows and as a callout note on the hobby page; no filter and nothing hidden. Enforced on `AGE_LEGAL_REQUIRED_IDS` in `scripts/validate_catalog.py`.

**B5. Weather and getting there** (M) — **done** (21 Dec 2026)
- Added `weather` (`all-weather` | `fair-weather` | `seasonal`) and boolean `needsCar` (kept simpler than a broader `access` enum) to all 367 outdoor and hybrid hobbies at B5 completion (232 outdoors, 135 hybrid: 203 all-weather, 108 fair-weather, 56 seasonal; 233 no car needed, 134 car usually needed; e.g. `animal-rescue` is `needsCar: true`; live total after B8/D is 366 — see Current Snapshot).
- Added Explore **Weather** and **Getting there** filters with URL sync and active-filter pills (`no-car` includes indoor/on-screen hobbies as well as outdoor/hybrid `needsCar: false`), and Weather / Getting there spec boxes on outdoor/hybrid hobby pages. Skipped a Match Quiz hook to avoid crowding the 10-question quiz or conflicting with concurrent A5 edits. Enforced by `scripts/validate_catalog.py`.

**B6. Remove the duplicate `gear` field** (S, medium) — **done** (21 Dec 2026)
- Dropped `gear` from all 950 entries in `data/hobbies.json` without merging; search, Compare, and `getHobbyGearTiers` now read `gearTiers.starter` everywhere; `scripts/validate_catalog.py` rejects `gear` and requires non-empty `gearTiers.starter`.

**B7. Primary tools stuck under "Also"** (S, medium) — **done** (21 Dec 2026)
- Added a fourth group, **Tools & sites** (`level: "tool"`), rendered between **Advanced** and **Also** in `js/views/catalog.js` so **Also** holds only Reddit and Wikipedia extras.
- Migrated all **232** unlevelled non-Reddit/Wikipedia links across **201** hobbies to `level: "tool"` (leaving 1,200 Reddit/Wikipedia extras unlevelled; `start`: 1,477, `further`: 1,593, `advanced`: 1,319; live totals after B8/D are in Current Snapshot).
- Updated `scripts/validate_catalog.py` to require `level` (`start`, `further`, `advanced`, or `tool`) on every non-Reddit/Wikipedia link, keep Reddit/Wikipedia links unlevelled, and keep the three-level guide requirement strictly on `start`/`further`/`advanced` (`tool` does not count).

**B8. Duplicates, stale IDs, domain placement** (L, medium) — **done** (21 Dec 2026)
- **Merges**: Charlie said to merge only pairs that really make sense. None qualified: Cake/Cookie, No-Knead/Sourdough, Dog Training/Agility, Stained/Fused Glass, Conservation/Trail Maintenance, Collage/Decoupage and the crossword and word-game entries each say how they differ, so they stay separate. The one removal is **Philosophy** (`philosophy-reading`): it is an interest (`philosophy-big-questions` exists), so the hobby was dropped and saved data maps to `philosophy-thought-experiments` through `MERGED_HOBBY_IDS`. Count is now 949.
- **Stale IDs**: left as they are (Charlie: only worth it if cheap, and it is not). Nobody sees IDs.
- **Domain moves**: all 82 from Gemini's table applied by script (checked each hobby was in the domain the table named). New domain sizes are in the snapshot. `daily-reading` moved to Visual, so `language-learning` became a tier-3 `popularity` hobby to keep one flagship per domain in the fresh top 8. `sw.js` cache is `v50`.

**B9. Entry fixes from the 10-entry sample** (S each) — **done** (21 Dec 2026)
- Vexillology: balanced `summary` and `firstTenMinutes` to cover the five NAVA design principles and sketching redesigns alongside flag quizzes.
- Setup tiers: checked all 950 entries against the Match Quiz definitions (`quick` <10m, `prep` 10–30m, `heavy` 30m+ travel/full bench) and fixed 22 clear mismatches including `bag-making` (`heavy` → `prep`) and `fastpacking` (`prep` → `heavy`). Pre-B8 baseline (21 Dec 2026): 442 `quick`, 386 `prep`, 122 `heavy` (441 `quick` after B8 dropped `philosophy-reading`).
- 40-entry random sample (seed 7): reviewed `summary`, `firstTenMinutes`, and `costBreakdown` vs `cost` with 0 cost-tier mismatches; fixed 2 unambiguous tagline typos (`pen-spinning`: `Discrete` → `Discreet`; `traditional-board-games`: `Century-old` → `Centuries-old`). Borderline items left unchanged for future review (e.g. `country-counting` setting/cost framing, pet-keeping initial-vs-daily `setup`, dance/sport studio `setup`).

**B10. Resource quality pass** (M to L, medium to high) — **done** (two passes, 22 and 23 Dec 2026)
- The 281 hobbies flagged by a label heuristic were reviewed: Gemini Neon batches 01–06 and 12 were verified by Claude, and Claude researched 07–11 (Neon had no web access). 295 links replaced across 242 hobbies (38 Start, 257 Advanced).
- Caveat: YouTube rate-limited the checks, so some videos were confirmed by title, channel and search-result length, not watched.
- **Second pass** (done, 23 Dec 2026): 668 of the 668 other hobbies reviewed (most suspect first); 748 weak or broken links replaced or removed across 498 hobbies (257 Start, 36 Further, 455 Advanced). Every new link was opened by script; videos were not watched.
- Round two sample: 20 of 40 entries had a weak Advanced link (a rulebook, an organisation or event homepage, a gallery, a general talk or press feature) and 7 of 40 a weak Start link (a single narrow clip, a "Part 3" video, a homepage, a museum film instead of a how-to). This repeats the "weakest picks" already noted under milestone 1, so it is a measured size of a known gap, not a new surprise.
- Original plan, before the passes: add a rule of thumb to the guide standard (an Advanced link shows an expert's own work or a deep technique, not a rules PDF or an event page), then replace the worst picks domain by domain. Start with entries already named as weakest in milestone 1. Scope is Charlie's call: all 950 is large, so default to the worst third first.

**B11. Hobby families** — **not built**, replaced by Subdomains
- Gemini's UI review says grouping helps the first screen if it stays optional: a "Grouped / All" toggle or expandable family cards on Explore, with every hobby still searchable and still scored by the quiz and Pick for Me (their cost, setting and session differ too much to merge).
- Its domain pass found 33 families of 3 or more hobbies (Dance 27, Collecting 27, Gardening and Plants 26, Needlework and Textiles 23, Martial Arts 18, Animal keeping 16, Painting 15, Photography 11 ...). Full list in `result-3-domains.md`.
- This is the alternative to merging duplicates (B8): a `family` field, one per hobby. To decide: whether to build it, and whether families replace the Domain strip on the first screen or sit beside it.

### C. Considered, not planned
- **Accessibility flags** (seated, low fine-motor, no-screen): Charlie passed on this on 20 Dec 2026. Gemini's point stands that `energy=low` is a poor proxy and nothing is tagged for it today.
- **Home impact flags** (noise, fumes, space): same. 28 hobbies mention fumes or ventilation in text.
- **Structured `safetyNote` field**: safety stays in the summary plus the `#safety` tag (B3).
- **Hardcoded euros**: kept, the site is used in Ireland. No currency conversion unless asked.

### D. Gemini follow-up
Done 20 Dec 2026: interests audit, UI review from screenshots, domain placement, 40-entry sample (results in `~/gemini-audit-2/results/`). Second 40-entry sample done 21 Dec 2026 (seed 11, Gemini Neon via Hermes; results in `~/gemini-audit-3/results/`): 30 of 40 entries had at least one problem; weak Start link 11 of 40 (was 7), weak Advanced link 20 of 40 (was 20), so B10 is still the biggest gap. Data fixes applied: `cnc-routing` no longer requires a venue, `lawn-care` venue became a Garden centre shop, `volcano-watching` is hybrid with no required venue, and MakerCase, Equilab and ModularGrid moved to `tool`. Not applied: missing `location` on sand sculpting, graffiti and obstacle racing (no good OSM tag) and a graffiti `ageLegal` note (needs an Ireland fact-check). Not covered: the quiz results page (no screenshot).

### E. Interests fixes (round two, 10 of 64 interests audited) — **done** (21 Dec 2026)
- **Duplicate sites padding the source count**: replaced the four duplicate hostnames found repo-wide — Celtic & British Folklore (`duchas.ie/en/cbes` → The Folklore Society), History of Medicine & Plagues (`wellcomecollection.org/stories` → Medical Heritage Library on Internet Archive), Space & Astrophysics (`science.nasa.gov/universe/` → ESA Science & Technology), Film History & Visual Storytelling (`bfi.org.uk/` → Cinephilia & Beyond). Added a `scripts/validate_catalog.py` rule enforcing unique hostnames (lowercased, stripping leading `www.`) among non-Wikipedia/Reddit picks, exempting `youtube.com`, `openlibrary.org`, and `gutenberg.org`. (Note: subdomain pairs `spr.ac.uk` / `psi-encyclopedia.spr.ac.uk` in Ghost Lore and `science.nasa.gov` / `nasa.gov` in Space & Astrophysics are distinct hostnames and remain.)
- **Weak hubs**: replaced Liminal Spaces' Fandom wiki hub with **Failed Architecture** (`hub: true`), Railroads' Donegal Railway Heritage Centre hub with **The Railways Archive** (`hub: true`), and Fashion & Textile History's general Met Heilbrunn timeline link with **V&A Fashion Collection** (`hub: true`; Met URLs returned HTTP 429 to automated checks).
- **Picks swapped**: Cognitive Neuroscience (`Huberman Lab` → **Brain Inspired**), Behavioral Economics & Game Theory (`Predictably Irrational` → **Game Theory (Stanford Encyclopedia of Philosophy)**, adding a real game-theory source), and `The Silk Roads` kept only in Medieval & Silk Road History (replaced in Ancient Civilizations with **UChicago ISAC**, and in Geopolitics with **SIPRI**). Every added URL returned HTTP 200 on check.
- **Small**: renamed Folk Horror's Reddit pick to `r/FolkHorror` (disambiguated from `Folk Horror Revival`) and normalized `@kanepixels` to `@KanePixels` in Liminal Spaces. Bumped `sw.js` cache to `v47`.
- **Open Library**: rechecked 23 Dec 2026, all 180 links load and match their titles.
- **Hobbies vs Interests boundary**: decided (21 Dec 2026). Reading and Classic & Sci-Fi Short Fiction stay as hobbies; Philosophy is an interest only (hobby dropped, see B8); Logic Fallacies & Thought Experiments stays.

## Domains and quizzes
- **23 Dec 2026** (Charlie chose): 8 domains became 13, quizzes gained follow-up questions, and every hobby was tagged `noise`, `mess` and `space` (by subdomain with per-hobby overrides; judgement calls, not checked one by one). Old domain names in saved quizzes and links are mapped.

## Subdomains
- **Built 22 Dec 2026** (Charlie approved the draft): every hobby outside Logic, Math & Computing has one `subdomain` (now 911 hobbies, 48 groups), shown as a second chip row under the selected domain. This replaces the B11 hobby families idea.
- Sorted in one pass, so expect a few misplacements; fix them as they are spotted. A review on 23 Dec 2026 moved 26.

## Browser pass (22 Dec 2026)
- Checked in Firefox: Explore, filters, the quiz and results, compare, hobby page, My Bench, Interests; on phone width mainly Explore, Interests and a hobby page. Find Similar, Pick for Me, the location dialog (with faked OpenStreetMap replies) and backup/import were checked later the same day, with accessibility fixes (focus, keyboard, labels, contrast). Firefox only, no real screen reader.
- Fixed: toast covering the hobby page footer and the compare bar; compare bar too tall on phones.
- Testing note: the automation Firefox has Dark Reader, which recolours the light theme (add `<meta name="darkreader-lock">` before screenshots), and reused localhost ports can serve an old cached copy (use a fresh port).

## Browser check (23 Dec 2026)
- Useful list and checklists, deep links, search, shopping list, budget box, pairs, tag filters and the standalone file, desktop and 390px width.
- Fixed: budget box not changing the total or filter count; "I already own this" losing keyboard focus; My Bench tab cut off on phones.

## Next up
- **No better source found** (rechecked 23 Dec 2026; 16 remain, recheck now and then): `art-toys`, `balance-board`, `busking`, `clothing-mending`, `conservation-work`, `contra-dancing`, `harmonica-tin-whistle`, `magnet-fishing`, `military-history`, `national-park-bagging`, `pen-plotting`, `simon-tatham-puzzles`, `solo-card-games`, `tablescaping`, `treehouse-building`, `world-heritage-site-visiting`.
- **Videos** picked by any link pass were checked by title, channel and length, not watched.
- **Accessibility left over**: at 200% text size some one- and two-line summaries are shortened with “…” (the full text is on the item’s page).
- **NRAO** (radio astronomy) points to a Wayback copy while its sites are offline; try the original again around March 2027.

## Safety tag
- `#safety` marks hobbies with a real risk of serious injury, illness or death that a beginner has to guard against. Legal, ethical and trivial cautions do not count.
- 23 Dec 2026: all 201 B3 candidates reviewed; 110 tagged, 91 skipped, 195 hobbies now carry it. The tag no longer counts in Find Similar, recommendations or quiz rejections.
- 23 Dec 2026: 20 more risky hobbies tagged (215 carry it). Also fixed 161 wrong tags on 147 hobbies left by the B3 tag merge (e.g. `fermentation` on retro game collecting, `drinks` on oil painting, `chemistry` on investing).

## Planned features (all built 23 Dec 2026)
Chosen by Charlie, 22 Dec 2026.
- **Starter shopping list**: one list for the shortlisted hobbies, with a total and shared items counted once. **Done** (23 Dec 2026): `data/shopping.json` covers all 953 hobbies (599 with items, 354 with nothing to buy). Items and prices are split by judgement from `costBreakdown` startup figures. Reviewed 23 Dec 2026 (7 duplicate items merged). Later that day about 40 hobbies’ starter prices were updated from Irish and EU shop pages; most other prices have not been looked up. Startup figures for backpacking, camping, pressure canning, cosplay and graffiti were raised on 23 Dec 2026 (estimates; no confirmed Irish retail prices), and cycling-exploration's starter list now mentions the bike. CAD modeling became free (no printer needed).
- **Exact budget**: an "I have €__ to start" box on Explore that shows hobbies whose lowest startup cost fits, with that cost on each card and monthly fees labelled (option to hide them). Uses the numbers already in `costBreakdown`. **Done** (23 Dec 2026).
- **Pairs well with**: a hobby page suggests a second hobby that combines with it (photography with hiking) and says what you would do with both. Unlike Find Similar, it is about teaming up. **Done** (23 Dec 2026): 941 of 953 hobbies have a pair in `data/pairs.json`; the rest were skipped where nothing convincing fitted or are Useful only. All sentences were reviewed on 23 Dec 2026 (19 rewritten, 8 removed); only doubtful claims were checked against outside sources.

## Tag filters (23 Dec 2026)
- **I already own this**, **What you end up with** and **On the go** are built (filter drawer, **Gear & Results**). Each hobby has `needs` (`null` if something must be bought, else lists of acceptable items from `data/own_items.json`, 27 items), `yields` and optionally `onTheGo`; `make validate` enforces them.
- Counts: 337 hobbies can be covered by ticks (11 need nothing, 95 open with just a smartphone); results: 850 skill, 262 display, 213 give or sell, 82 eat or drink, 38 wear, 58 none; 59 on the go.
- Rules used: any monthly cost means something to buy; ordinary clothes and everyday shoes count as owned, trainers, boots and household bits must be ticked; club-loaned kit needs no purchase; tasting and collecting do not count as something to eat or a skill.
- Tagged from the starter gear and costs, then reviewed on 23 Dec 2026 (37 hobbies changed). Fix misjudgements as they are spotted.

## Free-time app (built 23 Dec 2026)
The app becomes "things to do in your free time", not only hobbies. Three sections, by why you are doing it:

| Section | For | Holds |
|---|---|---|
| **For fun** | Enjoying yourself | 948 hobbies |
| **Useful** | Learning something you will need | 77 entries: 69 Daily-life skills and 8 Useful-only ones |
| **Curious** | Getting into a topic | 76 interests |

- Decided by Charlie (23 Dec 2026): First Aid, Personal Budgeting, Laundry & Clothes Care, Home Haircutting and Everyday Negotiation are Useful only; other Daily-life skills show in both. A Useful page is a checklist plus guides, with no cost, commitment or quiz matching.
- New entries approved and added: driving, cleaning, online safety, study skills, CVs and interviews, bills and tax, food shopping and meal planning. They live in `data/useful.json`. Further entries still need approval.
- **Not fully checked**: checklists were written in one pass with only some safety points checked against sources; a few new guide links are UK or US; rsa.ie and safefood.net block automated checks.
- **Done** (23 Dec 2026): the quiz starts with "What are you in the mood for?". Each has its own quiz: For fun five questions plus four optional Fine-tune ones; Useful area and spend (`areas` in `data/useful.json`); Curious themes, feel, how deep. Only the For fun answers are saved.
- **Name** (done): Otium, Latin for free time spent well. An iPhone screen-time blocker shares it; no trademark check done.
- Saved data keeps the `hobby_atlas_state_v2` key. The repository is still `hobby-atlas`; renaming it is optional and undecided, and would probably break the old website link.

### Why (from the 23 Dec 2026 discussion)
- Some useful things are skills, not hobbies: Charlie would like to learn them, but they fit badly in a hobby list. A hobby is something you would do even if you did not need to.
- Interests already made the app more than a hobby catalog. The aim is one place for free time: useful, fun or out of interest.

## Daily-Life Skills
- A **"Daily-life skill" label** (`"dailyLife": true`) on hobbies; it also puts them in the Useful section. Interests stay separate.
- One-tap button on Explore, badge on cards and hobby pages, and a Match Quiz question ("Yes" ranks skills higher, hides nothing).
- **What counts**: you would use it in ordinary life without setting out to do the hobby (typing, cooking, first aid count; chess does not). Keep it strict.
- **Decided** (Charlie, 21 Dec 2026): party tricks such as bottle flipping do not count. The label is for skills that are useful in daily life, and they are not.
- New skill entries need Charlie's approval like any other new hobby.
- **23 Dec 2026**: ten more labelled (walking, home workouts, mobility, dog training, houseplants, repair café fixing, thrift shopping, hosting dinner parties, personal style, knowledge vaults), 70 in total.
- **23 Dec 2026**: PC Building unlabelled at Charlie's request (it stays in For fun), 69 in total.

## Session log

### 24 Dec 2026: sixth review
- **Search**: a child’s age is read and horror topics are left out of those searches; “donegal” and “naps” are no longer “corrected” into other words; “broke my leg” no longer means “no money”. Busy hands in front of the TV, study breaks, desk jobs, scrolling, games off a screen, youth groups, quiet instruments, a broken phone, grandchildren, a Friday night alone and county names now find fitting things. Money worries list three Useful skills.
- **Home Cooking**: the first step picks a dinner, and the second covers hand washing, raw meat and pan fires.
- **Quiz**: the results button now says “Start another quiz”, since it also leads to the Useful and Curious quizzes.
- **Links**: 170 sampled, none missing; the failures were bot blocks and Open Library refusing this machine.
- **Not done**: a seated or accessibility field (passed on 20 Dec 2026); real phone and screen reader still untried.

### 24 Dec 2026: fifth review
- **Search**: about 40 everyday phrases now find fitting things (getting out of the house, bad knees, little brother, date night, party games, sleepover, long train journey, late at night, moving out, writing a book, learning Japanese). “no wifi” and “sleepover” are no longer “corrected” into other words. Wheelchair, blind, deaf, autistic, pregnant and similar now say the app does not record this, instead of showing unrelated hobbies.
- **Fixes**: the quiz match badge no longer cuts off the kind name on cards; For fun and Useful say they are loading; a link to something missing says so.
- **Pick for Me**: easy, cheap, well-known hobbies come up far more often; all can still come up.
- **Text**: 11 showy descriptions made plain; food safety note on stock making and fire note on perfume making.
- **Links**: all 5,741 non-Reddit links checked: none is missing (no 404 or 410). 3,905 loaded; the rest were rate limited or blocked scripts (1,643), or did not answer from this machine (mostly Open Library, as before).
- **Not done**: a real seated or accessibility field (Charlie passed on it on 20 Dec 2026); real phone and screen reader still untried.

### 24 Dec 2026: fourth review
- **Search**: ordinary English words are no longer “corrected” into other words (“mates” became “maths”, “wont” became “want”); a word list in `js/common-words.js` covers them. Wet weekends, weekends, being tired or angry, no screens, the seaside, self defence, Halloween, birthdays, small talk, flat bikes and cars, leaking taps and “I can’t draw” now find fitting hobbies. Coffee is no longer offered for stress or to children. Anxiety shows the help lines.
- **Phone**: the hobby page’s pinned header is shorter; Back closes the filter panel where the browser supports it (not tried on a real phone).

### 24 Dec 2026: third review
- **Search**: 100 or so ordinary words are no longer “corrected” into other words (“boring” became “boxing”, “present” became “prevent”). Gifts, small homes, gardening with no garden, summer, Christmas, being retired or ill, holidays, moving town, couples, job hunting and weekends are understood; “near me” and ages are no longer searched as words.
- **Fixes**: My Bench rows on a phone put price and button under the name; the “Sort by my quiz” button has enough contrast; “Skip to matches” appears only once something is answered.
- **Code**: search moved from `js/engine.js` to `js/search.js`.
- **Not done**: a search for “wheelchair” still finds nothing, because no hobby records whether it can be done seated (needs a new data field, checked per hobby).

### 24 Dec 2026: polish from a 1–10 review
- **Search**: ordinary phrases (“cooking for beginners”, “i am shy”, “drawing dogs”, “less time on my phone”) find the obvious thing; when nothing has every word the closest are shown and said to be so.
- **Plain English**: text in 904 of the hobbies rewritten shorter and less salesy by Claude Haiku workers. A script refused any lost or added number; changes to safety and legal sentences were read one by one, and the original stays where the meaning moved.
- **New visitors**: For fun starts with 12 easy hobbies.
- **Coming back**: Home has “This week, try…” with an optional calendar reminder. No streaks and no new saved data.
- **Fixes**: the quiz tab no longer looks selected, the location box closes once a place is found, no text is under 12px, fonts are self-hosted.
- **Code**: `js/main.js` split into modules.

### 24 Dec 2026: fixes from a second review
Charlie asked for every problem found by testing the live site to be fixed.
- **Search**: “not”, “no”, “without” and “I hate” rule things out; company, age, amounts of money, sleep, evenings, winter, money-making and Irish (Gaeilge) are understood; everyday words are no longer “corrected” into other words. Depression, loneliness and crisis searches show the Samaritans and Childline numbers.
- **Prices**: cards show the real starting cost, with “+ monthly” where there is an unavoidable fee, instead of a band based on the lowest figure. Cost filters say “Starts under €30”.
- **Plain English**: 52 descriptions with very long sentences rewritten; app and brand names dropped from most hobby names (old names still searchable).
- **Quiz**: picks that share reasons now each add something of their own.
- **Find Nearby**: a second map server is asked if the first has not answered in 4 seconds.

### 24 Dec 2026: fixes from a 1–10 review
Charlie asked for every weak point in a review of the live site to be fixed (this approved the four sports and the exam page).
- **Search**: a sentence is read for what it asks (free, cheap, outside, at home, with friends, relaxing, creative, get fit, easy, quiet); leftover words are still searched.
- **Added**: Football (Soccer), Gaelic Football, Hurling, Camogie, and the Useful skill Coping with Exam Stress. Their links load and video channels were checked; pages and videos were not read or watched through. Prices are estimates.
- **Plain English**: about 1,700 edits to taglines, summaries, first steps, milestones and next steps, written by Gemini and Claude and filtered by a script that rejects changed numbers and lost safety labels. Only samples and flagged edits were read by hand.
- **Quiz**: the three at-home questions (space, noise, mess) moved to Fine-tune, so it is 6–8 questions. For fun cards say “Good/Great quiz match” instead of a percentage.
- **Less clutter, phones**: “Stop any time” chip removed (still in Filters), “No monthly fees” shows once a budget is typed; bigger buttons on touch screens; My Bench text wraps.

### 23 Dec 2026: free-time app and checks
Run with Claude subagents only (Charlie's choice). Commits `06f881c`, `6a9eeb7`.

**Charlie chose**: build the free-time app, browser-test the newest features, verify the one-pass data, recheck weak links. Five skills are Useful only; a Useful page is a checklist plus guides; all seven new entries approved.

**Done**
- Built For fun / Useful / Curious (`js/views/useful.js`, `data/useful.json`): 77 checklists (570 items), 39 guide links on the seven new entries.
- Tags: 37 hobbies corrected. Pairs: 19 rewritten, 8 removed. Shopping: 7 duplicate items merged.
- Links: 8 of 31 weak ones replaced.
- Browser check: three bugs fixed (above).

**Choices made during the build**
- A Useful-only skill always opens its checklist, with a "My notes & sessions" button if you saved it (Charlie, 23 Dec 2026).
- Useful-only hobbies still appear in search, labelled Useful.
- Ticks are saved as `usefulDone` in the existing state key and included in backups.

**Not checked**
- Checklists: lawn mower and petrol handling, woodworking, strength and Krav Maga (including the self-defence wording), knife handling, hillwalking, the two-hour fridge limit, lead-free solder, the recovery position and fitting a plug fuse.
- Driving: theory test age (15), pass mark and certificate length confirmed on theorytest.ie. Permit age, EDT, the 6-month wait and N plates rest on search summaries. No permit fee given (official pages disagree).
- New guide links: the advanced driving course is a paid UK one, the advanced food link is a 2011 FSAI report; rsa.ie, safefood.net and garda.ie blocked checks so are not linked.
- Pairs: gold panning and balloon radio rules not confirmed.
- Shopping prices: most not checked. Spot checks suggest respirators, pressure canners, Raspberry Pi and the 3D printer are listed low.

### 23 Dec 2026: checklist, cost and browser checks
- Useful checklists: the legal, first aid, food safety and water claims were checked against official pages or search summaries; no changes needed. Permit age, EDT, the 6-month wait and N plates still rest on search summaries (citizensinformation and rsa.ie block automated reads); the 12-session EDT count was not confirmed. Practical technique steps (tools, knife, strength, Krav Maga wording) were not source-checked.
- Startup costs: five raised (above). `sw.js` cache is `v74`.
- Browser (Firefox): Match Quiz through to results, Find Nearby with live OpenStreetMap results around Letterkenny, offline reload and a service worker update all worked.
- Weak links: not rechecked again (already done the same day).
- Later the same day (Charlie): quiz mood question added; Parametric CAD Modeling made free. `sw.js` cache is `v75`.
- Later still (Charlie): Useful and Curious got their own short quizzes. `sw.js` cache is `v76`.
- Quiz pass (Charlie: improve as seen fit): single-choice questions advance on tap; the daily-life question was dropped (For fun is nine questions); ties go to well-known hobbies; Useful shows up to 12 skills mixed across areas; Curious mixes themes. `sw.js` cache is `v77`.
- Search and updates: everyday words (bike, gym, lifting, jog) now find the right hobbies; reloads always fetch the current site and an open tab says when it has been updated. `sw.js` cache is `v78`.
- Gap found, needs approval: no Gaelic games (hurling, camogie, Gaelic football); "GAA" finds nothing.

### 23 Dec 2026: casual interests and a simpler quiz
- Added the **Easy & Everyday** theme (12 topics, listed first): animals, how things are made, restoration videos, street food, travel, films and TV, new music, football, Formula 1, games, fun facts, comedy. Every link was fetched; All About Birds and HowStuffWorks answer scripts with a bot check. Videos and podcasts were not watched or listened to.
- For fun quiz: five plain questions, the rest optional. Well-known hobbies get a small score lift and hard-to-start niche ones a small penalty. `sw.js` cache is `v79`.

### 23 Dec 2026: open-ended improvement run
Charlie asked to keep making everything better while away. Claude subagents, merged and checked by Claude.

**Done**
- **Home** screen as the first screen, with one search over all three sections; a somewhat faster first load; calmer **My Bench** with **Share my list**; installable icons and shortcuts.
- **For fun** and hobby pages: less chrome on phones, plainer words, **Stay safe** box, typo-tolerant search, Share.
- **Useful**: areas, carry on, progress and notes; 77 checklist items reworded and three added (stroke and heart attack signs, carrying knives, claiming back tax).
- **Curious**: one-pick chooser, grouped picks, queue; 43 picks added and 15 dead or hijacked addresses replaced.
- **Quiz**: plain reasons, near-misses, wildcard, shareable results, fairer ranking (`js/quiz-rank.js`).
- **First-visit walkthrough**: Back and Forward move through the app, one **Save** replaces Shortlist, Follow, Curious and Queue, plainer button names, saved topics show on My Bench and Home. Then: **Save** on skill pages, one row per thing on My Bench, clearer “tried it before” and “did it today” buttons, visible input borders, dark-mode checkboxes, and a switch for the single-key shortcuts.
- **Checks**: a bug hunt (two tabs overwriting each other, undo after import, long quiz links) and an accessibility pass (keyboard, screen-reader names, contrast, targets, large text).
- **Data**: about 525 fixes to hobby facts, safety warnings, jargon and quiz tags; shopping lists got missing safety kit and 11 starting costs rose to match; guide links repaired on 26 hobbies.
- **Safety**: the practical steps in Useful checked against official or recognised sources; 30 lines and two hobby notes corrected (rice times, starting fluid, stoves in tents, gas smell, mower refuelling and more). Then all 215 For fun hobbies tagged `#safety`: dangerous or illegal advice fixed (leaded solder, raw cured meat as a first project, capacitor discharging, fire spinning near dry grass, bows for hunting and more), “Stay safe” and Irish legal notes added where missing. Some points rest only on search summaries or non-Irish sources.
- **Second walkthrough** (a teenager on a phone, rural, little money): Home search answers whole sentences, and the daily ideas fit an ordinary evening.
- **Quiz persona test** (29 made-up people): at-home answers no longer offer pubs, halls or churches; company and “gently” answers fit better; the Useful quiz no longer ends empty. Still weak: some obscure picks under “Surprise me”, the mood answer can outweigh chosen areas, the wildcard can clash with the mood or need a car.
- **Second bug hunt**: eight fixes (cursor jumping while typing, blank My Bench, junk link values, two-tab Hidden list and others).
- **Prices**: starter prices for about 40 hobbies updated from Irish and EU shops (instruments, respirators, heat press and more). A few rest only on search results.

**Not checked**
- Most shopping prices (about 40 hobbies’ were looked up) and much For fun technique wording against outside sources.
