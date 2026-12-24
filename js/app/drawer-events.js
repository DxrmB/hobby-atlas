// Clicks and typing inside the side panel.

import { createDefaultFilters } from "../state.js";
import { EXPLORE_PAGE_SIZE } from "../views/catalog.js";
import { setUsefulTick } from "../views/useful.js";
import { renderAll } from "./render.js";
import { switchView, openDrawer, openUsefulDrawer, openInterestDrawer, closeDrawer, sharePanel } from "./navigation.js";
import { app, keepThroughUndo } from "./context.js";
import {
  mutateState, toggleListMember, toggleSaved, toggleCompare, dismissHobby, toggleActive, setInterestStatus,
} from "./actions.js";
import { setDrawerFooterMenuOpen, focusActiveFilter } from "./chrome.js";
import { openLocationModal, runNearbyLookup } from "./nearby.js";
import { notePickOpened, togglePickDone, toggleQueuedPick } from "./interest-events.js";
import { openLogSessionModal } from "./session-dialogs.js";

export function wireDrawer() {
  document.getElementById("detail-drawer").addEventListener("click", (e) => {
    const share = e.target.closest("[data-share]");
    if (share) sharePanel(share.dataset.share, share.dataset.shareId);
  });
  document.getElementById("drawer-close").addEventListener("click", closeDrawer);
  document.getElementById("drawer-back").addEventListener("click", () => window.history.back());
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);
  document.getElementById("detail-drawer").addEventListener("click", (e) => {
    const simBtn = e.target.closest("[data-find-similar]");
    if (simBtn) {
      const targetId = simBtn.dataset.findSimilar;
      app.filters = createDefaultFilters();
      app.filters.similarTo = targetId;
      app.exploreLimit = EXPLORE_PAGE_SIZE;
      switchView("explore", { newStep: true });
      focusActiveFilter();
      return;
    }
    if (!e.target.closest(".drawer-footer-more-wrap")) setDrawerFooterMenuOpen(false);
  });
  // Buttons that switch between a hobby page and its Useful page.
  document.getElementById("detail-drawer").addEventListener("click", (e) => {
    const toUseful = e.target.closest("[data-open-useful]");
    if (toUseful) { openUsefulDrawer(toUseful.dataset.openUseful); return; }
    const toHobby = e.target.closest("[data-open-hobby-page]");
    if (toHobby) openDrawer(toHobby.dataset.openHobbyPage, { hobbyPage: true });
  });
  document.getElementById("drawer-body").addEventListener("change", (e) => {
    const box = e.target.closest("[data-useful-tick]");
    if (!box || !app.openUsefulId) return;
    const id = app.openUsefulId;
    const itemId = box.dataset.usefulTick;
    const on = box.checked;
    keepThroughUndo((s) => setUsefulTick(s, id, itemId, on));
    renderAll();
  });
  document.getElementById("drawer-body").addEventListener("click", (e) => {
    if (app.openInterestId) {
      const pickLink = e.target.closest("[data-int-pick-link]");
      if (pickLink) { notePickOpened(pickLink.dataset.pickUrl); return; }
      const pickDone = e.target.closest("[data-int-pick-done]");
      if (pickDone) { togglePickDone(pickDone.dataset.pickUrl); return; }
      const savePick = e.target.closest("[data-int-save-pick]");
      if (savePick) { toggleQueuedPick(savePick.dataset); return; }
      const relInt = e.target.closest("[data-int-open-rel]");
      if (relInt) { openInterestDrawer(relInt.dataset.intOpenRel); return; }
      const relHobby = e.target.closest("[data-open-hobby]");
      if (relHobby) { openDrawer(relHobby.dataset.openHobby); return; }
      return;
    }
    if (!app.openHobbyId) return;
    if (e.target.closest("[data-open-location-modal]")) { openLocationModal(); return; }
    const nearbyBtn = e.target.closest("[data-find-nearby]");
    if (nearbyBtn) { runNearbyLookup(nearbyBtn.dataset.findNearby, nearbyBtn.dataset.nearbyTarget || "primary"); return; }
    const relInterest = e.target.closest("[data-open-interest]");
    if (relInterest) { openInterestDrawer(relInterest.dataset.openInterest); return; }
    const rateBtn = e.target.closest("[data-rate]");
    if (rateBtn) {
      const val = Number(rateBtn.dataset.rate);
      const id = app.openHobbyId;
      const next = app.state.ratings[id] === val ? 0 : val;
      mutateState(`Rate hobby ${val}/5`, (s) => { s.ratings[id] = next; }, { allowUndo: false });
      return;
    }
    const relBtn = e.target.closest("[data-open-related]");
    if (relBtn) { openDrawer(relBtn.dataset.openRelated); return; }
    const tagBtn = e.target.closest("[data-filter-tag]");
    if (tagBtn) {
      app.filters = createDefaultFilters();
      app.filters.tag = tagBtn.dataset.filterTag;
      app.exploreLimit = EXPLORE_PAGE_SIZE;
      switchView("explore", { newStep: true });
      focusActiveFilter();
      return;
    }
    const logBtn = e.target.closest("[data-open-log]");
    if (logBtn) { openLogSessionModal(logBtn.dataset.openLog, 15); }
  });
  // A middle click opens a pick too.
  for (const id of ["drawer-body", "interests-root", "home-root", "bench-root"]) {
    document.getElementById(id).addEventListener("auxclick", (e) => {
      const link = e.button === 1 && e.target.closest("[data-int-pick-link]");
      if (link) notePickOpened(link.dataset.pickUrl);
    });
  }
  // "toggle" does not bubble, so listen on the way down.
  document.getElementById("drawer-body").addEventListener("toggle", (e) => {
    const group = e.target.dataset?.intGroup;
    if (!group) return;
    if (e.target.open) app.interestOpenGroups.add(group);
    else app.interestOpenGroups.delete(group);
  }, true);
  document.getElementById("drawer-body").addEventListener("input", (e) => {
    const text = e.target.value;
    if (e.target.id === "drawer-note-input" && app.openHobbyId) {
      const id = app.openHobbyId;
      keepThroughUndo((s) => { s.notes[id] = text; });
    }
    if (e.target.id === "useful-note-input" && app.openUsefulId) {
      const id = app.openUsefulId;
      keepThroughUndo((s) => { s.notes[id] = text; });
    }
    if (e.target.id === "int-note-input" && app.openInterestId) {
      const id = app.openInterestId;
      keepThroughUndo((s) => { s.interests.notes[id] = text; });
    }
  });
  document.getElementById("drawer-footer").addEventListener("click", (e) => {
    if (app.openInterestId) {
      const intBtn = e.target.closest("[data-int-status]");
      if (intBtn) setInterestStatus(intBtn.dataset.intId, intBtn.dataset.intStatus);
      return;
    }
    const moreBtn = e.target.closest("[data-drawer-more-toggle]");
    if (moreBtn) {
      const menu = document.querySelector("#drawer-footer-menu");
      setDrawerFooterMenuOpen(!menu?.classList.contains("open"));
      return;
    }
    const btn = e.target.closest("[data-drawer-action]");
    // A skill page has the one button.
    if (app.openUsefulId) {
      if (btn?.dataset.drawerAction === "star") toggleSaved(app.openUsefulId);
      return;
    }
    if (!btn || !app.openHobbyId) return;
    // On phones the menu closes over this button, so hand focus to its toggle first.
    if (btn.closest("#drawer-footer-menu.open")) document.querySelector("[data-drawer-more-toggle]")?.focus({ preventScroll: true });
    setDrawerFooterMenuOpen(false);
    const act = btn.dataset.drawerAction;
    if (act === "active") toggleActive(app.openHobbyId);
    if (act === "star") toggleSaved(app.openHobbyId);
    if (act === "tried") toggleListMember("tried", app.openHobbyId, "Marked tried", "Unmarked tried");
    if (act === "compare") toggleCompare(app.openHobbyId);
    if (act === "dismiss") dismissHobby(app.openHobbyId);
  });
}
