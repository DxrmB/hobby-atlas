# Hobby Atlas Roadmap

Living plan for **Hobby Atlas**.

## Current Direction (Updated)
- **Pause adding new hobbies**: Freeze `data/hobbies.json` at **950** existing hobbies while improving documentation quality, link depth, and real-world usability.
- **Off-app documentation, light in-app notes**: Keep hobby pages lightweight and beginner-friendly. Detailed tutorials and manuals live off-app in curated **Guides & Links**, while the app holds concise specs, a collapsible quick-start peek, and personal **Rating & Notes**.
- **Lean, uncluttered UI**: Removed dead/bloated trackers (`Directory` UI panel, `Projects & Milestones` CRUD, `Gear Inventory & Budget` CRUD, floating `Session Timer`, `Beyond Day One` walkthroughs, `Saved Filter Views`, `Popular Tags` wall, `Streak-Free Mode` toggle, and custom session quantity/unit fields). Legacy JSON backups still import cleanly via `sanitizeState()`.
- **Location-based discovery**: Help users find real nearby venues (climbing walls, bouldering gyms, archery ranges, pottery studios, courts, dojos, etc.) using OpenStreetMap Overpass API + Nominatim + external Google Maps / OpenStreetMap links, with zero API keys and local-only storage.

## Current Snapshot
- **Explore catalog** (`data/hobbies.json`): **950** hobbies across 8 domains (**140** with structured `location` metadata; **40** freshly upgraded with verified authoritative federation/guide links — **571** hobbies still rely on Wikipedia/Reddit links only and are next up for documentation enrichment).
- **Directory reference map** (`data/directory.json`): **866** entries (**866 / 866 linked via `atlasId` — 100.0%**). Kept on disk for `make audit`; removed from UI and standalone bundle.
- **Interests** (`data/interests.json`): **64** curated passive topics across 6 themes (296 multi-format starter picks).

## Next Milestones (No New Hobbies)
1. **Replace remaining Wikipedia/Reddit-only links** in `data/hobbies.json` (571 remaining) with verified, authoritative off-app beginner guides, federations, and free reference libraries — working domain by domain.
2. **Expand `location` metadata** across the remaining real-world venue, park, club, and community-space hobbies in `data/hobbies.json`, and refine OSM tags where venues are sparse.
3. **Polish Find Nearby UX**: add configurable search radius (10 km / 25 km / 50 km) if helpful, and optional distance units (km / mi).
4. **Periodic link health audit**: verify existing external URLs remain live (200 OK) and remove dead/disambig links.
5. **Deepen Interests starter picks**: keep starter links specific and cross-linked to the existing 950 hobbies.
