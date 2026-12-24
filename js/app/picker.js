// Pick for Me.

import { costLabel, SETTING_LABELS, SETUP_SHORT, SESSION_SHORT, escapeHtml, DAILY_LIFE_BADGE } from "../utils.js";
import { renderHobbyIconTile } from "../icons.js";
import { MAX_RECENT_PICKS } from "../state.js";
import { pickContextHobby } from "../engine.js";
import { openDrawer } from "./navigation.js";
import { app, funHobbies, keepThroughUndo } from "./context.js";
import { toggleSaved } from "./actions.js";

let pickerMode = "surprise";

function syncPickerModeUi() {
  const benchBtn = document.getElementById("picker-mode-bench");
  const surpriseBtn = document.getElementById("picker-mode-surprise");
  if (benchBtn) {
    const isBench = pickerMode === "bench";
    benchBtn.classList.toggle("active", isBench);
    benchBtn.setAttribute("aria-pressed", String(isBench));
  }
  if (surpriseBtn) {
    const isSurprise = pickerMode === "surprise";
    surpriseBtn.classList.toggle("active", isSurprise);
    surpriseBtn.setAttribute("aria-pressed", String(isSurprise));
  }
}

function renderPickerResult() {
  const out = document.getElementById("picker-result");
  if (!out) return;
  const maxTime = document.getElementById("picker-time")?.value || "short";
  const energy = document.getElementById("picker-energy")?.value || "all";
  const setting = document.getElementById("picker-setting")?.value || "all";
  const atHome = Boolean(document.getElementById("picker-at-home")?.checked);
  const freeOnly = Boolean(document.getElementById("picker-free-only")?.checked);
  const { hobby: h, source, poolSize } = pickContextHobby(funHobbies(), app.state, app.filters, {
    mode: pickerMode,
    maxTime,
    energy,
    setting,
    atHome,
    freeOnly,
    recentIds: app.state.recentPicks,
  });
  if (!h) {
    const emptyMsg = pickerMode === "bench"
      ? "Nothing you have saved fits that. Loosen a choice, or switch to Something new."
      : "Nothing new fits that. Try more time, any energy or anywhere.";
    out.innerHTML = `<p style="margin:0;color:var(--muted);font-size:0.86rem">${escapeHtml(emptyMsg)}</p>`;
    return;
  }
  keepThroughUndo((s) => {
    const prev = Array.isArray(s.recentPicks) ? s.recentPicks : [];
    s.recentPicks = [h.id, ...prev.filter((id) => id !== h.id)].slice(0, MAX_RECENT_PICKS);
  });
  const isStarred = app.state.shortlisted.includes(h.id);
  const sourceLabel = source !== "stack" ? "New to you" : isStarred ? "One you saved" : "One you’re doing";
  out.innerHTML = `
    <div class="picker-result-head">
      <div class="picker-result-title-row">
        ${renderHobbyIconTile(h, "icon-tile-md")}
        <div>
          <h3 class="picker-result-name">${escapeHtml(h.name)}</h3>
          <p class="picker-result-tagline">${escapeHtml(h.tagline)}</p>
        </div>
      </div>
      <span class="badge">${escapeHtml(sourceLabel)}</span>
    </div>
    <div class="pill-group">
      <span class="badge ${h.cost === "free" ? "badge-free" : ""}">${escapeHtml(costLabel(h))}</span>
      <span class="badge">${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</span>
      ${h.location?.required ? `<span class="badge badge-venue">Venue</span>` : ""}
      ${h.dailyLife ? DAILY_LIFE_BADGE : ""}
      ${h.setup ? `<span class="badge">${escapeHtml(SETUP_SHORT[h.setup] || h.setup)}</span>` : ""}
      ${h.session ? `<span class="badge tabular">${escapeHtml(SESSION_SHORT[h.session] || h.session)}</span>` : ""}
      <span class="hairline-meta tabular">1 of ${poolSize}</span>
    </div>
    <div class="pill-group">
      <button type="button" class="btn btn-sm btn-solid" data-picker-open="${escapeHtml(h.id)}">Open</button>
      <button type="button" class="btn btn-sm ${isStarred ? "btn-primary" : ""}" data-picker-star="${escapeHtml(h.id)}" aria-pressed="${isStarred}">${isStarred ? "★ Saved" : "☆ Save"}</button>
    </div>`;
}

export function syncPickerStar() {
  const btn = document.querySelector("#picker-result [data-picker-star]");
  if (!btn) return;
  const starred = app.state.shortlisted.includes(btn.dataset.pickerStar);
  btn.classList.toggle("btn-primary", starred);
  btn.setAttribute("aria-pressed", String(starred));
  btn.textContent = starred ? "★ Saved" : "☆ Save";
}

export function openPickerModal(defaultMode = "surprise") {
  pickerMode = defaultMode === "bench" ? "bench" : "surprise";
  syncPickerModeUi();
  renderPickerResult();
  const dlg = document.getElementById("picker-modal");
  if (dlg && !dlg.open) dlg.showModal();
}

export function wirePicker() {
  document.getElementById("open-picker-btn")?.addEventListener("click", () => openPickerModal("surprise"));
  document.getElementById("picker-reroll-btn")?.addEventListener("click", renderPickerResult);
  ["picker-mode-bench", "picker-mode-surprise"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", (e) => {
      const next = e.currentTarget?.dataset?.pickerMode;
      if (next !== "bench" && next !== "surprise") return;
      pickerMode = next;
      syncPickerModeUi();
      renderPickerResult();
    });
  });
  ["picker-time", "picker-energy", "picker-setting", "picker-at-home", "picker-free-only"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderPickerResult);
  });
  document.getElementById("picker-result")?.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-picker-open]");
    if (openBtn) { document.getElementById("picker-modal").close(); openDrawer(openBtn.dataset.pickerOpen); return; }
    const starBtn = e.target.closest("[data-picker-star]");
    if (starBtn) {
      const hid = starBtn.dataset.pickerStar;
      toggleSaved(hid);
    }
  });
}
