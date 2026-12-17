# Hobby Atlas

Fast, local-first web app for discovering, triaging, and testing **200 curated hobbies**—zero accounts, zero paywalls, zero build step, and 100% offline-capable.

Photos are from Wikimedia Commons; see `credits.html` for authors and licences.

## Run Locally
```bash
python3 -m http.server 8000
```
Open `http://localhost:8000` (or open `hobby-atlas-standalone.html` directly).

## Validate & Bundle
```bash
python3 scripts/validate_catalog.py
python3 scripts/build_standalone.py
```

## Deploy to GitHub Pages
1. Push this repo to GitHub (`main` branch).
2. Open **Settings → Pages → Build and deployment**.
3. Set Source to **Deploy from a branch** (`main`, `/ (root)`), then Save.
