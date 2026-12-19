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
export const COMMITMENT_LABELS = { zero: "Zero commitment", light: "Light routine", ongoing: "Ongoing" };
export const GEAR_LABELS = {
  none: "No gear needed",
  everyday: "Everyday items",
  digital: "Computer / phone",
  dedicated: "Starter gear",
  owned: "Ready with my gear",
};
export const QUIZ_REJECTION_REASONS = {
  cost: "Too pricey",
  setup: "Too much setup/time",
  vibe: "Wrong energy/vibe",
  setting: "Not my setting",
  none: "Just not interested",
};
export const PROJECT_STATUS_LABELS = {
  idea: "Idea",
  active: "In progress",
  done: "Done",
};
export const GEAR_PRIORITY_LABELS = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export function formatEur(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "€0";
  return Number.isInteger(n) ? `€${n}` : `€${n.toFixed(2)}`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function csvCell(value) {
  const str = String(value ?? "").replaceAll('"', '""');
  return `"${str}"`;
}

export function safeUrl(url) {
  if (!url) return "";
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
  } catch { return ""; }
}

export function domainColor(domain) { return DOMAIN_META[domain]?.color || "var(--accent)"; }
export function formatTimer(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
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

export function playTimerChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.48);
    });
    setTimeout(() => { ctx.close().catch(() => {}); }, 900);
  } catch {}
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

export async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  throw new Error("Clipboard unavailable");
}

export function downloadTextFile(filename, content, mime = "application/json") {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
