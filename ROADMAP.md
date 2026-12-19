# Hobby Atlas Roadmap

Living plan for **Hobby Atlas**.

## Current Direction
- **Improve before adding**: No new hobbies in `data/hobbies.json` until the existing ones are finished. Interests can be added any time.
- **A finished hobby**: its page shows all of its data, and it links to at least one **proper beginner guide** (see below). Where bad advice could hurt someone (food safety, water, heights, flying), it has been fact-checked.
- **Link standard**: every hobby needs a beginner guide backed by reputation in that hobby's community: a recognised person (a well-known teacher, maker or competitor) or organisation (a federation or established club). Check that the reputation is real and the link works. Reddit and Wikipedia can be extras but do not count.
- **Interest source standard**: at least 8 reputable sources per interest (12 for the 15 deeper ones), at least one of them a directory or reading list that leads to more (`"hub": true`). Wikipedia and Reddit are extras and do not count. No guide text in the app.
- **Off-app documentation**: detailed tutorials live in curated **Guides & Links**; the app holds concise specs, gear, first steps and personal **Rating & Notes**.
- **Lean, uncluttered UI**: no heavy trackers (projects, gear inventory, session timer). Legacy JSON backups still import via `sanitizeState()`.
- **Location-based discovery**: nearby venues via OpenStreetMap Overpass + Nominatim and map links, no API keys, local-only storage.

## Current Snapshot
- **Explore** (`data/hobbies.json`): 945 hobbies across 8 domains. 139 have `location` metadata. 378 link only to Reddit or Wikipedia. 40 are labelled Daily-life skill.
- **Interests** (`data/interests.json`): 64 topics across 6 themes, 608 starter picks: 572 sources (200 of them books) plus 36 Wikipedia or Reddit extras.

## Next Milestones
In order:
1. **Finish hobbies one domain at a time**, starting with the one Charlie cares about most: add a guide that meets the link standard, fact-check risky advice. Once a domain is done, make `scripts/validate_catalog.py` enforce it.
   - Food, Home & Practical: done (123 of 123), and enforced by `make validate`.
   - Physical & Dexterity: done (153 of 153), and enforced by `make validate`.
   - Next domain: not chosen yet.
2. **Expand `location` metadata** for remaining venue, park and club hobbies.
3. **Find Nearby polish**: search radius (10 / 25 / 50 km), km / mi.
4. **Link health check** every so often; remove dead links (last run 19 Dec 2026; Reddit blocks automated checks).
5. **More interests**, with specific starter links cross-linked to hobbies.

## Daily-Life Skills
- A **"Daily-life skill" label** (`"dailyLife": true`) on hobbies, not a third category. Interests stay separate.
- One-tap button on Explore, badge on cards and hobby pages, and a Match Quiz question ("Yes" ranks skills higher, hides nothing).
- **What counts**: you would use it in ordinary life without setting out to do the hobby (typing, cooking, first aid count; chess does not). Keep it strict.
- **To decide**: party tricks such as bottle flipping (unlabelled and unadded for now).
- Small new skill entries are an exception to the pause on new hobbies.
