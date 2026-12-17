#!/usr/bin/env python3
"""Validate data/hobbies.json schema, IDs, URLs, and related-hobby graph."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "hobbies.json"

VALID_DOMAINS = {
    "Logic, Math & Computing",
    "Puzzles & Games",
    "Physical & Dexterity",
    "Outdoors & Nature",
    "Science, Observation & Learning",
    "Making, Fixing & Craft",
    "Visual, Audio & Expression",
    "Food, Home & Practical",
}
VALID_SETTINGS = {"on-screen", "indoors", "outdoors", "hybrid"}
VALID_SOCIAL = {"solo", "either", "group"}
VALID_COSTS = {"free", "low", "moderate", "high"}
VALID_COMMIT = {"zero", "light", "ongoing"}
VALID_LEVELS = {"low", "medium", "high"}
VALID_CEILINGS = {"casual", "deep", "infinite"}

def main():
    items = json.loads(DATA.read_text(encoding="utf-8"))
    errors = []
    ids = [h.get("id") for h in items]
    if len(ids) != len(set(ids)):
        errors.append("Duplicate IDs found")
    id_set = set(ids)

    for i, h in enumerate(items):
        hid = h.get("id", f"index-{i}")
        if h.get("domain") not in VALID_DOMAINS:
            errors.append(f"{hid}: invalid domain {h.get('domain')}")
        if h.get("setting") not in VALID_SETTINGS:
            errors.append(f"{hid}: invalid setting")
        if h.get("social") not in VALID_SOCIAL:
            errors.append(f"{hid}: invalid social")
        if h.get("cost") not in VALID_COSTS:
            errors.append(f"{hid}: invalid cost")
        if h.get("commitment") not in VALID_COMMIT:
            errors.append(f"{hid}: invalid commitment")
        if h.get("energy") not in VALID_LEVELS:
            errors.append(f"{hid}: invalid energy")
        if h.get("mentalLoad") not in VALID_LEVELS:
            errors.append(f"{hid}: invalid mentalLoad")
        if h.get("skillCeiling") not in VALID_CEILINGS:
            errors.append(f"{hid}: invalid skillCeiling")
        if not isinstance(h.get("firstTenMinutes"), list) or len(h["firstTenMinutes"]) < 2:
            errors.append(f"{hid}: needs at least 2 firstTenMinutes steps")
        for r in h.get("related", []):
            if r not in id_set:
                errors.append(f"{hid}: broken related ID '{r}'")
        for res in h.get("resources", []):
            if not str(res.get("url", "")).startswith(("http://", "https://")):
                errors.append(f"{hid}: invalid resource URL {res}")

    if errors:
        print("VALIDATION FAILED:")
        for e in errors:
            print(" -", e)
        sys.exit(1)

    print(f"OK: {len(items)} hobbies validated with 0 errors.")

if __name__ == "__main__":
    main()
