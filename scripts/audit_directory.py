#!/usr/bin/env python3
"""Audit Directory-to-Explore coverage and flag likely duplicate/overlap entries."""
import argparse
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HOBBIES_PATH = ROOT / "data" / "hobbies.json"
DIRECTORY_PATH = ROOT / "data" / "directory.json"
INTERESTS_PATH = ROOT / "data" / "interests.json"


def norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def compute_audit():
    hobbies = json.loads(HOBBIES_PATH.read_text(encoding="utf-8"))
    directory = json.loads(DIRECTORY_PATH.read_text(encoding="utf-8"))
    interests_doc = json.loads(INTERESTS_PATH.read_text(encoding="utf-8")) if INTERESTS_PATH.exists() else {"interests": []}

    hobby_ids = {h["id"] for h in hobbies}
    hobby_norms = [(h["id"], h["name"], norm(h["name"])) for h in hobbies]
    cat_names = {c["id"]: c["name"] for c in directory["categories"]}

    dir_hobbies = directory["hobbies"]
    linked = [d for d in dir_hobbies if d.get("atlasId") in hobby_ids]
    broken_links = [d for d in dir_hobbies if d.get("atlasId") and d.get("atlasId") not in hobby_ids]
    unlinked = [d for d in dir_hobbies if not d.get("atlasId")]

    exact_matches = []
    partial_matches = []
    for d in unlinked:
        dn = norm(d["name"])
        exact = [h for h in hobby_norms if h[2] == dn]
        if exact:
            exact_matches.append({"directory": d["name"], "cat": d["cat"], "atlasId": exact[0][0], "hobby": exact[0][1]})
            continue
        if len(dn) >= 5:
            partial = [h for h in hobby_norms if f" {dn} " in f" {h[2]} " or f" {h[2]} " in f" {dn} "]
            if partial:
                partial_matches.append({
                    "directory": d["name"],
                    "cat": d["cat"],
                    "candidates": [{"id": h[0], "name": h[1]} for h in partial[:3]],
                })

    cat_totals = Counter(d["cat"] for d in dir_hobbies)
    cat_linked = Counter(d["cat"] for d in linked)
    categories = []
    for c in directory["categories"]:
        cid = c["id"]
        total = cat_totals[cid]
        done = cat_linked[cid]
        pct = round((done / total) * 100, 1) if total else 0.0
        categories.append({
            "id": cid,
            "name": cat_names.get(cid, cid),
            "linked": done,
            "total": total,
            "remaining": total - done,
            "coveragePct": pct,
        })

    return {
        "exploreCount": len(hobbies),
        "directoryCount": len(dir_hobbies),
        "interestsCount": len(interests_doc.get("interests", [])),
        "linkedCount": len(linked),
        "unlinkedCount": len(unlinked),
        "brokenLinks": broken_links,
        "coveragePct": round((len(linked) / len(dir_hobbies)) * 100, 1) if dir_hobbies else 0.0,
        "exactMatchCandidates": exact_matches,
        "partialMatchCandidates": partial_matches,
        "unlinkedWithTip": sum(1 for d in unlinked if d.get("tip")),
        "unlinkedWithSubs": sum(1 for d in unlinked if d.get("subs")),
        "categories": sorted(categories, key=lambda x: (-x["remaining"], x["name"])),
    }


def main():
    parser = argparse.ArgumentParser(description="Audit Directory -> Explore coverage.")
    parser.add_argument("--json", action="store_true", help="Print full report as JSON")
    parser.add_argument("--limit", type=int, default=20, help="Max overlap candidates to display in text mode")
    args = parser.parse_args()

    report = compute_audit()
    if args.json:
        print(json.dumps(report, indent=2))
        return

    print(f"Explore hobbies:   {report['exploreCount']}")
    print(f"Directory entries: {report['directoryCount']}")
    print(f"Interests topics:  {report['interestsCount']}")
    print(f"Linked via atlasId:{report['linkedCount']:>4} / {report['directoryCount']} ({report['coveragePct']}%)")
    print(f"Unlinked remaining:{report['unlinkedCount']:>4} (with tip: {report['unlinkedWithTip']}, with subs: {report['unlinkedWithSubs']})")
    if report["brokenLinks"]:
        print(f"BROKEN atlasId links: {len(report['brokenLinks'])}")
        for b in report["brokenLinks"]:
            print(f"  - {b['name']} -> {b['atlasId']}")

    print("\nCoverage by Directory category:")
    for c in report["categories"]:
        print(f"  {c['name']:<26} {c['linked']:>3}/{c['total']:<3} ({c['coveragePct']:>5.1f}%)  remaining: {c['remaining']}")

    exact = report["exactMatchCandidates"]
    partial = report["partialMatchCandidates"]
    print(f"\nExact unlinked name matches:   {len(exact)}")
    for item in exact[: args.limit]:
        print(f"  - {item['directory']} == {item['hobby']} ({item['atlasId']})")

    print(f"Partial unlinked name matches: {len(partial)}")
    for item in partial[: args.limit]:
        cands = ", ".join(f"{c['name']} [{c['id']}]" for c in item["candidates"])
        print(f"  - {item['directory']} -> {cands}")
    if len(partial) > args.limit:
        print(f"  ... ({len(partial) - args.limit} more; use --limit or --json to see all)")


if __name__ == "__main__":
    main()
