# Otium

Something to do with your free time. (Formerly Hobby Atlas.)

Local-first catalog of **953 active hobbies** across 13 domains (twelve of them split into subdomains) and **76 passive interests** across 7 themes — focused on helping you discover hobbies, jump to curated **off-app guides**, jot down **quick personal notes**, and **find nearby venues** for location-based activities. Zero accounts and offline-capable.

> **Current focus**: New hobbies are added **only when specifically approved** while we keep improving the existing ones, which all have guide links at three levels (Start here, Go further, Advanced). All thirteen domains meet the standard: **Logic, Math & Computing** (38), **Puzzles & Games** (59), **Sport & Fitness** (111), **Dance & Circus** (46), **Outdoors & Nature** (134), **Science** (26), **History, Language & Collecting** (47), **Making, Fixing & Craft** (170), **Art, Photo & Writing** (82), **Music & Performance** (76), **Watching & Reading** (25), **Food & Drink** (68), **Home, Garden & Pets** (71) (see [ROADMAP.md](ROADMAP.md)).

## Features
- **Home**: a bare address opens a short start screen with one search box for all three sections (hobbies, skills and their checklist steps, topics and their picks), three doors (something fun, useful or to be curious about), the quiz, **Carry on** (what you are doing, have saved or part-ticked) and a hobby, skill and topic for today, optionally narrowed by how long you have. The logo brings you back. The search box also answers sentences such as “something to listen to on the bus”, “outside with friends”, “something creative that is cheap”, “bored for the next hour” or “what could I get really good at”. It understands what to leave out (“not outdoors”, “I hate sport but want to get fit”), company, money and age (“with my dad”, “20 euro”, “for a 15 year old”), and also copes with gifts (“present for my mum”), small homes (“quiet hobby for a small flat”), seasons, holidays and job hunting, and shows help lines for searches that sound like someone is struggling. It also handles getting out of the house, sore joints, dates, parties, sleepovers and moving out, and says plainly when asked about a disability that the app does not record it. It reads a child’s age (“my kid is 6”), Irish county and town names, “without annoying the neighbours” and “I broke my leg”, and answers money worries with the budgeting, bills and food-shopping skills.
- **This week, try…**: Home holds one easy, free idea for the week, with “I tried it”, “Not for me” and a downloadable Monday calendar reminder.
- **Three sections**: **For fun** (948 hobbies), **Useful** (77 practical skills: the 69 labelled Daily-life skill plus 8 Useful-only ones: driving, cleaning, online safety, study skills, exam stress, CVs and interviews, bills and tax, food shopping and meal planning) and **Curious** (the 76 interests). First Aid, Personal Budgeting, Laundry & Clothes Care, Home Haircutting and Everyday Negotiation are Useful only.
- **Useful**: browse by area or search; each skill is a tick-off checklist with a few guides and a note. **Carry on** and progress bars show where you left off. **Save** a skill like anything else. Ticks are saved on the device.
- **Curious**: 76 topics across 7 themes (led by 12 light Easy & Everyday ones) with 749 starter picks grouped under Watch, Listen, Read and Join (at least 8 reputable sources per interest, 12 for the deeper ones, each with a “More sources” link). Ask for one thing to watch, hear or read right now, mark picks opened or done, **Save** picks and topics, and cross-link to hobbies.
- **For fun**: a new visitor starts with 12 easy hobbies and a “See all” button. Cards show the real starting cost (such as €0–120 + monthly). Search that forgives typos and understands everyday words, a filter drawer (status, domain, budget, **venue / location**, **weather**, **getting there**, setting, setup, session, learning curve, skill ceiling, commitment, energy, mental load, social mode), quick toggles (`Free`, `No venue needed`, `Daily-life skills`, `Stop anytime`), an **I have €__ to start** box, **Pick for Me** (leans towards easy, cheap, well-known ones), `Find Similar`, and grid or list layouts. An empty result offers the one filter to remove.
- **Subdomains**: picking a domain shows a second row of chips (for example Art & Writing → Art & Design, Photo & Film, Writing). Logic & Code has none.
- **Hobby pages**: a **Stay safe** box where it matters, four quick facts, a **Your first 10 minutes** card, **Guides & Links** (Start here, Go further, Advanced, Tools & sites, and Also for Reddit/Wikipedia), cost, gear tiers, typical week, first milestone, tags, **Rating & Notes** and a **Share** button.
- **Match Quiz**: Useful, Curious and For fun each have a short quiz. Results say why each pick fits, list near-misses apart, add a wildcard and one topic and skill to go with them, and can be shared as a link. Number keys answer on a keyboard.
- **My Bench**: what you are doing, saved hobbies, skills, topics and picks, tried hobbies and part-done checklists (each listed once), recent sessions and a 12-week activity strip. **Share my list** makes a link a friend can add from.
- **Pairs well with**: 941 of the 953 hobby pages suggest a second hobby to team up with and say what you would do with both (`data/pairs.json`).
- **Starter shopping list**: My Bench adds up what to buy to start your saved hobbies, counting shared items once. Prices are rough estimates (`data/shopping.json`); monthly costs are listed apart.
- **Daily-life skills**: 69 hobbies you would use in ordinary life carry a badge, with a one-tap filter.
- **Find Nearby**: **480 hobbies** have `location` metadata — **364 venues** (158 required, 206 optional; 93 also list a **Where to buy supplies** shop search) and **116 supply shops**. Set a city or use browser geolocation (saved in your browser; searches send it to OpenStreetMap), with Google Maps and OpenStreetMap links.
- **Age / legal notes (Ireland)**: 34 hobbies (17 with a minimum-age badge, 17 with a `Legal note` badge) carry an `ageLegal` note checked for Ireland.
- **Weather & getting there**: all 369 outdoor and hybrid hobbies (231 outdoors, 138 hybrid) include `weather` (205 all-weather, 108 fair-weather, 56 seasonal) and `needsCar` (239 no car needed, 130 car usually needed).
- **Nothing to buy**: tick what you already own (27 common items) and see only hobbies you can start with that. 337 hobbies can be covered by the list; 11 need nothing at all, 95 open up with just a smartphone.
- **What you end up with**: a skill (850 hobbies), something to display (262), give or sell (213), eat or drink (82) or wear (38). 58 have none of these.
- **On the go**: 59 hobbies you can do on a bus, on a break or on a trip.
- **Compare**: up to 4 hobbies side by side.
- **Installable and offline**: add it to a home screen (with shortcuts to each section); it keeps working without a connection after one visit.
- **Local Data & Backup**: download or import JSON backups. Imports are checked before they replace anything, and Reset asks first.
- **No third-party fonts**: fonts are served with the site (`fonts/`, SIL Open Font Licence). The only outside requests are the guide links you open and Find Nearby searches.

## Planned
See [ROADMAP.md](ROADMAP.md).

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
