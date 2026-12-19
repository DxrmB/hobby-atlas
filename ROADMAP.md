# Hobby Atlas Roadmap

Living plan for **Hobby Atlas**.

## Current Direction
- **Improve before adding**: No new hobbies in `data/hobbies.json` until the existing ones are finished. Interests can be added any time.
- **A finished hobby**: its page shows all of its data, and it links to at least one **proper beginner guide** (see below). Its advice has been fact-checked.
- **Link standard**: every hobby needs a beginner guide backed by reputation in that hobby's community: a recognised person (a well-known teacher, maker or competitor) or organisation (a federation or established club). Check that the reputation is real and the link works. Reddit and Wikipedia can be extras but do not count.
- **Off-app documentation**: detailed tutorials live in curated **Guides & Links**; the app holds concise specs, gear, first steps and personal **Rating & Notes**.
- **Lean, uncluttered UI**: no heavy trackers (projects, gear inventory, session timer). Legacy JSON backups still import via `sanitizeState()`.
- **Location-based discovery**: nearby venues via OpenStreetMap Overpass + Nominatim and map links, no API keys, local-only storage.

## Current Snapshot
- **Explore** (`data/hobbies.json`): 942 hobbies across 8 domains. 139 have `location` metadata. 536 link only to Reddit or Wikipedia.
- **Interests** (`data/interests.json`): 64 topics across 6 themes, 296 starter picks.
- **Directory** (`data/directory.json`): 866 entries, all linked to Explore; used only by `make audit`.

## Next Milestones
In order:
1. **Daily-life skills** (below): draft the list for Charlie to check, then build the label, button and quiz question.
2. **Finish hobbies one domain at a time**, starting with the one Charlie cares about most: add a guide that meets the link standard, fact-check the advice, starting with hobbies Charlie would actually try. Once a domain is done, make `scripts/validate_catalog.py` enforce it.
3. **Expand `location` metadata** for remaining venue, park and club hobbies.
4. **Find Nearby polish**: search radius (10 / 25 / 50 km), km / mi.
5. **Link health check** every so often; remove dead links.
6. **More interests**, with specific starter links cross-linked to hobbies.

## Planned Feature: Daily-Life Skills
- A **"Daily-life skill" label and filter on hobbies**, not a third category. Interests stay separate.
- It must be **very noticeable and easy to filter**: a one-tap button on Explore (not buried in the filter drawer) and a visible badge on cards and hobby pages.
- **In the Match Quiz**: ask "Do you want your hobby to be practical in daily life?"
- **What counts**: you would use it in ordinary life without setting out to do the hobby (typing, cooking, first aid count; chess does not). Party tricks such as bottle flipping: still to be decided.
- Label existing hobbies first (e.g. touch typing). Small new skill entries (e.g. bottle flipping) are an exception to the pause on new hobbies.
