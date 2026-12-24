#!/usr/bin/env python3
"""Validate data/hobbies.json schema, IDs, URLs, and related-hobby graph."""
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "hobbies.json"
INTERESTS_DATA = ROOT / "data" / "interests.json"
PAIRS_DATA = ROOT / "data" / "pairs.json"
SHOPPING_DATA = ROOT / "data" / "shopping.json"
USEFUL_DATA = ROOT / "data" / "useful.json"
ALLOWED_TAGS_FILE = ROOT / "scripts" / "allowed_tags.json"
ICONS_JS = ROOT / "js" / "icons.js"
OWN_ITEMS_FILE = ROOT / "data" / "own_items.json"
VALID_YIELDS = {"wear", "eat", "display", "give", "skill"}

VALID_DOMAINS = {
    "Logic, Math & Computing",
    "Puzzles & Games",
    "Sport & Fitness",
    "Dance & Circus",
    "Outdoors & Nature",
    "Science",
    "History, Language & Collecting",
    "Making, Fixing & Craft",
    "Art, Photo & Writing",
    "Music & Performance",
    "Watching & Reading",
    "Food & Drink",
    "Home, Garden & Pets",
}
# Every hobby in these domains needs one of these subdomains; keep in step with SUBDOMAINS in js/utils.js.
SUBDOMAINS = {
    "Puzzles & Games": ["Logic & Word Puzzles", "Board, Card & Tile", "Video Games", "Roleplay & Social"],
    "Sport & Fitness": ["Ball, Racket & Team Sports", "Fitness & Movement", "Martial Arts & Combat", "Wheels, Water & Endurance", "Target Sports"],
    "Dance & Circus": ["Dance", "Skill Toys & Circus"],
    "Outdoors & Nature": ["Exploring & Places", "Wildlife & Nature Watching", "Gardening & Conservation", "Animals Outdoors", "Fishing, Foraging & Searching", "Walking & Camping", "Water, Snow & Mountain", "Flying & Remote Control"],
    "Science": ["Experiments & Tech", "Sky & Weather"],
    "History, Language & Collecting": ["History & Heritage", "Language & Words", "Learning & Trivia", "Collecting & Spotting"],
    "Making, Fixing & Craft": ["Sculpture, Print & Decor", "Textiles & Fibre", "Paper & Books", "Wood, Metal, Stone & Jewellery", "Electronics & Tech", "Repair & Restoration", "Models & Miniatures"],
    "Art, Photo & Writing": ["Art & Design", "Photo & Film", "Writing"],
    "Music & Performance": ["Music", "Performance"],
    "Watching & Reading": ["Going to See Things", "Reading, Watching & Listening", "Collecting Media & Art"],
    "Food & Drink": ["Cooking & Baking", "Fermenting & Preserving", "Drinks & Tasting"],
    "Home, Garden & Pets": ["Hosting & Community", "Plants & Growing", "Animals & Pets", "Home & Life Skills", "Scent, Soap & Self-care"],
}
# Every hobby has a beginner guide and all three guide levels; Reddit and Wikipedia do not count.
GUIDE_COMPLETE_DOMAINS = VALID_DOMAINS
THREE_LEVEL_DOMAINS = VALID_DOMAINS
GUIDE_LEVELS = ("start", "further", "advanced")
RESOURCE_LEVELS = GUIDE_LEVELS + ("tool",)
NOT_A_GUIDE = re.compile(r"^https?://([a-z0-9-]+\.)*(reddit|wikipedia)\.(com|org)/", re.I)
EUR_RANGE_RE = re.compile(r"^€([\d,]+)(?:–([\d,]+)\+?)?$")
VALID_SETTINGS = {"on-screen", "indoors", "outdoors", "hybrid"}
VALID_SOCIAL = {"solo", "either", "group"}
VALID_COSTS = {"free", "low", "moderate", "high"}
VALID_SETUP = {"quick", "prep", "heavy"}
VALID_SESSION = {"flexible", "short", "block", "half-day", "full-day"}
VALID_LEARNING_CURVE = {"easy", "moderate", "steep"}
VALID_COMMIT = {"zero", "light", "ongoing"}
VALID_LEVELS = {"low", "medium", "high"}
# What it is like to do at home; the quiz asks about each.
VALID_TRAITS = {"noise": {"quiet", "some", "loud"}, "mess": {"clean", "some", "messy"}, "space": {"small", "room", "big"}}
VALID_CEILINGS = {"casual", "deep", "infinite"}
VALID_WEATHER = {"all-weather", "fair-weather", "seasonal"}
# Hobbies required to carry an Ireland-fact-checked ageLegal note (B4).
AGE_LEGAL_REQUIRED_IDS = {
    # Alcohol
    "cocktail-making", "whisky-tasting", "wine-tasting", "food-and-wine-pairing",
    "craft-beer-tasting", "homebrewing", "wine-making", "mead-making", "cider-making",
    # Firearms & airsoft
    "target-shooting", "clay-shooting", "game-hunting", "airsoft",
    # Vehicles & aviation
    "track-days", "motorcycle-touring", "trail-motorcycling", "karting", "skydiving",
    # Round-two additions
    "model-rocketry", "lockpicking-locksport", "stick-insect-keeping",
}
VALID_INTEREST_CADENCES = {"timeless", "news-driven"}
VALID_INTEREST_FORMATS = {"podcast", "documentary", "video-essay", "book", "essay", "article", "film", "newsletter", "live-feed", "community", "oral-history"}
INTEREST_MULTI_HOST_EXEMPT = {"youtube.com", "openlibrary.org", "gutenberg.org"}

def load_valid_icons() -> set[str]:
    if not ICONS_JS.exists():
        return set()
    src = ICONS_JS.read_text(encoding="utf-8")
    match = re.search(r"export const ICONS\s*=\s*\{([\s\S]*?)\n\};", src)
    if not match:
        return set()
    return set(re.findall(r'^\s*["\']([a-z0-9-]+)["\']\s*:', match.group(1), flags=re.MULTILINE))

def parse_eur_range(value: str) -> tuple[int, int] | None:
    m = EUR_RANGE_RE.fullmatch(value.strip())
    if not m:
        return None
    lo = int(m.group(1).replace(",", ""))
    hi = int(m.group(2).replace(",", "")) if m.group(2) else lo
    return lo, hi

def derive_cost_tier(s_min: int, s_max: int, m_min: int, m_max: int) -> str:
    if s_min == 0 and s_max == 0 and m_min == 0 and m_max == 0:
        return "free"
    base = max(s_min, m_min)
    if base < 30:
        return "low"
    if base < 150:
        return "moderate"
    return "high"

def check_result_fields(h: dict, own_ids: set) -> list[str]:
    """needs (nothing-to-buy filter), yields (end result) and onTheGo."""
    errors = []
    yields = h.get("yields")
    if not isinstance(yields, list) or len(yields) != len(set(map(str, yields))) or not all(y in VALID_YIELDS for y in yields):
        errors.append(f"yields must be a list of unique values from {sorted(VALID_YIELDS)} (got {yields!r})")
    if "onTheGo" in h and h["onTheGo"] is not True:
        errors.append("onTheGo must be true or omitted")
    if "needs" not in h:
        errors.append("missing needs (null if something has to be bought)")
        return errors
    needs = h["needs"]
    if needs is None:
        return errors
    if not isinstance(needs, list) or not all(isinstance(r, list) and r and all(x in own_ids for x in r) for r in needs):
        errors.append("needs must be null or a list of non-empty lists of ids from data/own_items.json")
        return errors
    cb = h.get("costBreakdown") or {}
    if cb.get("monthlyEurMin"):
        errors.append("needs must be null when there is an unavoidable monthly cost")
    if not needs and cb.get("startupEurMin"):
        errors.append("needs cannot be empty when there is a startup cost")
    return errors


def validate_pairs(pairs, hobby_ids: set) -> list[str]:
    """data/pairs.json: {hobbyId: [{"id": partnerId, "idea": sentence}]}, one or two per hobby."""
    if not isinstance(pairs, dict):
        return ["data/pairs.json must be an object keyed by hobby ID"]
    errors = []
    seen_ideas = set()
    for hid, entries in pairs.items():
        if hid not in hobby_ids:
            errors.append(f"pairs {hid}: unknown hobby ID")
        if not isinstance(entries, list) or not 1 <= len(entries) <= 2:
            errors.append(f"pairs {hid}: needs a list of one or two pairs")
            continue
        partners = set()
        for entry in entries:
            if not isinstance(entry, dict) or set(entry) != {"id", "idea"}:
                errors.append(f"pairs {hid}: each pair needs exactly 'id' and 'idea'")
                continue
            other, idea = entry["id"], entry["idea"]
            if other == hid:
                errors.append(f"pairs {hid}: cannot pair with itself")
            elif not isinstance(other, str) or other not in hobby_ids:
                errors.append(f"pairs {hid}: broken partner ID {other!r}")
            elif other in partners:
                errors.append(f"pairs {hid}: duplicate partner '{other}'")
            else:
                partners.add(other)
            if not isinstance(idea, str) or idea != idea.strip() or not 30 <= len(idea) <= 200 or not idea.endswith("."):
                errors.append(f"pairs {hid}: idea must be a sentence of 30 to 200 characters ending in '.'")
            elif idea in seen_ideas:
                errors.append(f"pairs {hid}: idea repeats another hobby's sentence")
            else:
                seen_ideas.add(idea)
    return errors

def validate_shopping(shopping, hobbies: list) -> list[str]:
    """data/shopping.json: {"items": {id: label}, "hobbies": {hobbyId: [{"item": id, "eur": price}]}}.

    Every hobby has a list; it is empty exactly when startupEurMin is 0, and its
    prices add up to about that figure (within 10%, or €2).
    """
    if not isinstance(shopping, dict) or set(shopping) != {"items", "hobbies"} \
            or not all(isinstance(v, dict) for v in shopping.values()):
        return ["data/shopping.json needs exactly the objects 'items' and 'hobbies'"]
    errors = []
    items, lists = shopping["items"], shopping["hobbies"]
    labels = set()
    for iid, label in items.items():
        if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", iid):
            errors.append(f"shopping item {iid}: ID must be kebab-case")
        if not isinstance(label, str) or not label.strip():
            errors.append(f"shopping item {iid}: needs a label")
        elif label in labels:
            errors.append(f"shopping item {iid}: label '{label}' is used by another ID")
        else:
            labels.add(label)
    starts = {h.get("id"): (h.get("costBreakdown") or {}).get("startupEurMin") for h in hobbies}
    for hid in lists:
        if hid not in starts:
            errors.append(f"shopping {hid}: unknown hobby ID")
    used = set()
    for hid, start in starts.items():
        entries = lists.get(hid)
        if not isinstance(entries, list):
            errors.append(f"shopping {hid}: needs a list (empty if nothing must be bought)")
            continue
        seen, total, bad = set(), 0, False
        for entry in entries:
            if not isinstance(entry, dict) or set(entry) != {"item", "eur"}:
                errors.append(f"shopping {hid}: each entry needs exactly 'item' and 'eur'")
                bad = True
                continue
            iid, eur = entry["item"], entry["eur"]
            if not isinstance(iid, str) or iid not in items:
                errors.append(f"shopping {hid}: unknown item {iid!r}")
            elif iid in seen:
                errors.append(f"shopping {hid}: item '{iid}' listed twice")
            else:
                seen.add(iid)
            if type(eur) is not int or eur <= 0:
                errors.append(f"shopping {hid}: eur must be a positive integer (got {eur!r})")
                bad = True
            else:
                total += eur
        used |= seen
        if bad or type(start) is not int:
            continue
        if start == 0 and entries:
            errors.append(f"shopping {hid}: startupEurMin is 0, so the list must be empty")
        elif start and abs(total - start) > max(2, start * 0.1):
            errors.append(f"shopping {hid}: items add up to €{total}, startupEurMin is €{start}")
    errors.extend(f"shopping item {iid}: not used by any hobby" for iid in items if iid not in used)
    return errors

USEFUL_ENTRY_IDS = {
    "driving", "home-cleaning", "online-safety", "study-skills",
    "job-applications", "bills-and-tax", "food-shopping-meal-planning", "exam-stress",
}


def validate_useful(doc, hobbies: list, valid_icons: set) -> list[str]:
    """data/useful.json: {"only": [hobbyId], "checklists": {hobbyId: [{"id", "text"}]}, "entries": [...]}.

    Daily-life hobbies and the entries make up the Useful section; "only" hobbies appear nowhere else.
    """
    if not (isinstance(doc, dict) and isinstance(doc.get("only"), list)
            and isinstance(doc.get("checklists"), dict) and isinstance(doc.get("entries"), list)):
        return ["data/useful.json needs an only list, a checklists object and an entries list"]
    errors = []
    kebab = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
    hobby_ids = {h.get("id") for h in hobbies}
    daily = {h.get("id") for h in hobbies if h.get("dailyLife") is True}

    def text(value) -> bool:
        return isinstance(value, str) and bool(value.strip())

    def check_checklist(owner, items):
        if not isinstance(items, list):
            errors.append(f"useful {owner}: checklist must be a list")
            return
        seen = set()
        for item in items:
            if not isinstance(item, dict) or not text(item.get("text")) or not kebab.match(str(item.get("id"))):
                errors.append(f"useful {owner}: checklist items need a kebab-case id and text")
            elif item["id"] in seen:
                errors.append(f"useful {owner}: duplicate checklist id '{item['id']}'")
            else:
                seen.add(item["id"])

    for hid in doc["only"]:
        if hid not in daily:
            errors.append(f"useful only: '{hid}' is not a dailyLife hobby")
    for hid, items in doc["checklists"].items():
        if hid not in daily:
            errors.append(f"useful checklists: '{hid}' is not a dailyLife hobby")
        check_checklist(hid, items)
    for hid in sorted(daily):
        items = doc["checklists"].get(hid)
        if not isinstance(items, list) or not 4 <= len(items) <= 10:
            errors.append(f"useful {hid}: needs a checklist of 4-10 items")

    useful_ids = daily | {e.get("id") for e in doc["entries"] if isinstance(e, dict)}
    areas = doc.get("areas")
    if not isinstance(areas, dict):
        errors.append("useful areas: must map each quiz area to a list of ids")
    else:
        placed = [i for ids in areas.values() for i in ids]
        for i in sorted(useful_ids - set(placed), key=str):
            errors.append(f"useful areas: '{i}' is in no area")
        for i in sorted(set(placed) - useful_ids, key=str):
            errors.append(f"useful areas: '{i}' is not in the Useful section")
        for i in sorted({i for i in placed if placed.count(i) > 1}):
            errors.append(f"useful areas: '{i}' is in more than one area")

    seen_ids = set()
    for i, entry in enumerate(doc["entries"]):
        if not isinstance(entry, dict):
            errors.append(f"useful entry {i}: must be an object")
            continue
        eid = entry.get("id", f"index-{i}")
        if not kebab.match(str(eid)):
            errors.append(f"useful {eid}: id must be kebab-case")
        if eid in hobby_ids or eid in seen_ids:
            errors.append(f"useful {eid}: id is already used")
        seen_ids.add(eid)
        for key in ("name", "tagline", "summary"):
            if not text(entry.get(key)):
                errors.append(f"useful {eid}: missing {key}")
        if valid_icons and entry.get("icon") not in valid_icons:
            errors.append(f"useful {eid}: unknown icon {entry.get('icon')!r}")
        checklist = entry.get("checklist", [])
        check_checklist(eid, checklist)
        if isinstance(checklist, list) and not 4 <= len(checklist) <= 10:
            errors.append(f"useful {eid}: needs a checklist of 4-10 items")
        resources = entry.get("resources")
        resources = resources if isinstance(resources, list) else []
        for r in resources:
            url = str(r.get("url", "")) if isinstance(r, dict) else ""
            parsed = urlparse(url)
            if not isinstance(r, dict) or not text(r.get("label")) or parsed.scheme not in ("http", "https") or not parsed.netloc:
                errors.append(f"useful {eid}: resources need a label and an http(s) URL")
            elif r.get("level") not in RESOURCE_LEVELS:
                errors.append(f"useful {eid}: invalid resource level {r.get('level')!r}")
        if not any(isinstance(r, dict) and r.get("level") == "start" and not NOT_A_GUIDE.match(str(r.get("url", ""))) for r in resources):
            errors.append(f"useful {eid}: needs at least one start guide")
        if "ageLegal" in entry and not (isinstance(entry["ageLegal"], dict) and text(entry["ageLegal"].get("note"))):
            errors.append(f"useful {eid}: ageLegal needs a note")
    for eid in sorted(USEFUL_ENTRY_IDS - {str(i) for i in seen_ids}):
        errors.append(f"useful: missing entry '{eid}'")
    return errors


def main():
    items = json.loads(DATA.read_text(encoding="utf-8"))
    allowed_tags = set()
    errors = []
    if ALLOWED_TAGS_FILE.exists():
        raw_allowed = json.loads(ALLOWED_TAGS_FILE.read_text(encoding="utf-8"))
        if not isinstance(raw_allowed, list) or not all(isinstance(t, str) and t.strip() for t in raw_allowed):
            errors.append("scripts/allowed_tags.json must be a list of non-empty strings")
        elif len(raw_allowed) != len(set(raw_allowed)):
            errors.append("scripts/allowed_tags.json contains duplicate tags")
        else:
            allowed_tags = set(raw_allowed)
    else:
        errors.append("Missing scripts/allowed_tags.json")
    valid_icons = load_valid_icons()
    if ICONS_JS.exists() and not valid_icons:
        errors.append("Could not parse icon keys from js/icons.js")
    own_items = json.loads(OWN_ITEMS_FILE.read_text(encoding="utf-8"))
    own_ids = {it.get("id") for it in own_items}
    if len(own_ids) != len(own_items) or not all(it.get("id") and it.get("label") for it in own_items):
        errors.append("data/own_items.json entries need a unique id and a label")
    ids = [h.get("id") for h in items]
    if len(ids) != len(set(ids)):
        errors.append("Duplicate IDs found")
    id_set = set(ids)

    for i, h in enumerate(items):
        hid = h.get("id", f"index-{i}")
        if h.get("domain") not in VALID_DOMAINS:
            errors.append(f"{hid}: invalid domain {h.get('domain')}")
        groups = SUBDOMAINS.get(h.get("domain"))
        if (h.get("subdomain") not in groups) if groups else ("subdomain" in h):
            errors.append(f"{hid}: invalid subdomain {h.get('subdomain')}")
        if "icon" in h:
            icon_val = h.get("icon")
            if not isinstance(icon_val, str) or not icon_val.strip():
                errors.append(f"{hid}: icon must be a non-empty string")
            elif valid_icons and icon_val not in valid_icons:
                errors.append(f"{hid}: unknown icon '{icon_val}' (not in js/icons.js ICONS)")
        if h.get("setting") not in VALID_SETTINGS:
            errors.append(f"{hid}: invalid setting")
        if h.get("social") not in VALID_SOCIAL:
            errors.append(f"{hid}: invalid social")
        if h.get("cost") not in VALID_COSTS:
            errors.append(f"{hid}: invalid cost")
        if h.get("setup") not in VALID_SETUP:
            errors.append(f"{hid}: invalid setup {h.get('setup')}")
        if h.get("session") not in VALID_SESSION:
            errors.append(f"{hid}: invalid session {h.get('session')}")
        if h.get("learningCurve") not in VALID_LEARNING_CURVE:
            errors.append(f"{hid}: invalid learningCurve {h.get('learningCurve')}")
        if "setupMinutes" in h or "sessionMinutes" in h:
            errors.append(f"{hid}: legacy setupMinutes/sessionMinutes field found")
        if h.get("commitment") not in VALID_COMMIT:
            errors.append(f"{hid}: invalid commitment")
        if h.get("energy") not in VALID_LEVELS:
            errors.append(f"{hid}: invalid energy")
        if h.get("mentalLoad") not in VALID_LEVELS:
            errors.append(f"{hid}: invalid mentalLoad")
        for trait, values in VALID_TRAITS.items():
            if h.get(trait) not in values:
                errors.append(f"{hid}: invalid {trait}")
        if h.get("skillCeiling") not in VALID_CEILINGS:
            errors.append(f"{hid}: invalid skillCeiling")
        if not isinstance(h.get("firstTenMinutes"), list) or len(h["firstTenMinutes"]) < 2:
            errors.append(f"{hid}: needs at least 2 firstTenMinutes steps")
        tags = h.get("tags")
        if not isinstance(tags, list) or len(tags) < 2 or not all(isinstance(t, str) and t.strip() for t in tags):
            errors.append(f"{hid}: needs at least 2 non-empty string tags")
        else:
            if len(tags) != len(set(tags)):
                errors.append(f"{hid}: duplicate tags found")
            if allowed_tags:
                bad_tags = [t for t in tags if t not in allowed_tags]
                if bad_tags:
                    errors.append(f"{hid}: tag(s) outside allowed_tags.json: {', '.join(bad_tags)}")
        if len(h.get("related", [])) != len(set(h.get("related", []))):
            errors.append(f"{hid}: duplicate related IDs")
        for r in h.get("related", []):
            if r == hid:
                errors.append(f"{hid}: self-referencing related ID")
            if r not in id_set:
                errors.append(f"{hid}: broken related ID '{r}'")
        seen_urls = set()
        for res in h.get("resources", []):
            u = str(res.get("url", ""))
            if not u.startswith(("http://", "https://")):
                errors.append(f"{hid}: invalid resource URL {res}")
            if u in seen_urls:
                errors.append(f"{hid}: duplicate resource URL '{u}'")
            seen_urls.add(u)
            if "level" in res:
                if res["level"] not in RESOURCE_LEVELS:
                    errors.append(f"{hid}: invalid resource level {res['level']!r}")
                if NOT_A_GUIDE.match(u):
                    errors.append(f"{hid}: Reddit and Wikipedia links cannot have a level: '{u}'")
            elif not NOT_A_GUIDE.match(u):
                errors.append(f"{hid}: non-Reddit/Wikipedia resource needs a level ({', '.join(RESOURCE_LEVELS)}): '{u}'")
        if h.get("domain") in THREE_LEVEL_DOMAINS:
            missing = [lv for lv in GUIDE_LEVELS if not any(r.get("level") == lv for r in h.get("resources", []))]
            if missing:
                errors.append(f"{hid}: missing guide level(s): {', '.join(missing)}")
        if h.get("domain") in GUIDE_COMPLETE_DOMAINS and all(
            NOT_A_GUIDE.match(str(res.get("url", ""))) for res in h.get("resources", [])
        ):
            errors.append(f"{hid}: {h['domain']} hobbies need a beginner guide")
        if "dailyLife" in h and h["dailyLife"] is not True:
            errors.append(f"{hid}: dailyLife must be true or omitted")
        if "popularity" in h:
            pop = h["popularity"]
            if isinstance(pop, bool) or not isinstance(pop, int) or pop not in (1, 2, 3):
                errors.append(f"{hid}: popularity must be an integer in 1..3 (got {pop!r})")
        if hid in AGE_LEGAL_REQUIRED_IDS and "ageLegal" not in h:
            errors.append(f"{hid}: missing required ageLegal object")
        if "ageLegal" in h:
            al = h["ageLegal"]
            if not isinstance(al, dict):
                errors.append(f"{hid}: ageLegal must be an object")
            else:
                note = al.get("note")
                if not isinstance(note, str) or not note.strip():
                    errors.append(f"{hid}: ageLegal.note must be a non-empty string")
                elif "Ireland" not in note:
                    errors.append(f"{hid}: ageLegal.note must mention 'Ireland'")
                if "minAge" in al:
                    ma = al["minAge"]
                    if isinstance(ma, bool) or not isinstance(ma, int) or ma < 0 or ma > 100:
                        errors.append(f"{hid}: ageLegal.minAge must be an integer between 0 and 100 (got {ma!r})")
        if h.get("setting") in ("outdoors", "hybrid"):
            if h.get("weather") not in VALID_WEATHER:
                errors.append(f"{hid}: outdoor/hybrid hobby needs valid weather (got {h.get('weather')!r})")
            if not isinstance(h.get("needsCar"), bool):
                errors.append(f"{hid}: outdoor/hybrid hobby needs boolean needsCar (got {h.get('needsCar')!r})")
        else:
            if "weather" in h and h["weather"] not in VALID_WEATHER:
                errors.append(f"{hid}: invalid weather {h.get('weather')!r}")
            if "needsCar" in h and not isinstance(h["needsCar"], bool):
                errors.append(f"{hid}: needsCar must be a boolean (got {h.get('needsCar')!r})")
        if "costBreakdown" not in h or not isinstance(h["costBreakdown"], dict):
            errors.append(f"{hid}: missing costBreakdown object")
        else:
            cb = h["costBreakdown"]
            startup_str = str(cb.get("startup", "")).strip()
            monthly_str = str(cb.get("monthly", "")).strip()
            if not startup_str or not monthly_str:
                errors.append(f"{hid}: costBreakdown needs non-empty startup and monthly strings")
            nums = {}
            for key in ("startupEurMin", "startupEurMax", "monthlyEurMin", "monthlyEurMax"):
                val = cb.get(key)
                if isinstance(val, bool) or not isinstance(val, int) or val < 0:
                    errors.append(f"{hid}: costBreakdown.{key} must be a non-negative integer (got {val!r})")
                else:
                    nums[key] = val
            if len(nums) == 4:
                s_min, s_max = nums["startupEurMin"], nums["startupEurMax"]
                m_min, m_max = nums["monthlyEurMin"], nums["monthlyEurMax"]
                if s_max < s_min:
                    errors.append(f"{hid}: costBreakdown.startupEurMax ({s_max}) < startupEurMin ({s_min})")
                if m_max < m_min:
                    errors.append(f"{hid}: costBreakdown.monthlyEurMax ({m_max}) < monthlyEurMin ({m_min})")
                parsed_startup = parse_eur_range(startup_str)
                if parsed_startup is not None and parsed_startup != (s_min, s_max):
                    errors.append(f"{hid}: costBreakdown startup '{startup_str}' does not match ({s_min}, {s_max})")
                parsed_monthly = parse_eur_range(monthly_str)
                if parsed_monthly is not None and parsed_monthly != (m_min, m_max):
                    errors.append(f"{hid}: costBreakdown monthly '{monthly_str}' does not match ({m_min}, {m_max})")
                expected_cost = derive_cost_tier(s_min, s_max, m_min, m_max)
                if h.get("cost") != expected_cost:
                    errors.append(
                        f"{hid}: cost '{h.get('cost')}' does not match derived tier '{expected_cost}' "
                        f"(startup {s_min}–{s_max}, monthly {m_min}–{m_max})"
                    )
        errors.extend(f"{hid}: {msg}" for msg in check_result_fields(h, own_ids))
        if "gear" in h:
            errors.append(f"{hid}: legacy gear field found (use gearTiers.starter)")
        if "gearTiers" not in h or not isinstance(h["gearTiers"], dict):
            errors.append(f"{hid}: missing gearTiers object")
        else:
            gt = h["gearTiers"]
            for key in ("skipOrBorrow", "starter", "upgrade"):
                if key in gt and (not isinstance(gt[key], list) or not all(isinstance(x, str) and x.strip() for x in gt[key])):
                    errors.append(f"{hid}: gearTiers.{key} must be a list of non-empty strings")
            if not isinstance(gt.get("starter"), list) or len(gt["starter"]) < 1:
                errors.append(f"{hid}: gearTiers.starter must be a non-empty list of strings")
        if "typicalWeek" in h and (not isinstance(h["typicalWeek"], str) or not h["typicalWeek"].strip()):
            errors.append(f"{hid}: typicalWeek must be a non-empty string")
        if "firstMilestone" in h and (not isinstance(h["firstMilestone"], str) or not h["firstMilestone"].strip()):
            errors.append(f"{hid}: firstMilestone must be a non-empty string")
        if "nextSteps" in h and (not isinstance(h["nextSteps"], list) or len(h["nextSteps"]) < 1 or not all(isinstance(x, str) and x.strip() for x in h["nextSteps"])):
            errors.append(f"{hid}: nextSteps must be a non-empty list of strings")
        if "location" in h:
            loc = h["location"]
            if not isinstance(loc, dict):
                errors.append(f"{hid}: location must be an object")
            else:
                kind = loc.get("kind")
                if kind not in ("venue", "shop"):
                    errors.append(f"{hid}: location.kind must be 'venue' or 'shop' (got {kind!r})")
                if not isinstance(loc.get("required"), bool):
                    errors.append(f"{hid}: location.required must be a boolean")
                elif kind == "shop" and loc["required"] is True:
                    errors.append(f"{hid}: location.kind 'shop' cannot have required=true")
                if not isinstance(loc.get("venue"), str) or not loc.get("venue").strip():
                    errors.append(f"{hid}: location.venue must be a non-empty string")
                if not isinstance(loc.get("search"), str) or not loc.get("search").strip():
                    errors.append(f"{hid}: location.search must be a non-empty string")
                osm_tags = loc.get("osmTags", [])
                tag_re = re.compile(r"^[a-z0-9_:]+=[a-z0-9_:*-]+$", re.I)
                if not isinstance(osm_tags, list) or not all(isinstance(t, str) and tag_re.match(t) for t in osm_tags):
                    errors.append(f"{hid}: location.osmTags must be a list of key=value OSM tags")
                else:
                    if loc.get("required") is True and not osm_tags:
                        errors.append(f"{hid}: location.required=true needs at least one osmTags value")
                    if kind == "shop":
                        if not osm_tags:
                            errors.append(f"{hid}: location.kind 'shop' needs at least one shop=* osmTags value")
                        bad_shop = [t for t in osm_tags if not t.startswith("shop=")]
                        if bad_shop:
                            errors.append(f"{hid}: location.kind 'shop' cannot include non-shop osmTags: {bad_shop}")
                    elif kind == "venue":
                        bad_venue = [t for t in osm_tags if t.startswith("shop=")]
                        if bad_venue:
                            errors.append(f"{hid}: location.kind 'venue' cannot include shop=* osmTags (move to location.supplies): {bad_venue}")
                if "supplies" in loc:
                    if kind != "venue":
                        errors.append(f"{hid}: location.supplies is only valid when location.kind is 'venue'")
                    sup = loc["supplies"]
                    if not isinstance(sup, dict):
                        errors.append(f"{hid}: location.supplies must be an object")
                    else:
                        if not isinstance(sup.get("label"), str) or not sup.get("label").strip():
                            errors.append(f"{hid}: location.supplies.label must be a non-empty string")
                        if not isinstance(sup.get("search"), str) or not sup.get("search").strip():
                            errors.append(f"{hid}: location.supplies.search must be a non-empty string")
                        sup_tags = sup.get("osmTags")
                        if not isinstance(sup_tags, list) or not sup_tags or not all(isinstance(t, str) and tag_re.match(t) for t in sup_tags):
                            errors.append(f"{hid}: location.supplies.osmTags must be a non-empty list of key=value OSM tags")
                        else:
                            bad_sup = [t for t in sup_tags if not t.startswith("shop=")]
                            if bad_sup:
                                errors.append(f"{hid}: location.supplies.osmTags must contain only shop=* tags: {bad_sup}")

    interests_count = 0
    if INTERESTS_DATA.exists():
        int_doc = json.loads(INTERESTS_DATA.read_text(encoding="utf-8"))
        themes = int_doc.get("themes", [])
        interests = int_doc.get("interests", [])
        interests_count = len(interests)
        theme_ids = {t.get("id") for t in themes}
        if len(theme_ids) != len(themes):
            errors.append("Duplicate interest theme IDs found")
        int_ids = [it.get("id") for it in interests]
        if len(int_ids) != len(set(int_ids)):
            errors.append("Duplicate interest IDs found")
        int_id_set = set(int_ids)

        for idx, it in enumerate(interests):
            iid = it.get("id", f"interest-{idx}")
            if it.get("theme") not in theme_ids:
                errors.append(f"interest {iid}: invalid theme {it.get('theme')}")
            if it.get("cadence") not in VALID_INTEREST_CADENCES:
                errors.append(f"interest {iid}: invalid cadence {it.get('cadence')}")
            if not isinstance(it.get("rabbitHoles"), list) or len(it["rabbitHoles"]) < 2:
                errors.append(f"interest {iid}: needs at least 2 rabbitHoles")
            for fmt in it.get("formats", []):
                if fmt not in VALID_INTEREST_FORMATS:
                    errors.append(f"interest {iid}: invalid format '{fmt}'")
            picks = it.get("starterPicks", [])
            solid = [p for p in picks if not re.search(r"wikipedia\.org|reddit\.com", str(p.get("url", "")))]
            if len(solid) < 8:
                errors.append(f"interest {iid}: needs at least 8 starterPicks outside Wikipedia/Reddit")
            if not any(p.get("hub") is True for p in solid):
                errors.append(f"interest {iid}: needs a starterPick with \"hub\": true (leads to more sources)")
            seen_hosts: dict[str, str] = {}
            for pick in solid:
                url = str(pick.get("url", ""))
                host = (urlparse(url).hostname or "").lower()
                if host.startswith("www."):
                    host = host[4:]
                if not host:
                    continue
                if host in INTEREST_MULTI_HOST_EXEMPT or any(host.endswith("." + e) for e in INTEREST_MULTI_HOST_EXEMPT):
                    continue
                if host in seen_hosts:
                    errors.append(
                        f"interest {iid}: duplicate starterPick hostname '{host}' ({seen_hosts[host]} and {url})"
                    )
                else:
                    seen_hosts[host] = url
            for pick in it.get("starterPicks", []):
                if pick.get("format") not in VALID_INTEREST_FORMATS:
                    errors.append(f"interest {iid}: invalid starterPick format '{pick.get('format')}'")
                if not str(pick.get("url", "")).startswith(("http://", "https://")):
                    errors.append(f"interest {iid}: invalid starterPick URL {pick.get('url')}")
            if len(it.get("relatedInterests", [])) != len(set(it.get("relatedInterests", []))):
                errors.append(f"interest {iid}: duplicate relatedInterests IDs")
            for rel in it.get("relatedInterests", []):
                if rel == iid:
                    errors.append(f"interest {iid}: self-referencing relatedInterests ID")
                if rel not in int_id_set:
                    errors.append(f"interest {iid}: broken relatedInterests ID '{rel}'")
            if len(it.get("relatedHobbies", [])) != len(set(it.get("relatedHobbies", []))):
                errors.append(f"interest {iid}: duplicate relatedHobbies IDs")
            for hid_ref in it.get("relatedHobbies", []):
                if hid_ref not in id_set:
                    errors.append(f"interest {iid}: broken relatedHobbies ID '{hid_ref}'")

    if PAIRS_DATA.exists():
        errors += validate_pairs(json.loads(PAIRS_DATA.read_text(encoding="utf-8")), id_set)
    else:
        errors.append("Missing data/pairs.json")

    if SHOPPING_DATA.exists():
        errors += validate_shopping(json.loads(SHOPPING_DATA.read_text(encoding="utf-8")), items)
    else:
        errors.append("Missing data/shopping.json")

    if USEFUL_DATA.exists():
        errors += validate_useful(json.loads(USEFUL_DATA.read_text(encoding="utf-8")), items, valid_icons)
    else:
        errors.append("Missing data/useful.json")

    if errors:
        print("VALIDATION FAILED:")
        for e in errors:
            print(" -", e)
        sys.exit(1)

    extra = f" and {interests_count} interests" if interests_count else ""
    print(f"OK: {len(items)} hobbies{extra} validated with 0 errors.")

if __name__ == "__main__":
    main()
