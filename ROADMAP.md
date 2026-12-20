# Hobby Atlas Roadmap

Living plan for **Hobby Atlas**.

## Current Direction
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

## Current Snapshot
- **Explore** (`data/hobbies.json`): 950 hobbies across 8 domains. 476 have `location` metadata. None link only to Reddit or Wikipedia. 60 are labelled Daily-life skill. 950 have all three guide levels (8 domains finished).
- **Interests** (`data/interests.json`): 64 topics across 6 themes, 608 starter picks: 572 sources (200 of them books) plus 36 Wikipedia or Reddit extras.

## Next Milestones
In order:
1. **Finish hobbies one domain at a time** (all eight **done**, 20 Dec 2026): meet the strict guide standard, fact-check risky advice. Once a domain is done, make `scripts/validate_catalog.py` enforce it.
   - Food, Home & Practical: **done** (20 Dec 2026), all 125 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: several Advanced links are a certification body or competition home page; hair braiding's is a magazine feature.
   - Physical & Dexterity: **done** (20 Dec 2026), all 153 have all three levels (enforced by `make validate`) and risky advice was checked. Links resolve and video titles and channels were confirmed; videos were not watched. Weakest picks: some Advanced links are a rulebook, syllabus, records page or leaderboard rather than footage (e.g. acrobatics, adult ballet, breathwork, massage, VR), and a few videos are fan uploads (belly dance, square dancing).
   - Logic, Math & Computing: **done** (20 Dec 2026), all 41 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: a few Advanced links are a showcase, tournament or archive home page (e.g. forecasting, data visualisation, hacking).
   - Puzzles & Games: **done** (20 Dec 2026), all 58 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: some Advanced links are a federation, awards or championship page rather than a showcase, and BoardGameGeek and Liquipedia block automated checks.
   - Science, Observation & Learning: **done** (20 Dec 2026), all 86 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: some Advanced links are a conference, society or collection home page, and Wikipedia editing's is a 2006 conference talk.
   - Outdoors & Nature: **done** (20 Dec 2026), all 141 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: urban exploration's starting links are an event page and a directory, coaster riding's are a hobby blog and a club joining page, and some Advanced links are a society or gallery home page.
   - Making, Fixing & Craft: **done** (20 Dec 2026), all 165 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: several Start or Advanced links sit behind bot checks so were not opened by script (e.g. leather, glass and printmaking shops and museum essays), a few Advanced links are a gallery, press feature or magazine article rather than a master's own work (e.g. miniature food, scrapbooking), and the pinball and scale-model database links block automated checks.
   - Visual, Audio & Expression: **done** (20 Dec 2026), all 181 have all three levels (enforced by `make validate`) and risky advice was checked. Links were checked to load; pages were not all read end to end. Weakest picks: several Advanced links are a gallery, archive, exhibition or press feature rather than an expert's own work (e.g. street-art hunting, poster collecting, instant photography), some sites block automated checks (Blender, RateYourMusic, StoryGraph, MyFigureCollection, Smithsonian Open Access), and two community hubs that stopped answering (Mural Routes, Pan On The Net) were dropped.
   - **Decided**: a hobby page shows Start here / Go further / Advanced headings, with Reddit or Wikipedia under Also (set per link with `level` in `data/hobbies.json`). Interests keep their source standard only.
2. **Expand `location` metadata**: **done** (20 Dec 2026). All 690 hobbies that are not on-screen and had no metadata were reviewed; 337 got venue entries, the rest have no venue worth searching for. Every OSM tag was checked on taginfo (at least 500 uses; Gemini reviewed the first 150, the rest was reviewed by Claude when its quota ran out), and older entries whose tags matched almost nothing (makerspace, BJJ, caving and similar) were repaired. Not yet checked against live Overpass results.
3. **Find Nearby polish**: **done** (20 Dec 2026): search radius (10 / 25 / 50 km) and km / mi, both remembered in `localStorage`. Checked by tests only, not looked at in a browser yet.
4. **Link health check** every so often; remove dead links. Last run 20 Dec 2026 over all 5,038 non-Reddit, non-Wikipedia links in hobbies and interests: no 404 or 410 pages; 4,818 load, 40 sit behind bot checks (403, 429, 401), and 180 could not be reached from the test machine (174 Open Library book pages, the whole site refused connections; also amentsoc.org, gardenmothscheme.org.uk and three REI pages). Re-run those 180 from another network. Reddit blocks automated checks.
5. **More interests**, with specific starter links cross-linked to hobbies.

## Daily-Life Skills
- A **"Daily-life skill" label** (`"dailyLife": true`) on hobbies, not a third category. Interests stay separate.
- One-tap button on Explore, badge on cards and hobby pages, and a Match Quiz question ("Yes" ranks skills higher, hides nothing).
- **What counts**: you would use it in ordinary life without setting out to do the hobby (typing, cooking, first aid count; chess does not). Keep it strict.
- **To decide**: party tricks such as bottle flipping (unlabelled and unadded for now).
- New skill entries need Charlie's approval like any other new hobby.
