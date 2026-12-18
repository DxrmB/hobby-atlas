const STORAGE_KEY = "hobby_atlas_state_v2";
const MAX_UNDO = 30;
const VALID_VIEWS = new Set(["explore", "triage", "quiz", "bench", "directory", "interests"]);

export function createDefaultState() {
  const prefersDark = typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  return {
    version: 2,
    theme: prefersDark ? "dark" : "light",
    viewLayout: "grid",
    timerSound: true,
    dismissed: [],
    shortlisted: [],
    tried: [],
    skipped: [],
    compare: [],
    savedPresets: [],
    ratings: {},
    notes: {},
    stepsDone: {},
    sessions: [],
    custom: [],
    quiz: null,
    interests: {
      following: [],
      curious: [],
      dismissed: [],
      notes: {},
    },
  };
}

export function createDefaultFilters() {
  return {
    query: "",
    domain: "all",
    setting: "all",
    cost: "all",
    gear: "all",
    social: "all",
    commitment: "all",
    energy: "all",
    mentalLoad: "all",
    maxSetup: 999,
    maxSession: 999,
    ceiling: "all",
    status: "remaining",
    tag: null,
    similarTo: null,
    sort: "recommended",
    preset: null,
  };
}

export function sanitizeState(raw) {
  const def = createDefaultState();
  if (!raw || typeof raw !== "object") return def;
  const savedPresets = Array.isArray(raw.savedPresets)
    ? raw.savedPresets
        .filter((p) => p && typeof p.id === "string" && typeof p.label === "string" && p.patch && typeof p.patch === "object")
        .slice(0, 12)
    : [];
  const rawInt = raw.interests && typeof raw.interests === "object" ? raw.interests : {};
  const interestsState = {
    following: Array.isArray(rawInt.following) ? [...new Set(rawInt.following.filter((x) => typeof x === "string"))] : [],
    curious: Array.isArray(rawInt.curious) ? [...new Set(rawInt.curious.filter((x) => typeof x === "string"))] : [],
    dismissed: Array.isArray(rawInt.dismissed) ? [...new Set(rawInt.dismissed.filter((x) => typeof x === "string"))] : [],
    notes: rawInt.notes && typeof rawInt.notes === "object" ? { ...rawInt.notes } : {},
  };
  return {
    version: 2,
    theme: raw.theme === "dark" ? "dark" : "light",
    viewLayout: ["grid", "compact", "table"].includes(raw.viewLayout) ? raw.viewLayout : "grid",
    timerSound: raw.timerSound !== false,
    dismissed: Array.isArray(raw.dismissed) ? [...new Set(raw.dismissed)] : [],
    shortlisted: Array.isArray(raw.shortlisted) ? [...new Set(raw.shortlisted)] : [],
    tried: Array.isArray(raw.tried) ? [...new Set(raw.tried)] : [],
    skipped: Array.isArray(raw.skipped) ? [...new Set(raw.skipped)] : [],
    compare: Array.isArray(raw.compare) ? [...new Set(raw.compare)].slice(0, 4) : [],
    savedPresets,
    ratings: raw.ratings && typeof raw.ratings === "object" ? { ...raw.ratings } : {},
    notes: raw.notes && typeof raw.notes === "object" ? { ...raw.notes } : {},
    stepsDone: raw.stepsDone && typeof raw.stepsDone === "object" ? { ...raw.stepsDone } : {},
    sessions: Array.isArray(raw.sessions) ? raw.sessions.slice(0, 1000) : [],
    custom: Array.isArray(raw.custom) ? raw.custom : [],
    quiz: raw.quiz && typeof raw.quiz === "object" ? raw.quiz : null,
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
    if (params.get("gear")) filters.gear = params.get("gear");
    if (params.get("social")) filters.social = params.get("social");
    if (params.get("commitment")) filters.commitment = params.get("commitment");
    if (params.get("energy")) filters.energy = params.get("energy");
    if (params.get("setup")) filters.maxSetup = Number(params.get("setup")) || 999;
    if (params.get("session")) filters.maxSession = Number(params.get("session")) || 999;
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
    if (filters.gear && filters.gear !== "all") params.set("gear", filters.gear);
    if (filters.social !== "all") params.set("social", filters.social);
    if (filters.commitment !== "all") params.set("commitment", filters.commitment);
    if (filters.energy !== "all") params.set("energy", filters.energy);
    if (filters.maxSetup < 999) params.set("setup", String(filters.maxSetup));
    if (filters.maxSession < 999) params.set("session", String(filters.maxSession));
    if (filters.status !== "remaining") params.set("status", filters.status);
    if (filters.tag) params.set("tag", filters.tag);
    if (filters.similarTo) params.set("similar", filters.similarTo);
    if (filters.sort !== "recommended") params.set("sort", filters.sort);
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  } catch {}
}
