export const DOMAIN_META = {
  "Logic, Math & Computing": { color: "var(--dom-logic)", short: "Logic & Code" },
  "Puzzles & Games": { color: "var(--dom-puzzles)", short: "Puzzles & Games" },
  "Physical & Dexterity": { color: "var(--dom-physical)", short: "Physical" },
  "Outdoors & Nature": { color: "var(--dom-outdoors)", short: "Outdoors" },
  "Science, Observation & Learning": { color: "var(--dom-science)", short: "Science & Learn" },
  "Making, Fixing & Craft": { color: "var(--dom-making)", short: "Making & Craft" },
  "Visual, Audio & Expression": { color: "var(--dom-visual)", short: "Visual & Audio" },
  "Food, Home & Practical": { color: "var(--dom-food)", short: "Food & Practical" },
};

// Second-level groups shown under a selected domain. Domains not listed have none.
export const SUBDOMAINS = {
  "Puzzles & Games": ["Logic & Word Puzzles", "Board, Card & Tile", "Video Games", "Roleplay & Social"],
  "Physical & Dexterity": ["Ball, Racket & Team Sports", "Fitness & Movement", "Dance", "Martial Arts & Combat", "Skill Toys & Circus", "Wheels, Water & Endurance", "Target Sports"],
  "Outdoors & Nature": ["Exploring & Places", "Wildlife & Nature Watching", "Sky & Weather", "Gardening & Conservation", "Animals Outdoors", "Fishing, Foraging & Searching", "Walking & Camping", "Water, Snow & Mountain", "Flying & Remote Control"],
  "Science, Observation & Learning": ["Science & Tech", "History & Heritage", "Language & Words", "Learning & Trivia", "Collecting & Spotting"],
  "Making, Fixing & Craft": ["Sculpture, Print & Decor", "Textiles & Fibre", "Paper & Books", "Wood, Metal, Stone & Jewellery", "Electronics & Tech", "Repair & Restoration", "Models & Miniatures"],
  "Visual, Audio & Expression": ["Art & Design", "Music", "Writing", "Performance", "Photo & Film", "Watching, Reading & Collecting"],
  "Food, Home & Practical": ["Cooking & Baking", "Fermenting & Preserving", "Drinks & Tasting", "Hosting & Community", "Plants & Growing", "Animals & Pets", "Home & Life Skills", "Scent, Soap & Self-care"],
};

export const DAILY_LIFE_LABEL = "Daily-life skill";
export const DAILY_LIFE_BADGE = `<span class="badge badge-daily">${DAILY_LIFE_LABEL}</span>`;

export const COST_LABELS = { free: "Free", low: "Low (<€30)", moderate: "Mod (€30–150)", high: "High (€150+)" };
export const COST_ORDER = { free: 0, low: 1, moderate: 2, high: 3 };
export const SETUP_LABELS = { quick: "Quick (<10m)", prep: "Some prep (10–30m)", heavy: "Heavy setup (30m+)" };
export const SETUP_SHORT = { quick: "Quick", prep: "Prep", heavy: "Heavy setup" };
export const SETUP_ORDER = { quick: 0, prep: 1, heavy: 2 };
export const SESSION_LABELS = {
  flexible: "Flexible (drop-in)",
  short: "Short (~30–60m)",
  block: "Block (1–3h)",
  "half-day": "Half-day (3–6h+)",
  "full-day": "Full day",
};
export const SESSION_SHORT = {
  flexible: "Flexible",
  short: "30–60m",
  block: "1–3h",
  "half-day": "3–6h+",
  "full-day": "Full day",
};
export const SESSION_ORDER = { flexible: 0, short: 1, block: 2, "half-day": 3, "full-day": 4 };
export const LEARNING_CURVE_LABELS = { easy: "Easy", moderate: "Moderate", steep: "Steep" };
export const LEARNING_CURVE_ORDER = { easy: 0, moderate: 1, steep: 2 };
export const CEILING_LABELS = { casual: "Casual", deep: "Deep", infinite: "Infinite" };
export const SETTING_LABELS = { "on-screen": "On-screen", indoors: "Indoors", outdoors: "Outdoors", hybrid: "Hybrid" };
export const WEATHER_LABELS = { "all-weather": "All-weather", "fair-weather": "Fair-weather", seasonal: "Seasonal" };
export const ACCESS_LABELS = { "no-car": "No car needed", car: "Car usually needed" };
export function formatAgeLegalBadge(ageLegal) {
  if (!ageLegal || typeof ageLegal !== "object") return "";
  if (Number.isInteger(ageLegal.minAge) && ageLegal.minAge >= 0) return `${ageLegal.minAge}+`;
  return "Legal note";
}
export const QUIZ_REJECTION_REASONS = {
  cost: "Too pricey",
  setup: "Too much setup",
  session: "Sessions too long",
  vibe: "Wrong energy/vibe",
  setting: "Not my setting",
  none: "Just not interested",
};

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function safeUrl(url) {
  if (!url) return "";
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
  } catch { return ""; }
}

export function domainColor(domain) { return DOMAIN_META[domain]?.color || "var(--accent)"; }
export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function formatShortDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

let toastTimer = null;
let activeUndoFn = null;

export function showToast(message, onUndo = null) {
  const toast = document.getElementById("toast");
  const msg = document.getElementById("toast-msg");
  const undoBtn = document.getElementById("toast-undo");
  if (!toast || !msg || !undoBtn) return;
  clearTimeout(toastTimer);
  (document.querySelector?.("dialog[open]") || document.body)?.appendChild(toast);
  msg.textContent = message;
  activeUndoFn = onUndo;
  undoBtn.classList.toggle("hidden", !onUndo);
  toast.classList.remove("hidden");
  toastTimer = setTimeout(() => { toast.classList.add("hidden"); activeUndoFn = null; }, 4500);
}

export function triggerToastUndo() {
  if (typeof activeUndoFn === "function") {
    const fn = activeUndoFn;
    activeUndoFn = null;
    fn();
  }
  const toast = document.getElementById("toast");
  if (toast) toast.classList.add("hidden");
}

export function downloadTextFile(filename, content, mime = "application/json") {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}

// Re-rendering replaces the focused control, so remember how to find it again.
const FOCUS_ATTRS = [
  "data-action", "data-drawer-action", "data-drawer-more-toggle", "data-int-status", "data-int-save-pick",
  "data-compare-star", "data-compare-remove", "data-compare-open", "data-quiz-single", "data-quiz-multi",
  "data-quiz-star", "data-quiz-dismiss", "data-quiz-reject-reason", "data-quiz-goto-step", "data-quiz-next",
  "data-quiz-prev", "data-domain-chip", "data-subdomain-chip", "data-rate", "data-clear-filter",
  "data-int-theme", "data-int-status-tab", "data-int-layout", "data-int-filters-toggle", "data-int-link-done",
  "data-int-link-remove", "data-int-open", "data-open-location-modal", "data-open-log", "data-edit-session",
  "data-delete-session", "data-open-picker", "data-open-hobby", "data-int-random", "data-int-reset",
  "data-int-queue-mark-all", "data-int-queue-clear-done", "data-explore-more", "data-explore-all",
  "data-open-useful", "data-open-hobby-page", "data-own-item", "data-quiz-show-results", "data-quiz-retake", "data-quiz-compare-top", "data-quiz-reset-feedback",
];
// Extra attributes that tell apart controls sharing the attribute above.
const FOCUS_QUALIFIERS = ["data-val", "data-int-id", "data-pick-url", "data-hobby-id", "data-nearby-target"];
// Rows and cards that own controls which don't carry their own id.
const FOCUS_HOSTS = ["data-hobby-id", "data-int-open", "data-open-hobby"];

function attrSelector(name, value) {
  return `[${name}="${String(value).replace(/["\\]/g, "\\$&")}"]`;
}

export function focusKey(el) {
  if (!el?.getAttribute) return null;
  if (el.id) return { selector: attrSelector("id", el.id) };
  const container = el.parentElement?.closest("[id]");
  const scope = container ? `${attrSelector("id", container.id)} ` : "";
  const host = el.parentElement?.closest(FOCUS_HOSTS.map((a) => `[${a}]`).join(","));
  const hostAttr = host && FOCUS_HOSTS.find((a) => host.hasAttribute(a));
  const prefix = scope + (hostAttr ? `${attrSelector(hostAttr, host.getAttribute(hostAttr))} ` : "");

  let kind = FOCUS_ATTRS.find((a) => el.hasAttribute(a));
  let own = kind ? attrSelector(kind, el.getAttribute(kind)) : "";
  if (!own && el.classList.contains("card-primary-btn")) own = ".card-primary-btn";
  if (!own) return null;
  for (const q of FOCUS_QUALIFIERS) {
    if (q !== kind && el.hasAttribute(q)) own += attrSelector(q, el.getAttribute(q));
  }
  // If the control is gone (dismissed, deleted), its neighbour takes the same position.
  const group = scope + (kind ? `[${kind}]` : own);
  const index = Array.from(el.ownerDocument.querySelectorAll(group)).indexOf(el);
  return { selector: prefix + own, group, index };
}

export function restoreFocusKey(key, root = document) {
  if (!key) return false;
  let target = root.querySelector(key.selector);
  if (!target && key.group) {
    const siblings = root.querySelectorAll(key.group);
    target = siblings[Math.min(key.index, siblings.length - 1)] || null;
  }
  if (!target?.focus) return false;
  target.focus({ preventScroll: true });
  return true;
}

// Tab order wraps inside an open side panel instead of escaping behind its backdrop.
export function trapTarget(items, current, backwards) {
  if (!items.length) return null;
  const i = items.indexOf(current);
  if (i === -1) return backwards ? items[items.length - 1] : items[0];
  if (backwards && i === 0) return items[items.length - 1];
  if (!backwards && i === items.length - 1) return items[0];
  return null;
}
