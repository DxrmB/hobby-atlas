const STORAGE_KEY = "hobby_atlas_state_v2";
const MAX_UNDO = 30;
export const MAX_RECENT_PICKS = 8;
const VALID_VIEWS = new Set(["explore", "quiz", "bench", "interests"]);
const VALID_SETUP = new Set(["quick", "prep", "heavy"]);
const VALID_SESSION = new Set(["flexible", "short", "block", "half-day", "full-day"]);
const VALID_LEARNING_CURVE = new Set(["easy", "moderate", "steep"]);
const VALID_SKILL_CEILING = new Set(["casual", "deep", "infinite"]);
const VALID_LEVELS = new Set(["low", "medium", "high"]);
const VALID_LOCATION_MODES = new Set(["all", "anywhere", "venue", "has-nearby"]);
const VALID_WEATHER = new Set(["all-weather", "fair-weather", "seasonal"]);
const VALID_ACCESS = new Set(["all", "no-car", "car"]);
const VALID_QUIZ_COST = new Set(["free", "low", "moderate", "high"]);
const VALID_QUIZ_SETTINGS = new Set(["on-screen", "indoors", "outdoors", "hybrid"]);
const VALID_QUIZ_SETUP = new Set(["quick", "prep", "heavy", "any"]);
const VALID_QUIZ_SESSION = new Set(["flexible", "short", "block", "half-day", "full-day", "any"]);
const VALID_QUIZ_VENUE = new Set(["home", "venue", "any"]);
const VALID_QUIZ_COMMITMENT = new Set(["zero", "light", "ongoing", "any"]);
const VALID_QUIZ_VIBE = new Set(["sharp-logic", "chill-unwind", "tactile-hands", "active-body", "any"]);
const VALID_QUIZ_SOCIAL = new Set(["solo", "group", "any"]);
const VALID_QUIZ_DAILY = new Set(["yes", "any"]);

export function sanitizeQuiz(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = {};
  if (VALID_QUIZ_COST.has(raw.maxCost)) out.maxCost = raw.maxCost;
  if (Array.isArray(raw.settings)) {
    const valid = [...new Set(raw.settings.filter((s) => VALID_QUIZ_SETTINGS.has(s)))];
    if (valid.length > 0) out.settings = valid;
  }
  if (VALID_QUIZ_SETUP.has(raw.maxSetup)) {
    out.maxSetup = raw.maxSetup;
  } else if (raw.maxSetup !== undefined && raw.maxSetup !== null && raw.maxSetup !== "" && Number.isFinite(Number(raw.maxSetup))) {
    const num = Number(raw.maxSetup);
    out.maxSetup = num >= 999 ? "any" : num >= 30 ? "heavy" : num >= 10 ? "prep" : "quick";
  }
  if (VALID_QUIZ_SESSION.has(raw.session)) out.session = raw.session;
  if (VALID_QUIZ_VENUE.has(raw.venue)) out.venue = raw.venue;
  if (VALID_QUIZ_COMMITMENT.has(raw.commitment)) out.commitment = raw.commitment;
  if (VALID_QUIZ_VIBE.has(raw.vibe)) out.vibe = raw.vibe;
  if (VALID_QUIZ_SOCIAL.has(raw.social)) out.social = raw.social;
  if (VALID_QUIZ_DAILY.has(raw.dailyLife)) out.dailyLife = raw.dailyLife;
  if (Array.isArray(raw.domains)) {
    const valid = [...new Set(raw.domains.filter((d) => typeof d === "string" && d.trim()).map((d) => d.trim()))];
    if (valid.length > 0) out.domains = valid;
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

function migrateCustomHobby(h) {
  if (!h || typeof h !== "object") return h;
  const next = { ...h };
  if (!VALID_SETUP.has(next.setup)) {
    next.setup = setupMinutesToBucket(next.setupMinutes);
  }
  if (!VALID_SESSION.has(next.session)) {
    next.session = sessionMinutesToBucket(next.sessionMinutes);
  }
  if (!VALID_LEARNING_CURVE.has(next.learningCurve)) {
    next.learningCurve = "easy";
  }
  delete next.setupMinutes;
  delete next.sessionMinutes;
  return next;
}

export function createDefaultState() {
  const prefersDark = typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  return {
    version: 2,
    theme: prefersDark ? "dark" : "light",
    viewLayout: "grid",
    timerSound: true,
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
    ratings: {},
    notes: {},
    stepsDone: {},
    nextStepsDone: {},
    quizRejections: {},
    projects: [],
    sessionUnits: {},
    gearInventory: [],
    sessions: [],
    custom: [],
    quiz: null,
    interests: {
      following: [],
      curious: [],
      dismissed: [],
      notes: {},
      savedLinks: [],
      ratings: {},
      custom: [],
    },
  };
}

export function createDefaultFilters() {
  return {
    query: "",
    domain: "all",
    setting: "all",
    cost: "all",
    location: "all",
    weather: "all",
    access: "all",
    dailyLife: false,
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

function remapMergedIds(raw) {
  if (!raw || typeof raw !== "object") return raw;
  let json = JSON.stringify(raw);
  for (const [from, to] of Object.entries(MERGED_HOBBY_IDS)) json = json.replaceAll(`"${from}"`, `"${to}"`);
  return JSON.parse(json);
}

function sanitizeRatings(raw) {
  const out = {};
  for (const [k, v] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
    const n = Number(v);
    if (k && Number.isInteger(n) && n >= 1 && n <= 5) out[k] = n;
  }
  return out;
}

function sanitizeSessions(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s) => s && typeof s === "object" && typeof s.hobbyId === "string")
    .slice(0, 1000)
    .map((s, i) => {
      const rating = Number(s.rating);
      return {
        ...s,
        id: typeof s.id === "string" && s.id ? s.id : `sess-import-${i}`,
        date: /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : "",
        minutes: Math.max(0, Number(s.minutes) || 0),
        rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 0,
        note: typeof s.note === "string" ? s.note : "",
      };
    });
}

// Any JSON parses, so check it looks like a backup before it replaces saved data.
export function isBackup(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const keys = Object.keys(createDefaultState()).filter((k) => k !== "version");
  return keys.some((k) => Object.hasOwn(raw, k));
}

export function sanitizeState(raw) {
  raw = remapMergedIds(raw);
  const def = createDefaultState();
  if (!raw || typeof raw !== "object") return def;
  const savedPresets = Array.isArray(raw.savedPresets)
    ? raw.savedPresets
        .filter((p) => p && typeof p.id === "string" && typeof p.label === "string" && p.patch && typeof p.patch === "object")
        .slice(0, 12)
    : [];
  const rawInt = raw.interests && typeof raw.interests === "object" ? raw.interests : {};
  const rawSavedLinks = Array.isArray(rawInt.savedLinks) ? rawInt.savedLinks : [];
  const seenLinkKeys = new Set();
  const savedLinks = [];
  for (const l of rawSavedLinks) {
    if (!l || typeof l !== "object" || typeof l.url !== "string" || !/^https?:\/\//i.test(l.url.trim())) continue;
    const url = l.url.trim();
    const interestId = typeof l.interestId === "string" ? l.interestId : "";
    const dedupKey = `${interestId}|${url}`;
    if (seenLinkKeys.has(dedupKey)) continue;
    seenLinkKeys.add(dedupKey);
    savedLinks.push({
      id: typeof l.id === "string" && l.id.trim() ? l.id.trim() : `link-${savedLinks.length + 1}`,
      interestId,
      title: typeof l.title === "string" ? l.title.trim().slice(0, 140) : url,
      url,
      format: typeof l.format === "string" ? l.format.trim().slice(0, 32) : "article",
      done: l.done === true,
      savedAt: typeof l.savedAt === "string" ? l.savedAt : "",
    });
    if (savedLinks.length >= 300) break;
  }
  const intRatings = sanitizeRatings(rawInt.ratings);
  const rawIntCustom = Array.isArray(rawInt.custom) ? rawInt.custom : [];
  const intCustom = rawIntCustom
    .filter((it) => it && typeof it === "object" && typeof it.id === "string" && typeof it.name === "string" && it.name.trim())
    .map((it) => {
      const picks = Array.isArray(it.starterPicks)
        ? it.starterPicks
            .filter((p) => p && typeof p.title === "string" && p.title.trim())
            .map((p) => ({
              title: p.title.trim().slice(0, 120),
              format: typeof p.format === "string" && p.format.trim() ? p.format.trim().slice(0, 32) : "article",
              url: typeof p.url === "string" && /^https?:\/\//i.test(p.url.trim()) ? p.url.trim() : "",
              note: typeof p.note === "string" ? p.note.trim().slice(0, 220) : "",
            }))
            .slice(0, 10)
        : [];
      const formats = Array.isArray(it.formats)
        ? [...new Set(it.formats.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().slice(0, 32)))]
        : [...new Set(picks.map((p) => p.format))];
      return {
        id: it.id.trim().slice(0, 80),
        name: it.name.trim().slice(0, 80),
        tagline: typeof it.tagline === "string" ? it.tagline.trim().slice(0, 140) : "Personal topic",
        summary: typeof it.summary === "string" ? it.summary.trim().slice(0, 600) : "",
        theme: typeof it.theme === "string" && it.theme.trim() ? it.theme.trim().slice(0, 40) : "science",
        cadence: it.cadence === "news-driven" ? "news-driven" : "timeless",
        tones: Array.isArray(it.tones) ? [...new Set(it.tones.filter((x) => typeof x === "string").slice(0, 5))] : [],
        formats: formats.length ? formats : ["article"],
        rabbitHoles: Array.isArray(it.rabbitHoles)
          ? it.rabbitHoles.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().slice(0, 200)).slice(0, 12)
          : [],
        starterPicks: picks,
        relatedInterests: Array.isArray(it.relatedInterests) ? [...new Set(it.relatedInterests.filter((x) => typeof x === "string"))] : [],
        relatedHobbies: Array.isArray(it.relatedHobbies) ? [...new Set(it.relatedHobbies.filter((x) => typeof x === "string"))] : [],
        isCustom: true,
      };
    })
    .slice(0, 100);
  const interestsState = {
    following: Array.isArray(rawInt.following) ? [...new Set(rawInt.following.filter((x) => typeof x === "string"))] : [],
    curious: Array.isArray(rawInt.curious) ? [...new Set(rawInt.curious.filter((x) => typeof x === "string"))] : [],
    dismissed: Array.isArray(rawInt.dismissed) ? [...new Set(rawInt.dismissed.filter((x) => typeof x === "string"))] : [],
    notes: rawInt.notes && typeof rawInt.notes === "object" ? { ...rawInt.notes } : {},
    savedLinks,
    ratings: intRatings,
    custom: intCustom,
  };
  const rawRejects = raw.quizRejections && typeof raw.quizRejections === "object" ? raw.quizRejections : {};
  const validRejectReasons = new Set(["cost", "setup", "session", "vibe", "setting", "none"]);
  const quizRejections = {};
  for (const [k, v] of Object.entries(rawRejects)) {
    if (!k || !v || typeof v !== "object") continue;
    if (!validRejectReasons.has(v.reason)) continue;
    quizRejections[k] = {
      reason: v.reason,
      cost: typeof v.cost === "string" ? v.cost : undefined,
      setup: VALID_SETUP.has(v.setup)
        ? v.setup
        : (Number.isFinite(Number(v.setupMinutes)) ? setupMinutesToBucket(v.setupMinutes) : undefined),
      session: VALID_SESSION.has(v.session) ? v.session : undefined,
      setting: typeof v.setting === "string" ? v.setting : undefined,
      energy: typeof v.energy === "string" ? v.energy : undefined,
      mentalLoad: typeof v.mentalLoad === "string" ? v.mentalLoad : undefined,
      domain: typeof v.domain === "string" ? v.domain : undefined,
      tags: Array.isArray(v.tags)
        ? [...new Set(v.tags.filter((t) => typeof t === "string" && t.trim()).map((t) => t.trim()))].slice(0, 12)
        : undefined,
    };
  }
  const validProjStatus = new Set(["idea", "active", "done"]);
  const projects = Array.isArray(raw.projects)
    ? raw.projects
        .filter((p) => p && typeof p.id === "string" && typeof p.hobbyId === "string" && typeof p.title === "string" && p.title.trim())
        .map((p) => ({
          id: p.id,
          hobbyId: p.hobbyId,
          title: p.title.trim().slice(0, 120),
          status: validProjStatus.has(p.status) ? p.status : "idea",
          milestone: typeof p.milestone === "string" ? p.milestone.trim().slice(0, 120) : "",
          createdAt: typeof p.createdAt === "string" ? p.createdAt : "",
        }))
        .slice(0, 300)
    : [];
  const rawUnits = raw.sessionUnits && typeof raw.sessionUnits === "object" ? raw.sessionUnits : {};
  const sessionUnits = {};
  for (const [k, v] of Object.entries(rawUnits)) {
    if (typeof v === "string" && v.trim()) sessionUnits[k] = v.trim().slice(0, 24);
  }
  const validGearPriorities = new Set(["low", "medium", "high"]);
  const gearInventory = Array.isArray(raw.gearInventory)
    ? raw.gearInventory
        .filter((g) => g && typeof g.id === "string" && typeof g.name === "string" && g.name.trim())
        .map((g) => ({
          id: g.id,
          hobbyId: typeof g.hobbyId === "string" ? g.hobbyId : "",
          name: g.name.trim().slice(0, 100),
          status: g.status === "owned" ? "owned" : "wishlist",
          price: g.price !== null && g.price !== "" && Number.isFinite(Number(g.price)) && Number(g.price) >= 0 ? Number(g.price) : null,
          url: typeof g.url === "string" ? g.url.trim() : "",
          priority: validGearPriorities.has(g.priority) ? g.priority : "medium",
          note: typeof g.note === "string" ? g.note.trim().slice(0, 160) : "",
        }))
        .slice(0, 500)
    : [];
  const parsedBudget = raw.hobbyBudget !== null && raw.hobbyBudget !== "" && Number.isFinite(Number(raw.hobbyBudget)) && Number(raw.hobbyBudget) >= 0
    ? Number(raw.hobbyBudget)
    : null;
  let location = null;
  if (raw.location && typeof raw.location === "object") {
    const lat = Number(raw.location.lat);
    const lon = Number(raw.location.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      location = {
        label: typeof raw.location.label === "string" && raw.location.label.trim()
          ? raw.location.label.trim().slice(0, 80)
          : `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
        lat: Number(lat.toFixed(5)),
        lon: Number(lon.toFixed(5)),
      };
    }
  }
  const rawLayout = raw.viewLayout;
  const viewLayout = (rawLayout === "list" || rawLayout === "compact" || rawLayout === "table") ? "list" : "grid";
  return {
    version: 2,
    theme: raw.theme === "dark" ? "dark" : "light",
    viewLayout,
    timerSound: raw.timerSound !== false,
    dismissed: Array.isArray(raw.dismissed) ? [...new Set(raw.dismissed)] : [],
    // Pause was removed; anything paused stays on the Bench as shortlisted.
    shortlisted: [...new Set([
      ...(Array.isArray(raw.shortlisted) ? raw.shortlisted : []),
      ...(Array.isArray(raw.paused) ? raw.paused.filter((x) => typeof x === "string") : []),
    ])],
    active: Array.isArray(raw.active) ? [...new Set(raw.active.filter((x) => typeof x === "string"))] : [],
    paused: [],
    tried: Array.isArray(raw.tried) ? [...new Set(raw.tried)] : [],
    skipped: Array.isArray(raw.skipped) ? [...new Set(raw.skipped)] : [],
    compare: Array.isArray(raw.compare) ? [...new Set(raw.compare)].slice(0, 4) : [],
    savedPresets,
    cozyMode: raw.cozyMode === true,
    hobbyBudget: parsedBudget,
    location,
    nearbyRadiusKm: [10, 25, 50].includes(Number(raw.nearbyRadiusKm)) ? Number(raw.nearbyRadiusKm) : 25,
    distanceUnit: raw.distanceUnit === "mi" ? "mi" : "km",
    recentPicks: Array.isArray(raw.recentPicks)
      ? [...new Set(raw.recentPicks.filter((x) => typeof x === "string" && x.trim()))].slice(0, MAX_RECENT_PICKS)
      : [],
    ratings: sanitizeRatings(raw.ratings),
    notes: raw.notes && typeof raw.notes === "object" ? { ...raw.notes } : {},
    stepsDone: raw.stepsDone && typeof raw.stepsDone === "object" ? { ...raw.stepsDone } : {},
    nextStepsDone: raw.nextStepsDone && typeof raw.nextStepsDone === "object" ? { ...raw.nextStepsDone } : {},
    quizRejections,
    projects,
    sessionUnits,
    gearInventory,
    sessions: sanitizeSessions(raw.sessions),
    custom: Array.isArray(raw.custom) ? raw.custom.map(migrateCustomHobby) : [],
    quiz: sanitizeQuiz(raw.quiz),
    interests: interestsState,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizeState(JSON.parse(raw)) : createDefaultState();
  } catch { return createDefaultState(); }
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
  get size() { return this.stack.length; }
}

export function applyUrlToFilters(filters) {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("q")) filters.query = params.get("q");
    if (params.get("domain")) filters.domain = params.get("domain");
    if (params.get("setting")) filters.setting = params.get("setting");
    if (params.get("cost")) filters.cost = params.get("cost");
    const locParam = params.get("loc");
    if (locParam && VALID_LOCATION_MODES.has(locParam)) filters.location = locParam;
    const weatherParam = params.get("weather");
    if (weatherParam && VALID_WEATHER.has(weatherParam)) filters.weather = weatherParam;
    const accessParam = params.get("access");
    if (accessParam && VALID_ACCESS.has(accessParam)) filters.access = accessParam;
    if (params.get("daily") === "1") filters.dailyLife = true;
    if (params.get("social")) filters.social = params.get("social");
    if (params.get("commitment")) filters.commitment = params.get("commitment");
    if (params.get("energy")) filters.energy = params.get("energy");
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
    if (params.get("status")) filters.status = params.get("status");
    if (params.get("tag")) filters.tag = params.get("tag");
    if (params.get("similar")) filters.similarTo = params.get("similar");
    if (params.get("sort")) filters.sort = params.get("sort");
  } catch {}
  return filters;
}

export function readUrlContext() {
  try {
    const params = new URLSearchParams(window.location.search);
    const v = params.get("view");
    return {
      view: VALID_VIEWS.has(v) ? v : "explore",
      hobbyId: params.get("hobby") || null,
    };
  } catch {
    return { view: "explore", hobbyId: null };
  }
}

export function syncFiltersToUrl(filters, activeView = "explore", openHobbyId = null) {
  try {
    if (window.location.protocol === "file:") return;
    const params = new URLSearchParams();
    if (activeView && activeView !== "explore") params.set("view", activeView);
    if (openHobbyId) params.set("hobby", openHobbyId);
    if (filters.query) params.set("q", filters.query);
    if (filters.domain !== "all") params.set("domain", filters.domain);
    if (filters.setting !== "all") params.set("setting", filters.setting);
    if (filters.cost !== "all") params.set("cost", filters.cost);
    if (filters.location && filters.location !== "all") params.set("loc", filters.location);
    if (filters.weather && filters.weather !== "all") params.set("weather", filters.weather);
    if (filters.access && filters.access !== "all") params.set("access", filters.access);
    if (filters.dailyLife) params.set("daily", "1");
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
    const qs = params.toString();
    window.history.replaceState(window.history.state, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  } catch {}
}
