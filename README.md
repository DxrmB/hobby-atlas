# Otium

Something to do with your free time. (Formerly Hobby Atlas.)

Local-first catalog of **949 active hobbies** across 13 domains (twelve of them split into subdomains) and **76 passive interests** across 7 themes — focused on helping you discover hobbies, jump to curated **off-app guides**, jot down **quick personal notes**, and **find nearby venues** for location-based activities. Zero accounts and offline-capable.

> **Current focus**: New hobbies are added **only when specifically approved** while we keep improving the existing ones, which now all have guide links at three levels (Start here, Go further, Advanced). All thirteen domains meet the standard: **Logic, Math & Computing** (38), **Puzzles & Games** (59), **Sport & Fitness** (107), **Dance & Circus** (46), **Outdoors & Nature** (134), **Science** (26), **History, Language & Collecting** (47), **Making, Fixing & Craft** (170), **Art, Photo & Writing** (82), **Music & Performance** (76), **Watching & Reading** (25), **Food & Drink** (68), **Home, Garden & Pets** (71) (see [ROADMAP.md](ROADMAP.md)).

## Features
- **Three sections**: **For fun** (944 hobbies), **Useful** (76 practical skills: the 69 labelled Daily-life skill plus 7 Useful-only ones: driving, cleaning, online safety, study skills, CVs and interviews, bills and tax, food shopping and meal planning) and **Curious** (the 76 interests). First Aid, Personal Budgeting, Laundry & Clothes Care, Home Haircutting and Everyday Negotiation are Useful only. A Useful page is a tick-off checklist with a few guides; ticks are saved on the device.
- **Quizzes**: For fun asks what sounds good, which areas and kinds, place, money, people and time, then follow-ups that depend on those answers (space, noise and mess at home; effort for active picks), with four optional fine-tuning questions. Every hobby is tagged for noise, mess and space. Useful asks four questions and Curious five.
- **Subdomains**: picking a domain on Explore shows a second row of chips (for example Art & Writing → Art & Design, Photo & Film, Writing), and each hobby page names its subdomain. Logic & Code has none.
- **Explore**: Word-start search (name and tags ranked above summary), live total in the header, focused filter drawer (status, domain, budget, **venue / location**, **weather**, **getting there**, setting with Indoors/Outdoors including hybrid, setup, session, learning curve, skill ceiling, commitment, energy, mental load, social mode), labelled quick toggles (`Free`, `Flexible session`, `No venue needed`), an **I have €__ to start** box (lowest startup cost on each card and row, monthly fees labelled, `No monthly fees` toggle), curated `popularity` ranking (59 widely known hobbies across all 13 domains) for a varied first screen, **Pick for Me** (split into **From my bench** and **Surprise me (untried)** with an **I'm at home** filter and recent-pick memory), rarity-weighted similarity search (`Find Similar` in the hobby drawer header), pagination, bidirectional interest links, and grid/list layouts (single-column phone cards with drawer-only secondary actions).
- **Pairs well with**: 908 of the 949 hobby pages suggest a second hobby to team up with and say what you would do with both (`data/pairs.json`). Unlike Find Similar it is about combining, not likeness; hobbies without a convincing pair have none.
- **Starter shopping list**: My Bench adds up what to buy to start your shortlisted hobbies, names which hobbies need each item and counts a shared item once, at the highest price given. Prices are estimates built from each hobby's lowest startup cost (`data/shopping.json`); monthly costs are listed apart.
- **Daily-life skills**: 69 hobbies you would use in ordinary life (typing, cooking, first aid) carry a badge on cards and hobby pages, with a one-tap filter button on Explore.
- **Find Nearby (Location-Based)**: **476 hobbies** include structured `location` metadata — **362 venues** (155 required, 207 optional; 95 also list a separate **Where to buy supplies** shop search) and **114 supply shops** shown directly under **Where to buy supplies**. Set a city or use browser geolocation (saved in your browser; searches send it to OpenStreetMap) to search nearby OpenStreetMap venues or shops sorted by distance (within 10, 25 or 50 km, shown in km or miles), with instant Google Maps and OpenStreetMap links.
- **Age / legal notes (Ireland)**: 23 hobbies (17 with a minimum-age badge such as `18+` or `16+`, plus 6 with a `Legal note` badge) carry an optional `ageLegal` note fact-checked for Ireland — covering alcohol, firearms/airsoft, vehicles/aviation, model rocketry, locksport, stick insect keeping, metal detecting, and falconry. Shown on cards, list rows, and hobby pages; nothing is hidden.
- **Weather & getting there**: All 366 outdoor and hybrid hobbies (231 outdoors, 135 hybrid) include `weather` (202 All-weather, 108 Fair-weather, 56 Seasonal) and `needsCar` (232 no car needed, 134 car usually needed), filterable from Explore with active-filter pills and shown on hobby pages.
- **Nothing to buy**: tick what you already own (27 common items) and see only hobbies you can start with that, strictly: every starter item covered and no monthly cost. 337 hobbies can be covered by the list; 11 need nothing at all, 84 open up with just a smartphone. Ticks are saved on the device.
- **What you end up with**: filter by result: a skill (850 hobbies), something to display (262), give or sell (213), eat or drink (82) or wear (38). 58 have none of these.
- **On the go**: 59 hobbies you can do on a bus, on a break or on a trip.
- **Off-App Documentation & Light Notes**: Hobby drawers prioritize external **Guides & Links** (grouped into Start here, Go further, Advanced, Tools & sites, and Also for Reddit/Wikipedia) over long in-app walkthroughs, with cost, gear tiers, typical week, first milestone, next steps, a collapsible quick-start peek, clickable tags (194 controlled tags, with `#safety` on 215 riskier hobbies) and a **Rating & Notes** box. Rating a logged session is optional.
- **Compare**: Select up to 4 hobbies (`⇄`) for side-by-side comparison across cost, venue needs, setup, session length, load, and gear.
- **Match Quiz**: Opens with "What are you in the mood for?" (Useful and Curious each have their own short quiz, not saved); For fun asks five plain one-tap questions (feel, place, money, people, time), with four optional Fine-tune ones (prep, home or venue, how often, areas) from the results. A client-side weighted scorer starts unanswered, gives well-known hobbies a small lift and hard-to-start niche ones a small penalty, applies dealbreaker penalties and rejection feedback, and compares the top 3.
- **My Bench**: Calm overview of your active rotation, shortlisted and tried hobbies, related suggestions, recent sessions, and a gentle 12-week activity strip.
- **Useful**: 76 skills, each a tick-off checklist of what you should be able to do plus a few guides, with progress and search. Ticks are saved on the device.
- **Curious (Interests)**: Passive curiosity browser with 76 topics across 7 themes (led by 12 light Easy & Everyday ones), 709 multi-format starter picks (at least 8 reputable sources per interest, 12 for the deeper ones, each with a “More sources” link), follow/curious/dismiss tracking, notes, bookmarkable **Queue**, and cross-links to active hobbies.
- **Local Data & Backup**: Download or file-import JSON backups. Imports are checked before they replace anything, and Reset asks first.

## Planned
See [ROADMAP.md](ROADMAP.md).
Open work is listed under Open Now there: better links for 23 hobbies and a test on a real phone.

## Run Locally
```bash
make serve   # python3 -m http.server 8000
```
Open `http://localhost:8000`. For a copy that opens without a server, run `make build` and open `hobby-atlas-standalone.html`.

## Validate, Test & Bundle
```bash
make check   # Validate catalogs, build standalone HTML, run tests
```

## Deploy to GitHub Pages
1. Push this repo to GitHub (`main` branch).
2. Open **Settings → Pages → Build and deployment**.
3. Set Source to **Deploy from a branch** (`main`, `/ (root)`), then Save.
