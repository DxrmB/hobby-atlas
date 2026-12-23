import { LEGACY_DOMAINS, domainOfSubdomain } from "./utils.js";
const STORAGE_KEY = "hobby_atlas_state_v2";
const MAX_UNDO = 30;
export const MAX_RECENT_PICKS = 8;
const VALID_VIEWS = new Set(["home", "explore", "useful", "quiz", "bench", "interests"]);
// What a bare address opens: "home" (the Home screen) or "explore" (For fun).
export const DEFAULT_VIEW = "home";
// Any of these in an address means it points at something, so it opens what it
// always did. Other parameters (tracking tags and the like) are ignored.
const DEEP_LINK_PARAMS = [
  "view", "hobby", "useful", "interest", "area", "q", "domain", "sub", "setting", "cost", "budget", "nofees", "loc",
  "weather", "access", "daily", "result", "go", "own", "social", "commitment", "energy", "mentalLoad", "setup",
  "session", "learningCurve", "skillCeiling", "status", "tag", "similar", "sort", "answers",
];
// "Share my list" links: how many hobbies one can carry, and the longest value read.
export const MAX_SHARED_HOBBIES = 24;
const MAX_SHARED_PARAM_LEN = 3000;
const SHARED_ID_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const VALID_SETUP = new Set(["quick", "prep", "heavy"]);
const VALID_SESSION = new Set(["flexible", "short", "block", "half-day", "full-day"]);
const VALID_LEARNING_CURVE = new Set(["easy", "moderate", "steep"]);
const VALID_SKILL_CEILING = new Set(["casual", "deep", "infinite"]);
const VALID_LEVELS = new Set(["low", "medium", "high"]);
const VALID_LOCATION_MODES = new Set(["all", "anywhere", "venue", "has-nearby"]);
const VALID_WEATHER = new Set(["all-weather", "fair-weather", "seasonal"]);
const VALID_ACCESS = new Set(["all", "no-car", "car"]);
const VALID_YIELDS = new Set(["wear", "eat", "display", "give", "skill"]);
// A shared or mistyped link may only set values the filters actually offer.
const URL_FILTER_VALUES = {
  setting: ["on-screen", "indoors", "outdoors", "hybrid"],
  cost: ["free", "low-or-free", "moderate-or-less", "low", "moderate", "high"],
  social: ["solo", "group"],
  commitment: ["zero", "light", "ongoing"],
  energy: ["low", "medium", "high"],
  status: ["remaining", "all-active", "active", "shortlisted", "tried", "untried", "dismissed"],
  sort: ["recommended", "match", "setup", "session", "learning", "cost", "alpha"],
};
const VALID_QUIZ_COST = new Set(["free", "low", "moderate", "high"]);
const VALID_QUIZ_SETTINGS = new Set(["on-screen", "indoors", "outdoors", "hybrid"]);
const VALID_QUIZ_SETUP = new Set(["quick", "prep", "heavy", "any"]);
const VALID_QUIZ_SESSION = new Set(["flexible", "short", "block", "half-day", "full-day", "any"]);
const VALID_QUIZ_VENUE = new Set(["home", "venue", "any"]);
const VALID_QUIZ_COMMITMENT = new Set(["zero", "light", "ongoing", "any"]);
const VALID_QUIZ_VIBE = new Set(["sharp-logic", "chill-unwind", "tactile-hands", "active-body", "any"]);
const VALID_QUIZ_SOCIAL = new Set(["solo", "group", "any"]);
const VALID_QUIZ_TRAITS = {
  space: new Set(["small", "any"]),
  noise: new Set(["quiet", "some", "any"]),
  mess: new Set(["clean", "some", "any"]),
  intensity: new Set(["low", "medium", "high", "any"]),
  challenge: new Set(["easy", "deep", "any"]),
};
const VALID_QUIZ_DAILY = new Set(["yes", "any"]);

const MAX_ID_LEN = 120;
const MAX_LIST_SIZE = 2000;
const MAX_MAP_KEYS = 2000;
const MAX_NOTE_LEN = 10000;
const MAX_SESSION_NOTE_LEN = 2000;
const MAX_CUSTOM_HOBBIES = 200;
const MAX_REMEMBERED_URLS = 1000;
const MAX_URL_LEN = 2000;
const MAX_TAG_LEN = 60;
const MAX_STEPS_LEN = 100;
const VALID_SOCIAL = new Set(["solo", "group", "either"]);
const VALID_COMMITMENT = new Set(["zero", "light", "ongoing"]);
const VALID_RESOURCE_LEVELS = new Set(["start", "further", "advanced", "tool"]);
const VALID_REJECT_REASONS = new Set(["cost", "setup", "session", "vibe", "setting", "none"]);
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isSafeKey(k) {
  return typeof k === "string" && k.length > 0 && !UNSAFE_KEYS.has(k);
}

function isPlainObject(v) {
  return Boolean(v && typeof v === "object" && !Array.isArray(v));
}

function toFiniteNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseValidRating(v) {
  const n = toFiniteNumber(v);
  return n !== null && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

function isValidRejection(v) {
  return isPlainObject(v) && VALID_REJECT_REASONS.has(v.reason);
}

function sanitizeIdList(raw, maxItems = MAX_LIST_SIZE) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const id = item.trim().slice(0, MAX_ID_LEN);
    if (!id || !isSafeKey(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeShortlisted(rawShortlisted, rawPaused) {
  const out = [];
  const seen = new Set();
  for (const src of [rawShortlisted, rawPaused]) {
    if (!Array.isArray(src)) continue;
    for (const item of src) {
      if (typeof item !== "string") continue;
      const id = item.trim().slice(0, MAX_ID_LEN);
      if (!id || !isSafeKey(id) || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
      if (out.length >= MAX_LIST_SIZE) return out;
    }
  }
  return out;
}

function sanitizeStringArray(raw, maxLen, maxItems) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const s = item.trim().slice(0, maxLen);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeHttpUrl(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LEN || !/^https?:\/\//i.test(trimmed)) return "";
  return trimmed;
}

// Lists of picks opened, done or suggested; the newest are kept.
function sanitizeUrlList(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map(sanitizeHttpUrl).filter(Boolean))].slice(-MAX_REMEMBERED_URLS);
}

export function sanitizeQuiz(raw) {
  if (!isPlainObject(raw)) return null;
  const out = {};
  if (VALID_QUIZ_COST.has(raw.maxCost)) out.maxCost = raw.maxCost;
  for (const [field, values] of Object.entries(VALID_QUIZ_TRAITS)) {
    if (values.has(raw[field])) out[field] = raw[field];
  }
  if (Array.isArray(raw.kinds)) {
    const kinds = sanitizeStringArray(raw.kinds, 80, 60).filter(domainOfSubdomain);
    if (kinds.length > 0) out.kinds = [...new Set(kinds)];
  }
  if (Array.isArray(raw.settings)) {
    const valid = [...new Set(raw.settings.filter((s) => VALID_QUIZ_SETTINGS.has(s)))];
    if (valid.length > 0) out.settings = valid;
  }
  if (VALID_QUIZ_SETUP.has(raw.maxSetup)) {
    out.maxSetup = raw.maxSetup;
  } else {
    const num = toFiniteNumber(raw.maxSetup);
    if (num !== null) {
      out.maxSetup = num >= 999 ? "any" : num >= 30 ? "heavy" : num >= 10 ? "prep" : "quick";
    }
  }
  if (VALID_QUIZ_SESSION.has(raw.session)) out.session = raw.session;
  if (VALID_QUIZ_VENUE.has(raw.venue)) out.venue = raw.venue;
  if (VALID_QUIZ_COMMITMENT.has(raw.commitment)) out.commitment = raw.commitment;
  if (VALID_QUIZ_VIBE.has(raw.vibe)) out.vibe = raw.vibe;
  if (VALID_QUIZ_SOCIAL.has(raw.social)) out.social = raw.social;
  if (VALID_QUIZ_DAILY.has(raw.dailyLife)) out.dailyLife = raw.dailyLife;
  if (Array.isArray(raw.domains)) {
    const valid = sanitizeStringArray(raw.domains, 80, 20);
    if (valid.length > 0) out.domains = [...new Set(valid.flatMap((d) => LEGACY_DOMAINS[d] || [d]))];
  }
  return Object.keys(out).length > 0 ? out : null;
}

// Answers to the short Useful and Curious quizzes; quiz.js checks them against its own options.
function sanitizeMiniQuiz(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const kind of ["useful", "curious"]) {
    if (!isPlainObject(raw[kind])) continue;
    out[kind] = {};
    for (const [field, value] of Object.entries(raw[kind]).slice(0, 12)) {
      if (!isSafeKey(field) || field.length > 40) continue;
      if (typeof value === "string") out[kind][field] = value.slice(0, 80);
      else if (Array.isArray(value)) out[kind][field] = sanitizeStringArray(value, 80, 20);
    }
  }
  return out;
}

function setupMinutesToBucket(mins) {
  const n = Number(mins);
  if (!Number.isFinite(n)) return "quick";
  if (n >= 30) return "heavy";
  if (n >= 10) return "prep";
  return "quick";
}

function sessionMinutesToBucket(range) {
  if (!Array.isArray(range) || range.length < 1) return "flexible";
  const minS = Number(range[0]) || 0;
  if (minS >= 240) return "half-day";
  if (minS >= 60) return "block";
  if (minS >= 20) return "short";
  return "flexible";
}

function sanitizeCustomHobby(h) {
  if (!isPlainObject(h)) return null;
  if (typeof h.id !== "string" || typeof h.name !== "string") return null;
  const id = h.id.trim().slice(0, MAX_ID_LEN);
  const name = h.name.trim().slice(0, 120);
  if (!id || !isSafeKey(id) || !name) return null;

  const next = {
    id,
    name,
    domain: typeof h.domain === "string" && h.domain.trim() ? (LEGACY_DOMAINS[h.domain.trim()]?.[0] || h.domain.trim().slice(0, 80)) : "Making, Fixing & Craft",
    tagline: typeof h.tagline === "string" ? h.tagline.trim().slice(0, 200) : "",
    summary: typeof h.summary === "string" ? h.summary.trim().slice(0, 2000) : "",
    setting: VALID_QUIZ_SETTINGS.has(h.setting) ? h.setting : "indoors",
    social: VALID_SOCIAL.has(h.social) ? h.social : "solo",
    cost: VALID_QUIZ_COST.has(h.cost) ? h.cost : "free",
    commitment: VALID_COMMITMENT.has(h.commitment) ? h.commitment : "zero",
    energy: VALID_LEVELS.has(h.energy) ? h.energy : "low",
    mentalLoad: VALID_LEVELS.has(h.mentalLoad) ? h.mentalLoad : "low",
    setup: VALID_SETUP.has(h.setup) ? h.setup : setupMinutesToBucket(h.setupMinutes),
    session: VALID_SESSION.has(h.session) ? h.session : sessionMinutesToBucket(h.sessionMinutes),
    learningCurve: VALID_LEARNING_CURVE.has(h.learningCurve) ? h.learningCurve : "easy",
    skillCeiling: VALID_SKILL_CEILING.has(h.skillCeiling) ? h.skillCeiling : "deep",
    dailyLife: h.dailyLife === true,
    onTheGo: h.onTheGo === true,
    yields: sanitizeStringArray(h.yields, 20, 5).filter((y) => VALID_YIELDS.has(y)),
    needs: Array.isArray(h.needs) ? h.needs.slice(0, 12).map((r) => sanitizeIdList(r, 12)).filter((r) => r.length) : null,
    tags: sanitizeStringArray(h.tags, MAX_TAG_LEN, 20),
    related: sanitizeIdList(h.related, 30),
    firstTenMinutes: sanitizeStringArray(h.firstTenMinutes, 300, 12),
    resources: Array.isArray(h.resources)
      ? h.resources
          .filter((r) => isPlainObject(r) && typeof r.label === "string" && r.label.trim())
          .map((r) => {
            const url = sanitizeHttpUrl(r.url);
            if (!url) return null;
            const entry = { label: r.label.trim().slice(0, 120), url };
            if (VALID_RESOURCE_LEVELS.has(r.level)) entry.level = r.level;
            return entry;
          })
          .filter(Boolean)
          .slice(0, 20)
      : [],
    isCustom: true,
  };
  if (typeof h.icon === "string" && h.icon.trim()) next.icon = h.icon.trim().slice(0, 40);
  if (VALID_WEATHER.has(h.weather)) next.weather = h.weather;
  if (typeof h.needsCar === "boolean") next.needsCar = h.needsCar;
  if (typeof h.typicalWeek === "string" && h.typicalWeek.trim()) next.typicalWeek = h.typicalWeek.trim().slice(0, 200);
  if (typeof h.firstMilestone === "string" && h.firstMilestone.trim()) next.firstMilestone = h.firstMilestone.trim().slice(0, 200);
  if (Array.isArray(h.nextSteps)) next.nextSteps = sanitizeStringArray(h.nextSteps, 240, 10);
  if (isPlainObject(h.gearTiers)) {
    next.gearTiers = {
      skipOrBorrow: sanitizeStringArray(h.gearTiers.skipOrBorrow, 160, 12),
      starter: sanitizeStringArray(h.gearTiers.starter, 160, 12),
      upgrade: sanitizeStringArray(h.gearTiers.upgrade, 160, 12),
    };
  }
  if (isPlainObject(h.costBreakdown)) {
    const cb = {
      startup: typeof h.costBreakdown.startup === "string" ? h.costBreakdown.startup.trim().slice(0, 40) : "€0",
      monthly: typeof h.costBreakdown.monthly === "string" ? h.costBreakdown.monthly.trim().slice(0, 40) : "€0",
      note: typeof h.costBreakdown.note === "string" ? h.costBreakdown.note.trim().slice(0, 240) : "",
    };
    for (const key of ["startupEurMin", "startupEurMax", "monthlyEurMin", "monthlyEurMax"]) {
      const n = toFiniteNumber(h.costBreakdown[key]);
      if (n !== null && Number.isInteger(n) && n >= 0) cb[key] = n;
    }
    next.costBreakdown = cb;
  }
  if (isPlainObject(h.location)) {
    const loc = {
      kind: h.location.kind === "shop" ? "shop" : "venue",
      required: h.location.kind !== "shop" && h.location.required === true,
      venue: typeof h.location.venue === "string" ? h.location.venue.trim().slice(0, 140) : "",
      osmTags: sanitizeStringArray(h.location.osmTags, 80, 12),
    };
    if (typeof h.location.search === "string" && h.location.search.trim()) {
      loc.search = h.location.search.trim().slice(0, 100);
    }
    next.location = loc;
  }
  return next;
}

function sanitizeCustomHobbies(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const h = sanitizeCustomHobby(item);
    if (!h || seen.has(h.id)) continue;
    seen.add(h.id);
    out.push(h);
    if (out.length >= MAX_CUSTOM_HOBBIES) break;
  }
  return out;
}

export function createDefaultState() {
  const prefersDark = typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  return {
    version: 2,
    theme: prefersDark ? "dark" : "light",
    viewLayout: "grid",
    timerSound: true,
    singleKeys: true,
    dismissed: [],
    shortlisted: [],
    active: [],
    paused: [],
    tried: [],
    skipped: [],
    compare: [],
    savedPresets: [],
    cozyMode: false,
    hobbyBudget: null,
    location: null,
    nearbyRadiusKm: 25,
    distanceUnit: "km",
    recentPicks: [],
    owned: [],
    ratings: {},
    notes: {},
    stepsDone: {},
    nextStepsDone: {},
    usefulDone: {},
    quizRejections: {},
    projects: [],
    sessionUnits: {},
    gearInventory: [],
    sessions: [],
    custom: [],
    quiz: null,
    miniQuiz: {},
    interests: {
      following: [],
      curious: [],
      dismissed: [],
      notes: {},
      savedLinks: [],
      ratings: {},
      custom: [],
      opened: [],
      finished: [],
      offered: [],
    },
  };
}

// "I have €__ to start": whole euros as a string, "" when the box is empty or unusable.
export function sanitizeBudget(value) {
  const text = String(value ?? "").trim();
  const n = Number(text);
  return text && Number.isFinite(n) && n >= 0 ? String(Math.min(Math.floor(n), 1000000)) : "";
}

export function createDefaultFilters() {
  return {
    query: "",
    domain: "all",
    subdomain: "all",
    setting: "all",
    cost: "all",
    budget: "",
    noMonthly: false,
    location: "all",
    weather: "all",
    access: "all",
    dailyLife: false,
    yields: "all",
    onTheGo: false,
    owned: false,
    social: "all",
    commitment: "all",
    energy: "all",
    mentalLoad: "all",
    setup: "all",
    session: "all",
    learningCurve: "all",
    skillCeiling: "all",
    status: "remaining",
    tag: null,
    similarTo: null,
    sort: "recommended",
  };
}

// Hobbies merged into another entry; saved data follows them.
const MERGED_HOBBY_IDS = {
  "3d-modelling": "blender-3d",
  "canoeing": "kayaking-and-canoeing",
  "lampwork-beads": "glassblowing-and-lampwork",
  "fermentation-lacto": "fermenting-preserving",
  "digital-photography": "photography",
  "gouache": "watercolour-gouache",
  "video-editing-micro": "short-form-video-making",
  "rain-walking-gear-testing": "daily-walking",
  "clay-sculpting": "sculpture",
  "philosophy-reading": "philosophy-thought-experiments",
};

function mapHobbyId(id) {
  return typeof id === "string" && Object.hasOwn(MERGED_HOBBY_IDS, id) ? MERGED_HOBBY_IDS[id] : id;
}

// The hobby ids in a "?list=" value. It comes from a link anyone can write, so only
// plain slugs get through; the caller still has to check each one is a real hobby.
export function parseSharedList(value) {
  const ids = String(value ?? "").slice(0, MAX_SHARED_PARAM_LEN).split(",")
    .map((part) => part.trim())
    .filter((id) => SHARED_ID_RE.test(id) && isSafeKey(id))
    .map(mapHobbyId);
  return [...new Set(ids)].slice(0, MAX_SHARED_HOBBIES);
}

function remapIdArray(arr) {
  if (!Array.isArray(arr)) return arr;
  return arr.map((x) => (typeof x === "string" ? mapHobbyId(x) : x));
}

function mergeNotes(existing, incoming) {
  const a = typeof existing === "string" ? existing.trim() : "";
  const b = typeof incoming === "string" ? incoming.trim() : "";
  if (!a) return b;
  if (!b) return a;
  if (a === b) return a;
  return `${a}\n\n${b}`;
}

function mergeStepArrays(existing, incoming) {
  const a = Array.isArray(existing) ? existing : [];
  const b = Array.isArray(incoming) ? incoming : [];
  return [...a, ...b];
}

function remapIdMap(obj, mergeExisting = null) {
  if (!isPlainObject(obj)) return obj;
  // Two-pass into a null-prototype map so canonical keys always take precedence
  // over merged aliases regardless of object key order.
  const out = Object.create(null);
  const entries = Object.entries(obj).filter(([k]) => isSafeKey(k));
  for (const [k, v] of entries) {
    if (!Object.hasOwn(MERGED_HOBBY_IDS, k)) out[k] = v;
  }
  for (const [k, v] of entries) {
    if (!Object.hasOwn(MERGED_HOBBY_IDS, k)) continue;
    const to = MERGED_HOBBY_IDS[k];
    if (!isSafeKey(to)) continue;
    if (!Object.hasOwn(out, to)) {
      out[to] = v;
    } else if (mergeExisting) {
      out[to] = mergeExisting(out[to], v);
    }
  }
  return out;
}

function remapHobbyIdField(arr) {
  if (!Array.isArray(arr)) return arr;
  return arr.map((item) => {
    if (!isPlainObject(item) || typeof item.hobbyId !== "string") return item;
    const mapped = mapHobbyId(item.hobbyId);
    return mapped === item.hobbyId ? item : { ...item, hobbyId: mapped };
  });
}

function remapMergedIds(raw) {
  if (!isPlainObject(raw)) return raw;
  const next = { ...raw };
  for (const key of ["dismissed", "shortlisted", "active", "paused", "tried", "skipped", "compare", "recentPicks"]) {
    if (Array.isArray(raw[key])) next[key] = remapIdArray(raw[key]);
  }
  if (isPlainObject(raw.ratings)) {
    next.ratings = remapIdMap(raw.ratings, (a, b) => (parseValidRating(a) !== null ? a : b));
  }
  if (isPlainObject(raw.notes)) {
    next.notes = remapIdMap(raw.notes, mergeNotes);
  }
  if (isPlainObject(raw.stepsDone)) {
    next.stepsDone = remapIdMap(raw.stepsDone, mergeStepArrays);
  }
  if (isPlainObject(raw.nextStepsDone)) {
    next.nextStepsDone = remapIdMap(raw.nextStepsDone, mergeStepArrays);
  }
  if (isPlainObject(raw.quizRejections)) {
    next.quizRejections = remapIdMap(raw.quizRejections, (a, b) => (isValidRejection(a) ? a : b));
  }
  if (isPlainObject(raw.sessionUnits)) {
    next.sessionUnits = remapIdMap(raw.sessionUnits, (a, b) => (typeof a === "string" && a.trim() ? a : b));
  }
  if (isPlainObject(raw.usefulDone)) {
    next.usefulDone = remapIdMap(raw.usefulDone, mergeStepArrays);
  }
  for (const key of ["projects", "gearInventory", "sessions"]) {
    if (Array.isArray(raw[key])) next[key] = remapHobbyIdField(raw[key]);
  }
  if (Array.isArray(raw.custom)) {
    next.custom = raw.custom.map((h) => (
      isPlainObject(h) && Array.isArray(h.related)
        ? { ...h, related: remapIdArray(h.related) }
        : h
    ));
  }
  if (isPlainObject(raw.interests) && Array.isArray(raw.interests.custom)) {
    next.interests = {
      ...raw.interests,
      custom: raw.interests.custom.map((it) => (
        isPlainObject(it) && Array.isArray(it.relatedHobbies)
          ? { ...it, relatedHobbies: remapIdArray(it.relatedHobbies) }
          : it
      )),
    };
  }
  return next;
}

function sanitizeRatings(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (!isSafeKey(k) || k.length > MAX_ID_LEN) continue;
    const n = parseValidRating(v);
    if (n !== null) {
      out[k] = n;
      count += 1;
      if (count >= MAX_MAP_KEYS) break;
    }
  }
  return out;
}

function sanitizeNotes(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (!isSafeKey(k) || k.length > MAX_ID_LEN) continue;
    if (typeof v !== "string") continue;
    out[k] = v.slice(0, MAX_NOTE_LEN);
    count += 1;
    if (count >= MAX_MAP_KEYS) break;
  }
  return out;
}

function sanitizeStepsMap(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (!isSafeKey(k) || k.length > MAX_ID_LEN) continue;
    if (!Array.isArray(v)) continue;
    const indices = [];
    const seen = new Set();
    for (const n of v) {
      if (!Number.isInteger(n) || n < 0 || n >= 1000 || seen.has(n)) continue;
      seen.add(n);
      indices.push(n);
      if (indices.length >= MAX_STEPS_LEN) break;
    }
    if (indices.length > 0) {
      out[k] = indices;
      count += 1;
      if (count >= MAX_MAP_KEYS) break;
    }
  }
  return out;
}

// Ticked checklist items, as item ids per Useful entry.
function sanitizeTicks(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (!isSafeKey(k) || k.length > MAX_ID_LEN) continue;
    const ids = sanitizeIdList(v, MAX_STEPS_LEN);
    if (!ids.length) continue;
    out[k] = ids;
    count += 1;
    if (count >= MAX_MAP_KEYS) break;
  }
  return out;
}

function sanitizePresetPatch(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (!isSafeKey(k) || k.length > 40) continue;
    if (k === "budget") {
      const budget = sanitizeBudget(v);
      if (!budget) continue;
      out[k] = budget;
    } else if (typeof v === "string") out[k] = v.slice(0, 120);
    else if (typeof v === "boolean") out[k] = v;
    else continue;
    count += 1;
    if (count >= 25) break;
  }
  return out;
}

function sanitizeSessions(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (let i = 0; i < raw.length && out.length < 1000; i++) {
    const s = raw[i];
    if (!isPlainObject(s) || typeof s.hobbyId !== "string") continue;
    const hobbyId = s.hobbyId.trim().slice(0, MAX_ID_LEN);
    if (!hobbyId || !isSafeKey(hobbyId)) continue;
    const rawMins = toFiniteNumber(s.minutes);
    const entry = {
      id: typeof s.id === "string" && s.id.trim() ? s.id.trim().slice(0, MAX_ID_LEN) : `sess-import-${out.length}`,
      hobbyId,
      date: typeof s.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : "",
      minutes: rawMins !== null && rawMins >= 0 ? Math.min(rawMins, 10080) : 0,
      rating: parseValidRating(s.rating) || 0,
      note: typeof s.note === "string" ? s.note.slice(0, MAX_SESSION_NOTE_LEN) : "",
    };
    const qty = toFiniteNumber(s.quantity);
    if (qty !== null && qty >= 0) entry.quantity = qty;
    if (typeof s.unit === "string" && s.unit.trim()) entry.unit = s.unit.trim().slice(0, 24);
    out.push(entry);
  }
  return out;
}

// Any JSON parses, so check it looks like a backup before it replaces saved data.
export function isBackup(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const keys = Object.keys(createDefaultState()).filter((k) => k !== "version");
  return keys.some((k) => Object.hasOwn(raw, k));
}

export function sanitizeState(raw) {
  const def = createDefaultState();
  if (!isPlainObject(raw)) return def;
  raw = remapMergedIds(raw);
  const savedPresets = Array.isArray(raw.savedPresets)
    ? raw.savedPresets
        .filter((p) => isPlainObject(p) && typeof p.id === "string" && p.id.trim() && typeof p.label === "string" && p.label.trim() && isPlainObject(p.patch))
        .slice(0, 12)
        .map((p) => ({
          id: p.id.trim().slice(0, MAX_ID_LEN),
          label: p.label.trim().slice(0, 80),
          patch: sanitizePresetPatch(p.patch),
        }))
    : [];
  const rawInt = isPlainObject(raw.interests) ? raw.interests : {};
  const rawSavedLinks = Array.isArray(rawInt.savedLinks) ? rawInt.savedLinks : [];
  const seenLinkKeys = new Set();
  const savedLinks = [];
  for (const l of rawSavedLinks) {
    if (!isPlainObject(l)) continue;
    const url = sanitizeHttpUrl(l.url);
    if (!url) continue;
    const interestId = typeof l.interestId === "string" ? l.interestId.trim().slice(0, MAX_ID_LEN) : "";
    const dedupKey = `${interestId}|${url}`;
    if (seenLinkKeys.has(dedupKey)) continue;
    seenLinkKeys.add(dedupKey);
    savedLinks.push({
      id: typeof l.id === "string" && l.id.trim() ? l.id.trim().slice(0, MAX_ID_LEN) : `link-${savedLinks.length + 1}`,
      interestId,
      title: typeof l.title === "string" ? l.title.trim().slice(0, 140) : url.slice(0, 140),
      url,
      format: typeof l.format === "string" ? l.format.trim().slice(0, 32) : "article",
      done: l.done === true,
      savedAt: typeof l.savedAt === "string" ? l.savedAt.slice(0, 40) : "",
    });
    if (savedLinks.length >= 300) break;
  }
  const intRatings = sanitizeRatings(rawInt.ratings);
  const rawIntCustom = Array.isArray(rawInt.custom) ? rawInt.custom : [];
  const seenIntCustomIds = new Set();
  const intCustom = [];
  for (const it of rawIntCustom) {
    if (!isPlainObject(it) || typeof it.id !== "string" || typeof it.name !== "string") continue;
    const id = it.id.trim().slice(0, 80);
    const name = it.name.trim().slice(0, 80);
    if (!id || !isSafeKey(id) || !name || seenIntCustomIds.has(id)) continue;
    seenIntCustomIds.add(id);
    const picks = Array.isArray(it.starterPicks)
      ? it.starterPicks
          .filter((p) => isPlainObject(p) && typeof p.title === "string" && p.title.trim())
          .map((p) => ({
            title: p.title.trim().slice(0, 120),
            format: typeof p.format === "string" && p.format.trim() ? p.format.trim().slice(0, 32) : "article",
            url: sanitizeHttpUrl(p.url),
            note: typeof p.note === "string" ? p.note.trim().slice(0, 220) : "",
          }))
          .slice(0, 10)
      : [];
    const formats = Array.isArray(it.formats)
      ? sanitizeStringArray(it.formats, 32, 15)
      : [...new Set(picks.map((p) => p.format))];
    intCustom.push({
      id,
      name,
      tagline: typeof it.tagline === "string" ? it.tagline.trim().slice(0, 140) : "Personal topic",
      summary: typeof it.summary === "string" ? it.summary.trim().slice(0, 600) : "",
      theme: typeof it.theme === "string" && it.theme.trim() ? it.theme.trim().slice(0, 40) : "science",
      cadence: it.cadence === "news-driven" ? "news-driven" : "timeless",
      tones: sanitizeStringArray(it.tones, 40, 10),
      formats: formats.length ? formats : ["article"],
      rabbitHoles: sanitizeStringArray(it.rabbitHoles, 200, 12),
      starterPicks: picks,
      relatedInterests: sanitizeIdList(it.relatedInterests, 30),
      relatedHobbies: sanitizeIdList(it.relatedHobbies, 30),
      isCustom: true,
    });
    if (intCustom.length >= 100) break;
  }
  const interestsState = {
    following: sanitizeIdList(rawInt.following),
    curious: sanitizeIdList(rawInt.curious),
    dismissed: sanitizeIdList(rawInt.dismissed),
    notes: sanitizeNotes(rawInt.notes),
    savedLinks,
    ratings: intRatings,
    custom: intCustom,
    opened: sanitizeUrlList(rawInt.opened),
    finished: sanitizeUrlList(rawInt.finished),
    offered: sanitizeUrlList(rawInt.offered),
  };
  const rawRejects = isPlainObject(raw.quizRejections) ? raw.quizRejections : {};
  const quizRejections = {};
  let rejectCount = 0;
  for (const [k, v] of Object.entries(rawRejects)) {
    if (!isSafeKey(k) || k.length > MAX_ID_LEN || !isValidRejection(v)) continue;
    const setupNum = toFiniteNumber(v.setupMinutes);
    quizRejections[k] = {
      reason: v.reason,
      cost: typeof v.cost === "string" ? v.cost.slice(0, 32) : undefined,
      setup: VALID_SETUP.has(v.setup)
        ? v.setup
        : (setupNum !== null ? setupMinutesToBucket(setupNum) : undefined),
      session: VALID_SESSION.has(v.session) ? v.session : undefined,
      setting: typeof v.setting === "string" ? v.setting.slice(0, 32) : undefined,
      energy: typeof v.energy === "string" ? v.energy.slice(0, 32) : undefined,
      mentalLoad: typeof v.mentalLoad === "string" ? v.mentalLoad.slice(0, 32) : undefined,
      domain: typeof v.domain === "string" ? v.domain.slice(0, 80) : undefined,
      tags: Array.isArray(v.tags) ? sanitizeStringArray(v.tags, MAX_TAG_LEN, 12) : undefined,
    };
    rejectCount += 1;
    if (rejectCount >= MAX_MAP_KEYS) break;
  }
  const validProjStatus = new Set(["idea", "active", "done"]);
  const projects = Array.isArray(raw.projects)
    ? raw.projects
        .filter((p) => isPlainObject(p) && typeof p.id === "string" && p.id.trim() && isSafeKey(p.id.trim()) && typeof p.hobbyId === "string" && p.hobbyId.trim() && isSafeKey(p.hobbyId.trim()) && typeof p.title === "string" && p.title.trim())
        .slice(0, 300)
        .map((p) => ({
          id: p.id.trim().slice(0, MAX_ID_LEN),
          hobbyId: p.hobbyId.trim().slice(0, MAX_ID_LEN),
          title: p.title.trim().slice(0, 120),
          status: validProjStatus.has(p.status) ? p.status : "idea",
          milestone: typeof p.milestone === "string" ? p.milestone.trim().slice(0, 120) : "",
          createdAt: typeof p.createdAt === "string" ? p.createdAt.slice(0, 40) : "",
        }))
    : [];
  const rawUnits = isPlainObject(raw.sessionUnits) ? raw.sessionUnits : {};
  const sessionUnits = {};
  let unitCount = 0;
  for (const [k, v] of Object.entries(rawUnits)) {
    if (!isSafeKey(k) || k.length > MAX_ID_LEN) continue;
    if (typeof v === "string" && v.trim()) {
      sessionUnits[k] = v.trim().slice(0, 24);
      unitCount += 1;
      if (unitCount >= MAX_MAP_KEYS) break;
    }
  }
  const validGearPriorities = new Set(["low", "medium", "high"]);
  const gearInventory = Array.isArray(raw.gearInventory)
    ? raw.gearInventory
        .filter((g) => isPlainObject(g) && typeof g.id === "string" && g.id.trim() && isSafeKey(g.id.trim()) && typeof g.name === "string" && g.name.trim())
        .slice(0, 500)
        .map((g) => {
          const priceNum = toFiniteNumber(g.price);
          return {
            id: g.id.trim().slice(0, MAX_ID_LEN),
            hobbyId: typeof g.hobbyId === "string" ? g.hobbyId.trim().slice(0, MAX_ID_LEN) : "",
            name: g.name.trim().slice(0, 100),
            status: g.status === "owned" ? "owned" : "wishlist",
            price: priceNum !== null && priceNum >= 0 ? priceNum : null,
            url: sanitizeHttpUrl(g.url),
            priority: validGearPriorities.has(g.priority) ? g.priority : "medium",
            note: typeof g.note === "string" ? g.note.trim().slice(0, 160) : "",
          };
        })
    : [];
  const budgetNum = toFiniteNumber(raw.hobbyBudget);
  const parsedBudget = budgetNum !== null && budgetNum >= 0 ? budgetNum : null;
  let location = null;
  if (isPlainObject(raw.location)) {
    const lat = toFiniteNumber(raw.location.lat);
    const lon = toFiniteNumber(raw.location.lon);
    if (lat !== null && lon !== null && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      location = {
        label: typeof raw.location.label === "string" && raw.location.label.trim()
          ? raw.location.label.trim().slice(0, 80)
          : `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
        lat: Number(lat.toFixed(5)),
        lon: Number(lon.toFixed(5)),
      };
    }
  }
  const radiusNum = toFiniteNumber(raw.nearbyRadiusKm);
  const rawLayout = raw.viewLayout;
  const viewLayout = (rawLayout === "list" || rawLayout === "compact" || rawLayout === "table") ? "list" : "grid";
  return {
    version: 2,
    theme: raw.theme === "dark" ? "dark" : "light",
    viewLayout,
    timerSound: raw.timerSound !== false,
    singleKeys: raw.singleKeys !== false,
    dismissed: sanitizeIdList(raw.dismissed),
    // Pause was removed; anything paused stays on the Bench as shortlisted.
    shortlisted: sanitizeShortlisted(raw.shortlisted, raw.paused),
    active: sanitizeIdList(raw.active),
    paused: [],
    tried: sanitizeIdList(raw.tried),
    skipped: sanitizeIdList(raw.skipped),
    compare: sanitizeIdList(raw.compare, 4),
    savedPresets,
    cozyMode: raw.cozyMode === true,
    hobbyBudget: parsedBudget,
    location,
    nearbyRadiusKm: [10, 25, 50].includes(radiusNum) ? radiusNum : 25,
    distanceUnit: raw.distanceUnit === "mi" ? "mi" : "km",
    recentPicks: sanitizeIdList(raw.recentPicks, MAX_RECENT_PICKS),
    owned: sanitizeIdList(raw.owned, 100),
    ratings: sanitizeRatings(raw.ratings),
    notes: sanitizeNotes(raw.notes),
    stepsDone: sanitizeStepsMap(raw.stepsDone),
    nextStepsDone: sanitizeStepsMap(raw.nextStepsDone),
    usefulDone: sanitizeTicks(raw.usefulDone),
    quizRejections,
    projects,
    sessionUnits,
    gearInventory,
    sessions: sanitizeSessions(raw.sessions),
    custom: sanitizeCustomHobbies(raw.custom),
    quiz: sanitizeQuiz(raw.quiz),
    miniQuiz: sanitizeMiniQuiz(raw.miniQuiz),
    interests: interestsState,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizeState(JSON.parse(raw)) : createDefaultState();
  } catch { return createDefaultState(); }
}

// Another tab saved: hand this one that copy, so its next save does not wipe it.
export function watchOtherTabs(onState, target = window) {
  target.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY || e.key === null) onState(loadState());
  });
}

export function saveState(state, onError = null) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    if (typeof onError === "function") onError(err);
    return false;
  }
}

export class UndoStack {
  constructor() { this.stack = []; }
  push(label, snapshot) {
    this.stack.push({ label, data: JSON.stringify(snapshot) });
    if (this.stack.length > MAX_UNDO) this.stack.shift();
  }
  // Edits that have no undo step of their own are applied to every snapshot,
  // so undoing an older action does not throw them away.
  patch(mutator) {
    for (const entry of this.stack) {
      const snapshot = sanitizeState(JSON.parse(entry.data));
      mutator(snapshot);
      entry.data = JSON.stringify(snapshot);
    }
  }
  pop() {
    const entry = this.stack.pop();
    return entry ? { label: entry.label, state: sanitizeState(JSON.parse(entry.data)) } : null;
  }
  clear() { this.stack = []; }
  get size() { return this.stack.length; }
}

export function applyUrlToFilters(filters) {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("q")) filters.query = params.get("q");
    if (params.get("domain")) filters.domain = params.get("domain");
    if (params.get("sub")) filters.subdomain = params.get("sub");
    if (filters.subdomain === "Science & Tech") filters.subdomain = "Experiments & Tech";
    const moved = domainOfSubdomain(filters.subdomain);
    if (LEGACY_DOMAINS[filters.domain]) filters.domain = moved || "all";
    else if (moved && filters.domain !== "all") filters.domain = moved;
    if (!moved) filters.subdomain = "all";
    if (params.get("budget")) filters.budget = sanitizeBudget(params.get("budget"));
    if (params.get("nofees") === "1") filters.noMonthly = true;
    const locParam = params.get("loc");
    if (locParam && VALID_LOCATION_MODES.has(locParam)) filters.location = locParam;
    const weatherParam = params.get("weather");
    if (weatherParam && VALID_WEATHER.has(weatherParam)) filters.weather = weatherParam;
    const accessParam = params.get("access");
    if (accessParam && VALID_ACCESS.has(accessParam)) filters.access = accessParam;
    if (params.get("daily") === "1") filters.dailyLife = true;
    if (VALID_YIELDS.has(params.get("result"))) filters.yields = params.get("result");
    if (params.get("go") === "1") filters.onTheGo = true;
    if (params.get("own") === "1") filters.owned = true;
    const mentalParam = params.get("mentalLoad");
    if (mentalParam && VALID_LEVELS.has(mentalParam)) filters.mentalLoad = mentalParam;
    const setupParam = params.get("setup");
    if (setupParam && VALID_SETUP.has(setupParam)) filters.setup = setupParam;
    const sessionParam = params.get("session");
    if (sessionParam && VALID_SESSION.has(sessionParam)) filters.session = sessionParam;
    const curveParam = params.get("learningCurve");
    if (curveParam && VALID_LEARNING_CURVE.has(curveParam)) filters.learningCurve = curveParam;
    const ceilingParam = params.get("skillCeiling");
    if (ceilingParam && VALID_SKILL_CEILING.has(ceilingParam)) filters.skillCeiling = ceilingParam;
    if (params.get("tag")) filters.tag = params.get("tag");
    if (params.get("similar")) filters.similarTo = params.get("similar");
    for (const [key, values] of Object.entries(URL_FILTER_VALUES)) {
      if (values.includes(params.get(key))) filters[key] = params.get(key);
    }
  } catch {}
  return filters;
}

function viewForUrl(params, sharedIds) {
  const v = params.get("view");
  if (VALID_VIEWS.has(v)) return v;
  if (DEEP_LINK_PARAMS.some((key) => params.has(key))) return "explore";
  // A friend's shared list is shown on My Bench.
  return sharedIds.length ? "bench" : DEFAULT_VIEW;
}

export function readUrlContext() {
  try {
    const params = new URLSearchParams(window.location.search);
    const sharedIds = parseSharedList(params.get("list"));
    return {
      view: viewForUrl(params, sharedIds),
      hobbyId: params.get("hobby") || null,
      usefulId: params.get("useful") || null,
      usefulArea: params.get("area") || "",
      interestId: params.get("interest") || null,
      answers: params.get("answers") || null,
      sharedIds,
    };
  } catch {
    return { view: DEFAULT_VIEW, hobbyId: null, usefulId: null, usefulArea: "", interestId: null, answers: null, sharedIds: [] };
  }
}

function setFilterParams(params, filters) {
  if (filters.query) params.set("q", filters.query);
  if (filters.domain !== "all") params.set("domain", filters.domain);
  if (filters.subdomain && filters.subdomain !== "all") params.set("sub", filters.subdomain);
  if (filters.setting !== "all") params.set("setting", filters.setting);
  if (filters.cost !== "all") params.set("cost", filters.cost);
  if (filters.budget) params.set("budget", filters.budget);
  if (filters.noMonthly) params.set("nofees", "1");
  if (filters.location && filters.location !== "all") params.set("loc", filters.location);
  if (filters.weather && filters.weather !== "all") params.set("weather", filters.weather);
  if (filters.access && filters.access !== "all") params.set("access", filters.access);
  if (filters.dailyLife) params.set("daily", "1");
  if (filters.yields && filters.yields !== "all") params.set("result", filters.yields);
  if (filters.onTheGo) params.set("go", "1");
  if (filters.owned) params.set("own", "1");
  if (filters.social !== "all") params.set("social", filters.social);
  if (filters.commitment !== "all") params.set("commitment", filters.commitment);
  if (filters.energy !== "all") params.set("energy", filters.energy);
  if (filters.mentalLoad && filters.mentalLoad !== "all") params.set("mentalLoad", filters.mentalLoad);
  if (filters.setup && filters.setup !== "all") params.set("setup", filters.setup);
  if (filters.session && filters.session !== "all") params.set("session", filters.session);
  if (filters.learningCurve && filters.learningCurve !== "all") params.set("learningCurve", filters.learningCurve);
  if (filters.skillCeiling && filters.skillCeiling !== "all") params.set("skillCeiling", filters.skillCeiling);
  if (filters.status !== "remaining") params.set("status", filters.status);
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.similarTo) params.set("similar", filters.similarTo);
  if (filters.sort !== "recommended") params.set("sort", filters.sort);
}

export function syncFiltersToUrl(filters, activeView = "explore", openHobbyId = null, openUsefulId = null, usefulArea = "", openInterestId = null, sharedAnswers = null, sharedIds = []) {
  try {
    if (window.location.protocol === "file:") return;
    const params = new URLSearchParams();
    const home = activeView === "home";
    const panelOpen = Boolean(openHobbyId || openUsefulId || openInterestId);
    // Home keeps a clean address: filters belong to For fun and are not written there.
    if (home ? panelOpen || DEFAULT_VIEW !== "home" : activeView && activeView !== "explore") params.set("view", activeView);
    if (openHobbyId) params.set("hobby", openHobbyId);
    if (openUsefulId) params.set("useful", openUsefulId);
    if (usefulArea && activeView === "useful") params.set("area", usefulArea);
    if (openInterestId) params.set("interest", openInterestId);
    if (sharedAnswers && activeView === "quiz") params.set("answers", sharedAnswers);
    if (!home) setFilterParams(params, filters);
    if (sharedIds.length && activeView === "bench") params.set("list", sharedIds.join(","));
    // Plain For fun must not look like a bare address, or a reload would open Home.
    if (activeView === "explore" && DEFAULT_VIEW !== "explore" && !params.toString()) params.set("view", "explore");
    // Commas are safe in a query and keep a shared list readable.
    const qs = params.toString().replaceAll("%2C", ",");
    window.history.replaceState(window.history.state, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  } catch {}
}
