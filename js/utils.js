export const DOMAIN_META = {
  "Logic, Math & Computing": { color: "var(--dom-logic)", short: "Logic & Code" },
  "Puzzles & Games": { color: "var(--dom-puzzles)", short: "Puzzles & Games" },
  "Sport & Fitness": { color: "var(--dom-physical)", short: "Sport & Fitness" },
  "Dance & Circus": { color: "var(--dom-dance)", short: "Dance & Circus" },
  "Outdoors & Nature": { color: "var(--dom-outdoors)", short: "Outdoors" },
  "Science": { color: "var(--dom-science)", short: "Science" },
  "History, Language & Collecting": { color: "var(--dom-history)", short: "History & Language" },
  "Making, Fixing & Craft": { color: "var(--dom-making)", short: "Making & Craft" },
  "Art, Photo & Writing": { color: "var(--dom-visual)", short: "Art & Writing" },
  "Music & Performance": { color: "var(--dom-music)", short: "Music & Stage" },
  "Watching & Reading": { color: "var(--dom-watching)", short: "Watch & Read" },
  "Food & Drink": { color: "var(--dom-food)", short: "Food & Drink" },
  "Home, Garden & Pets": { color: "var(--dom-home)", short: "Home & Garden" },
};

// Second-level groups shown under a selected domain. Domains not listed have none.
export const SUBDOMAINS = {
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
};

// Domain names used before 23 Dec 2026, for saved quizzes, custom entries and shared links.
export const LEGACY_DOMAINS = {
  "Physical & Dexterity": ["Sport & Fitness", "Dance & Circus"],
  "Science, Observation & Learning": ["Science", "History, Language & Collecting"],
  "Visual, Audio & Expression": ["Art, Photo & Writing", "Music & Performance", "Watching & Reading"],
  "Food, Home & Practical": ["Food & Drink", "Home, Garden & Pets"],
};

export function domainOfSubdomain(sub) {
  return Object.keys(SUBDOMAINS).find((d) => SUBDOMAINS[d].includes(sub)) || null;
}

export const DAILY_LIFE_LABEL = "Daily-life skill";
export const DAILY_LIFE_BADGE = `<span class="badge badge-daily">${DAILY_LIFE_LABEL}</span>`;

export const COST_LABELS = { free: "Free", low: "Under €30", moderate: "€30–150", high: "€150+" };
// What it really costs to start, never just the band: "€0–120 + monthly".
export function costLabel(h) {
  if (h.cost === "free") return "Free";
  const c = h.costBreakdown;
  if (!c?.startup) return COST_LABELS[h.cost] || h.cost;
  if (!c.startupEurMax && c.monthlyEurMax) return `${c.monthly} a month`;
  return c.monthlyEurMin > 0 ? `${c.startup} + monthly` : c.startup;
}
export const COST_ORDER = { free: 0, low: 1, moderate: 2, high: 3 };
export const SETUP_LABELS = { quick: "Quick (<10m)", prep: "Some prep (10–30m)", heavy: "Heavy setup (30m+)" };
export const SETUP_SHORT = { quick: "Quick", prep: "Some setup", heavy: "Heavy setup" };
export const SETUP_ORDER = { quick: 0, prep: 1, heavy: 2 };
export const SESSION_LABELS = {
  flexible: "Flexible (drop-in)",
  short: "Short (~30–60m)",
  block: "Block (1–3h)",
  "half-day": "Half-day (3–6h+)",
  "full-day": "Full day",
};
export const SESSION_SHORT = {
  flexible: "Stop any time",
  short: "30–60m",
  block: "1–3h",
  "half-day": "3–6h+",
  "full-day": "Full day",
};
export const SESSION_ORDER = { flexible: 0, short: 1, block: 2, "half-day": 3, "full-day": 4 };
export const LEARNING_CURVE_LABELS = { easy: "Easy", moderate: "Moderate", steep: "Steep" };
export const LEARNING_CURVE_ORDER = { easy: 0, moderate: 1, steep: 2 };
export const CEILING_LABELS = { casual: "Simple to master", deep: "Lots to learn", infinite: "Endless to learn" };
// The learning curve in words a newcomer would use.
export const EASE_LABELS = { easy: "Easy to start", moderate: "Takes some practice", steep: "Hard at first" };
export const SETTING_LABELS = { "on-screen": "On a screen", indoors: "Indoors", outdoors: "Outdoors", hybrid: "Indoors or out" };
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
let announceTimer = null;

function hideToast() {
  document.getElementById("toast")?.classList.add("hidden");
  activeUndoFn = null;
}

// Stays up while the pointer or keyboard is on it, so Undo doesn't vanish mid-reach.
function armToast(ms) {
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (document.getElementById("toast")?.matches?.(":hover, :focus-within")) armToast(1500);
    else hideToast();
  }, ms);
}

export function showToast(message, onUndo = null) {
  const toast = document.getElementById("toast");
  const msg = document.getElementById("toast-msg");
  const undoBtn = document.getElementById("toast-undo");
  if (!toast || !msg || !undoBtn) return;
  const host = document.querySelector?.("dialog[open]") || document.body;
  host?.appendChild(toast);
  msg.textContent = message;
  activeUndoFn = onUndo;
  undoBtn.classList.toggle("hidden", !onUndo);
  toast.classList.remove("hidden");
  armToast(onUndo ? 9000 : 4500);
  // Screen readers ignore text that appears with its box, so announce it from one that is always there.
  const announce = document.getElementById("toast-announce");
  if (!announce) return;
  host?.appendChild(announce);
  announce.textContent = "";
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { announce.textContent = onUndo ? `${message}. Press Control Z to undo.` : message; }, 60);
}

export function triggerToastUndo() {
  const fn = activeUndoFn;
  // Hide first: the undo shows its own "Undid" message.
  hideToast();
  if (typeof fn === "function") fn();
}

// A summary's own safety sentence, so it can be shown as a callout. Display only.
const SAFETY_LABEL_RE = /(^|[.!?]['"’”)]?\s+)([^.!?:]{0,55}safety[^.!?:]{0,30}):\s*/i;
// Words capitalised for emphasis read as shouting; real acronyms stay as they are.
const SHOUTED_RE = /\b(NEVER|ALWAYS|AND|ALL|BEFORE|SPONTANEOUSLY|COMBUST|HIGH|CHEMICAL|CAUTION|INTO|NOT|NO|BATTERY)\b/g;

export function splitSafety(summary) {
  const full = String(summary || "");
  const m = full.match(SAFETY_LABEL_RE);
  if (!m) return { text: full, title: "", note: "" };
  const label = m[2].trim();
  const calm = full.slice(m.index + m[0].length).trim().replace(SHOUTED_RE, (word, _group, at, all) => (
    /(^|[.!?]\s+)$/.test(all.slice(0, at)) ? word[0] + word.slice(1).toLowerCase() : word.toLowerCase()
  ));
  // "For meat jerky, food safety comes first: …" keeps what it is about.
  const about = label.includes(",") ? `${label.slice(0, label.indexOf(","))}: ` : "";
  const note = about ? about + calm : calm.charAt(0).toUpperCase() + calm.slice(1);
  const title = /critical/i.test(label) ? "Important safety"
    : /gear/i.test(label) ? "Safety gear"
      : /legal/i.test(label) ? "Safety and the law"
        : /ethic|etiquette|rules/i.test(label) ? "Safety and good manners"
          : "Stay safe";
  return { text: (full.slice(0, m.index) + m[1].trim()).trim(), title, note };
}

export function renderSummaryHtml(summary, className) {
  const { text, title, note } = splitSafety(summary);
  return (text ? `<p class="${escapeHtml(className)}">${escapeHtml(text)}</p>` : "")
    + (note ? `<div class="safety-note" role="note"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>` : "");
}

export function renderShareButton(kind, id) {
  return `<button type="button" class="btn btn-sm" data-share="${escapeHtml(kind)}" data-share-id="${escapeHtml(id)}">Share</button>`;
}

// The phone's share sheet where there is one, otherwise the clipboard.
export async function shareLink({ title, text, url }, nav = globalThis.navigator, doc = globalThis.document) {
  if (nav?.share) {
    try {
      await nav.share(url ? { title, text, url } : { title, text });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
    }
  }
  const copy = url || `${title}: ${text}`;
  try {
    await nav.clipboard.writeText(copy);
    return "copied";
  } catch { /* no clipboard, e.g. plain http on a home network */ }
  if (!doc?.execCommand) return "failed";
  const box = doc.createElement("textarea");
  box.value = copy;
  box.setAttribute("readonly", "");
  doc.body.appendChild(box);
  box.select();
  const ok = doc.execCommand("copy");
  box.remove();
  return ok ? "copied" : "failed";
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
  "data-int-for-you", "data-int-theme", "data-int-status-tab", "data-int-layout", "data-int-filters-toggle", "data-int-link-done",
  "data-int-link-remove", "data-int-open", "data-open-location-modal", "data-open-log", "data-edit-session",
  "data-delete-session", "data-open-picker", "data-open-hobby", "data-int-random", "data-int-reset",
  "data-int-queue-mark-all", "data-int-queue-clear-done", "data-explore-more", "data-explore-all",
  "data-int-kind", "data-int-another", "data-int-pick-link", "data-int-pick-done",
  "data-int-queue-open", "data-int-queue-back", "data-int-queue-later",
  "data-open-useful", "data-open-hobby-page", "data-own-item", "data-quiz-show-results", "data-quiz-retake", "data-quiz-compare-top", "data-quiz-reset-feedback",
  "data-useful-area", "data-carry-tick", "data-useful-carry-more",
  "data-share", "data-drop-filter", "data-try-search",
  "data-quiz-mood", "data-mini-answer", "data-mini-go", "data-mini-all", "data-quiz-adopt", "data-quiz-copy-link", "data-quiz-reject-cancel", "data-open-interest",
  "data-home-go", "data-home-time", "data-home-shuffle", "data-home-all", "data-home-try", "data-home-kind",
  "data-bench-go", "data-share-list", "data-list-add", "data-list-add-all", "data-list-close",
  "data-restore-id",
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
  if (el.id) {
    // A text box redrawn mid-sentence has to keep its cursor, not jump to the start.
    const caret = typeof el.selectionStart === "number"
      ? [el.selectionStart, el.selectionEnd, el.selectionDirection] : null;
    return { selector: attrSelector("id", el.id), ...(caret && { caret }) };
  }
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
  if (key.caret) target.setSelectionRange?.(...key.caret);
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
