#!/usr/bin/env python3
"""Build data/directory.json from the hobby-finder reference data archive.

Usage: python3 scripts/build_directory.py /path/to/hobby-finder-reference-data

Merges:
  - hobbystack/hobbies.json     866 names with category + startup cost (USD)
  - hobbystack/categories.json  11 categories with descriptions
  - hobbystack/metadata.json    cost stats / tier counts
  - thehobbyrevolution/personas.json  8 Hobby Personas
  - reddit_rhobbies/*.json            subreddit lists (matched by name, A-F only)
  - hobbyfinderai/resources.json      budget tips & YouTube channels (matched by name; skips synthetic counters)
and cross-links entries that already exist in data/hobbies.json.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "directory.json"

CATEGORY_META = {
    # id: (hobbystack category, atlas domain, default setting, accent css var)
    "craft": ("Craft & Making", "Making, Fixing & Craft", "indoors", "--dom-making"),
    "arts": ("Arts & Expression", "Visual, Audio & Expression", "indoors", "--dom-visual"),
    "performance": ("Performance", "Visual, Audio & Expression", "indoors", "--dom-puzzles"),
    "sport": ("Sport & Fitness", "Physical & Dexterity", "hybrid", "--dom-physical"),
    "nature": ("Nature & Outdoors", "Outdoors & Nature", "outdoors", "--dom-outdoors"),
    "food": ("Food & Drink", "Food, Home & Practical", "indoors", "--dom-food"),
    "games": ("Games & Strategy", "Puzzles & Games", "indoors", "--dom-puzzles"),
    "maker": ("Maker & Engineering", "Making, Fixing & Craft", "indoors", "--dom-logic"),
    "science": ("Science & Curiosity", "Science, Observation & Learning", "hybrid", "--dom-science"),
    "collecting": ("Collecting & Appreciation", "Science, Observation & Learning", "indoors", "--dom-food"),
    "wellness": ("Wellness & Mindfulness", "Physical & Dexterity", "indoors", "--dom-physical"),
}

# Editorial mapping: which categories best express each Hobby Persona.
PERSONA_CATEGORIES = {
    "The Artist": ["arts", "craft"],
    "The Curator": ["collecting"],
    "The Dynamo": ["sport"],
    "The Epicurean": ["food", "wellness"],
    "The Free Ranger": ["nature"],
    "The Maker": ["craft", "maker"],
    "The Sage": ["science", "games"],
    "The Storyteller": ["arts", "performance"],
}

TIER_ORDER = ["free", "under_25", "25_to_50", "50_to_100", "100_to_250", "over_250"]
TIER_LABELS = {
    "free": "Free", "under_25": "Under $25", "25_to_50": "$25–50",
    "50_to_100": "$50–100", "100_to_250": "$100–250", "over_250": "$250+",
}


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def main(src: Path):
    hobbystack = load(src / "hobbystack" / "hobbies.json")
    categories = load(src / "hobbystack" / "categories.json")
    metadata = load(src / "hobbystack" / "metadata.json")
    personas = load(src / "thehobbyrevolution" / "personas.json")["personas"]
    reddit = load(src / "reddit_rhobbies" / "master_list_a_to_f.json")["entries"]
    finderai = load(src / "hobbyfinderai" / "resources.json")["resources"]
    atlas = load(ROOT / "data" / "hobbies.json")

    cat_id_by_name = {v[0]: k for k, v in CATEGORY_META.items()}
    assert set(cat_id_by_name) == set(categories), "category set changed upstream"

    atlas_by_norm = {norm(h["name"]): h["id"] for h in atlas}
    subs_by_norm = {norm(e["hobby"]): e["subreddits"] for e in reddit if e.get("subreddits")}
    tips_by_norm = {
        norm(r["hobby"]): {
            "tip": r.get("budget_tip", "").strip(),
            "channels": [c.strip() for c in r.get("youtube_channels", []) if c and c.strip()][:3],
        }
        for r in finderai
        if r.get("hobby")
    }

    seen = set()
    hobbies = []
    for row in hobbystack:
        key = norm(row["name"])
        if key in seen:
            continue
        seen.add(key)
        entry = {
            "name": row["name"],
            "cat": cat_id_by_name[row["category"]],
            "usd": row["startup_cost_usd"],
            "tier": row["cost_tier"],
        }
        if key in subs_by_norm:
            entry["subs"] = subs_by_norm[key][:4]
        if key in tips_by_norm:
            if tips_by_norm[key]["tip"]:
                entry["tip"] = tips_by_norm[key]["tip"]
            if tips_by_norm[key]["channels"]:
                entry["channels"] = tips_by_norm[key]["channels"]
        if key in atlas_by_norm:
            entry["atlasId"] = atlas_by_norm[key]
        hobbies.append(entry)
    hobbies.sort(key=lambda h: h["name"].lower())

    costs = sorted(h["usd"] for h in hobbies)
    n = len(costs)
    median = costs[n // 2] if n % 2 else (costs[n // 2 - 1] + costs[n // 2]) / 2
    tier_counts = {t: sum(1 for h in hobbies if h["tier"] == t) for t in TIER_ORDER}

    out = {
        "source": "Compiled from public hobby directories, December 2026. Prices are approximate startup costs in USD.",
        "stats": {
            "count": n,
            "free": tier_counts["free"],
            "medianUsd": median,
            "meanUsd": round(sum(costs) / n, 2),
            "maxUsd": costs[-1],
            "tierCounts": tier_counts,
            "reportedMedianUsd": metadata.get("reported_median_startup_cost_usd"),
        },
        "tiers": [{"id": t, "label": TIER_LABELS[t]} for t in TIER_ORDER],
        "categories": [
            {
                "id": cid,
                "name": meta[0],
                "domain": meta[1],
                "setting": meta[2],
                "color": f"var({meta[3]})",
                "description": categories[meta[0]]["description"],
                "count": sum(1 for h in hobbies if h["cat"] == cid),
            }
            for cid, meta in CATEGORY_META.items()
        ],
        "personas": [
            {
                "name": p["name"],
                "drive": p["core_drive"],
                "childhood": p["childhood_signal"],
                "counterweight": p["daily_life_counterweight"],
                "gives": p["what_it_provides"],
                "categories": PERSONA_CATEGORIES[p["name"]],
            }
            for p in personas
        ],
        "hobbies": hobbies,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size:,} bytes, {n} hobbies, "
          f"{sum('subs' in h for h in hobbies)} with subreddits, "
          f"{sum('tip' in h for h in hobbies)} with tips, "
          f"{sum('atlasId' in h for h in hobbies)} linked to Atlas entries)")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
