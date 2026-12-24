// The comparison tray and pop-up.

import { escapeHtml } from "../utils.js";
import { renderCompareModalBody } from "../views/catalog.js";
import { openDrawer } from "./navigation.js";
import { app, allHobbies } from "./context.js";
import { mutateState, toggleSaved, toggleCompare } from "./actions.js";

export function renderCompareTray() {
  const tray = document.getElementById("compare-tray");
  const countEl = document.getElementById("compare-count");
  const itemsEl = document.getElementById("compare-tray-items");
  if (!tray || !countEl || !itemsEl) return;

  const byId = new Map(allHobbies().map((h) => [h.id, h]));
  const selected = (app.state.compare || []).map((id) => byId.get(id)).filter(Boolean);
  if (selected.length === 0) {
    tray.classList.add("hidden");
    return;
  }
  tray.classList.remove("hidden");
  countEl.textContent = `${selected.length} / 4`;
  itemsEl.innerHTML = selected.map((h) => `
    <span class="compare-chip">
      <span>${escapeHtml(h.name)}</span>
      <button type="button" data-compare-remove="${escapeHtml(h.id)}" aria-label="Remove ${escapeHtml(h.name)}">✕</button>
    </span>`).join("");

  const openBtn = document.getElementById("compare-open-btn");
  if (openBtn) openBtn.disabled = selected.length < 2;
}

export function openCompareModal() {
  const byId = new Map(allHobbies().map((h) => [h.id, h]));
  const selected = (app.state.compare || []).map((id) => byId.get(id)).filter(Boolean);
  renderCompareModalBody(document.getElementById("compare-modal-body"), selected, app.state);
  const dlg = document.getElementById("compare-modal");
  if (!dlg.open) dlg.showModal();
}

export function refreshCompareModalIfOpen() {
  const dlg = document.getElementById("compare-modal");
  if (dlg?.open) openCompareModal();
}

export function wireCompare() {
  document.getElementById("compare-tray").addEventListener("click", (e) => {
    const rem = e.target.closest("[data-compare-remove]");
    if (rem) { toggleCompare(rem.dataset.compareRemove); return; }
    if (e.target.closest("#compare-open-btn")) { openCompareModal(); return; }
    if (e.target.closest("#compare-clear-btn")) {
      const first = app.state.compare[0];
      mutateState("Clear comparison", (s) => { s.compare = []; }, { allowUndo: false });
      document.querySelector(`[data-view-panel="${app.activeView}"] [data-hobby-id="${first}"] [data-action="compare"]`)?.focus({ preventScroll: true });
    }
  });
  document.getElementById("compare-modal-body").addEventListener("click", (e) => {
    const rem = e.target.closest("[data-compare-remove]");
    if (rem) { toggleCompare(rem.dataset.compareRemove); return; }
    const openBtn = e.target.closest("[data-compare-open]");
    if (openBtn) { document.getElementById("compare-modal").close(); openDrawer(openBtn.dataset.compareOpen); return; }
    const starBtn = e.target.closest("[data-compare-star]");
    if (starBtn) { toggleSaved(starBtn.dataset.compareStar); }
  });
  document.getElementById("compare-modal-clear").addEventListener("click", () => {
    mutateState("Clear comparison", (s) => { s.compare = []; }, { allowUndo: false });
    document.getElementById("compare-modal").close();
  });
}
