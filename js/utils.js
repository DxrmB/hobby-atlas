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

export const COST_LABELS = { free: "Free", low: "Low (<€30)", moderate: "Mod (€30–150)", high: "High (€150+)" };
export const COST_ORDER = { free: 0, low: 1, moderate: 2, high: 3 };
export const SETTING_LABELS = { "on-screen": "On-screen", indoors: "Indoors", outdoors: "Outdoors", hybrid: "Hybrid" };
export const COMMITMENT_LABELS = { zero: "Zero commitment", light: "Light routine", ongoing: "Ongoing" };
export const GEAR_LABELS = {
  none: "No gear needed",
  everyday: "Everyday items",
  digital: "Computer / phone",
  dedicated: "Starter gear",
};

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
export function coverStyle(h) {
  let n = 7;
  for (const ch of String(h.id)) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  const x = 12 + (n % 62), y = 8 + ((n >>> 6) % 46);
  return `--c:${domainColor(h.domain)};--x:${x}%;--y:${y}%;--x2:${100 - x}%;--y2:${100 - y + 10}%`;
}
export function coverGlyph(h) { return escapeHtml(String(h.name || "?").trim().charAt(0).toUpperCase()); }
export function coverImg(h) {
  if (String(h.id).startsWith("custom-")) return "";
  return `<img class="cover-img" src="./img/${encodeURIComponent(h.id)}.jpg" alt="" loading="lazy" decoding="async" onerror="this.remove()" />`;
}
export function formatSession(range) { return Array.isArray(range) && range.length >= 2 ? `${range[0]}–${range[1]}m` : "10–30m"; }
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
  return false;
}

export function downloadTextFile(filename, content, mime = "application/json") {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
