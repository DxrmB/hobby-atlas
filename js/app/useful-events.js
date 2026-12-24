// The Useful view.

import { getUsefulProgress, renderUsefulResults, setUsefulTick } from "../views/useful.js";
import { renderAll } from "./render.js";
import { openUsefulDrawer } from "./navigation.js";
import { app, usefulItems, getUsefulItem, usefulView } from "./context.js";
import { mutateState } from "./actions.js";

export function wireUseful() {
  const usefulRoot = document.getElementById("useful-root");
  usefulRoot.addEventListener("input", (e) => {
    if (e.target.id !== "useful-search") return;
    app.usefulQuery = e.target.value;
    renderUsefulResults(usefulRoot, usefulItems(), app.state, app.usefulQuery, usefulView());
  });
  usefulRoot.addEventListener("click", (e) => {
    const row = e.target.closest("[data-open-useful]");
    if (row) { openUsefulDrawer(row.dataset.openUseful); return; }
    if (e.target.closest("[data-useful-carry-more]")) {
      app.usefulAllStarted = !app.usefulAllStarted;
      renderAll();
      return;
    }
    const areaBtn = e.target.closest("[data-useful-area]");
    if (!areaBtn) return;
    app.usefulArea = areaBtn.dataset.usefulArea;
    const fromChips = Boolean(areaBtn.closest("#useful-chips"));
    renderAll();
    // "Show all" sits down the page and is gone afterwards: go back up to the chips.
    if (!fromChips) {
      window.scrollTo({ top: 0, behavior: "instant" });
      usefulRoot.querySelector("#useful-chips .chip.active")?.focus({ preventScroll: true });
    }
  });
  usefulRoot.addEventListener("change", (e) => {
    const box = e.target.closest("[data-carry-tick]");
    if (!box) return;
    const { carryTick: id, tickItem: itemId } = box.dataset;
    const item = getUsefulItem(id);
    if (!item) return;
    const { done, total } = getUsefulProgress(item, app.state);
    // The next step takes this box's place, so offer a way back.
    mutateState(`tick on ${item.name}`, (s) => setUsefulTick(s, id, itemId, true, { bump: false }), {
      toast: done + 1 === total ? `All of ${item.name} ticked. Nice work.` : `Ticked: ${item.name}`,
    });
    if (document.activeElement === document.body) usefulRoot.querySelector("#useful-chips .chip.active")?.focus({ preventScroll: true });
  });
}
