// The Curious view.

import { todayIso, showToast } from "../utils.js";
import {
  createInterestFilters, filterInterests, renderInterestsResults, renderInterestsView, chooseInterestPick,
  interestPickStatus, markInterestOpened, setInterestFinished, rememberInterestOffer,
} from "../views/interests.js";
import { interestsUi, renderAll } from "./render.js";
import { openInterestDrawer } from "./navigation.js";
import { app, getInterestById, keepThroughUndo } from "./context.js";
import { mutateState, setInterestStatus } from "./actions.js";
import { captureFocus, restoreLostFocus } from "./chrome.js";

// The Interests view re-renders itself for tabs, layout and filters.
function rerenderInterests(root) {
  const key = captureFocus();
  renderInterestsView(root, app.interestsData, app.interestFilters, app.state, interestsUi());
  restoreLostFocus(key);
}

// Suggests one pick from the topics in view.
export function chooseForFreeTime(root, kind) {
  const pool = filterInterests(app.interestsData, app.interestFilters, app.state);
  const choice = chooseInterestPick(pool, app.state, kind, { current: app.interestChoice });
  if (!choice) { showToast("Nothing to pick there. Try another kind or clear a filter."); return; }
  app.interestChoice = { kind: choice.kind, interestId: choice.interestId, url: choice.url };
  keepThroughUndo((s) => rememberInterestOffer(s, choice.url, choice.reset));
  rerenderInterests(root);
  const said = document.getElementById("int-announce");
  const title = root.querySelector(".int-now-title")?.textContent;
  if (said && title) said.textContent = `${title}, from ${getInterestById(choice.interestId).name}`;
}

// Re-rendering inside the click would pull the link out of the page before it opens.
export function notePickOpened(url) {
  if (!url || app.state.interests.opened.includes(url)) return;
  keepThroughUndo((s) => markInterestOpened(s, url));
  setTimeout(renderAll, 0);
}

export function togglePickDone(url) {
  const done = interestPickStatus(url, app.state) !== "finished";
  mutateState(done ? "Mark as done" : "Mark as not done", (s) => setInterestFinished(s, url, done), { allowUndo: false });
}

export function toggleQueuedPick({ intSavePick: interestId, pickUrl: url, pickTitle: title, pickFormat }) {
  const format = pickFormat || "article";
  const exists = app.state.interests.savedLinks.some((l) => l.interestId === interestId && l.url === url);
  mutateState(exists ? "Remove saved link" : "Save link", (s) => {
    if (exists) {
      s.interests.savedLinks = s.interests.savedLinks.filter((l) => !(l.interestId === interestId && l.url === url));
    } else {
      s.interests.savedLinks.unshift({
        id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        interestId,
        title,
        url,
        format,
        done: false,
        savedAt: todayIso(),
      });
    }
  }, { toast: exists ? "Removed from saved links" : "Saved for later" });
}

// Opening or closing the queue removes the button that was used.
function showInterestStatus(root, status, focusSelector) {
  app.interestFilters = { ...createInterestFilters(), layout: app.interestFilters.layout, sort: app.interestFilters.sort, status };
  rerenderInterests(root);
  window.scrollTo({ top: 0, behavior: "instant" });
  // The way into an empty queue is not there, so fall back to the chooser.
  (root.querySelector(focusSelector) || root.querySelector("[data-int-kind]"))?.focus({ preventScroll: true });
}

export function wireInterests() {
  const intRoot = document.getElementById("interests-root");
  if (intRoot) {
    intRoot.addEventListener("input", (e) => {
      if (e.target.id === "int-search" && app.interestsData) {
        app.interestFilters.query = e.target.value;
        renderInterestsResults(intRoot, app.interestsData, app.interestFilters, app.state);
      }
    });
    intRoot.addEventListener("change", (e) => {
      if (!app.interestsData) return;
      if (e.target.id === "int-status") app.interestFilters.status = e.target.value;
      else if (e.target.id === "int-tone") app.interestFilters.tone = e.target.value;
      else if (e.target.id === "int-format") app.interestFilters.format = e.target.value;
      else if (e.target.id === "int-sort") app.interestFilters.sort = e.target.value;
      else return;
      rerenderInterests(intRoot);
    });
    intRoot.addEventListener("click", (e) => {
      if (!app.interestsData) return;
      if (e.target.closest("[data-int-filters-toggle]")) {
        app.interestsFiltersOpen = !app.interestsFiltersOpen;
        rerenderInterests(intRoot);
        return;
      }
      const pickLink = e.target.closest("[data-int-pick-link]");
      if (pickLink) { notePickOpened(pickLink.dataset.pickUrl); return; }
      const kindBtn = e.target.closest("[data-int-kind]");
      if (kindBtn) { chooseForFreeTime(intRoot, kindBtn.dataset.intKind); return; }
      if (e.target.closest("[data-int-another]")) { chooseForFreeTime(intRoot, app.interestChoice?.kind || "any"); return; }
      if (e.target.closest("[data-int-random]")) { chooseForFreeTime(intRoot, "any"); return; }
      const pickDone = e.target.closest("[data-int-pick-done]");
      if (pickDone) { togglePickDone(pickDone.dataset.pickUrl); return; }
      const savePick = e.target.closest("[data-int-save-pick]");
      if (savePick) { toggleQueuedPick(savePick.dataset); return; }
      if (e.target.closest("[data-int-queue-open]")) { showInterestStatus(intRoot, "queue", "[data-int-queue-back]"); return; }
      if (e.target.closest("[data-int-queue-back]")) { showInterestStatus(intRoot, "active", "[data-int-queue-open]"); return; }
      const laterBtn = e.target.closest("[data-int-queue-later]");
      if (laterBtn) {
        const lid = laterBtn.dataset.intQueueLater;
        mutateState("Move to later", (s) => {
          const links = s.interests.savedLinks;
          const i = links.findIndex((l) => l.id === lid);
          if (i >= 0) links.push(...links.splice(i, 1));
        }, { allowUndo: false });
        return;
      }
      if (e.target.closest("[data-int-queue-mark-all]")) {
        mutateState("Mark all saved links done", (s) => { for (const l of s.interests.savedLinks) setInterestFinished(s, l.url, true); }, { toast: "Marked all saved links done" });
        return;
      }
      if (e.target.closest("[data-int-queue-clear-done]")) {
        mutateState("Clear finished links", (s) => {
          // They stay marked as done in their topic after leaving the queue.
          for (const l of s.interests.savedLinks) if (l.done) setInterestFinished(s, l.url, true);
          s.interests.savedLinks = s.interests.savedLinks.filter((l) => !l.done);
        }, { toast: "Cleared completed links" });
        intRoot.querySelector("[data-int-queue-back]")?.focus({ preventScroll: true });
        return;
      }
      const doneLinkBtn = e.target.closest("[data-int-link-done]");
      if (doneLinkBtn) {
        const link = app.state.interests.savedLinks.find((l) => l.id === doneLinkBtn.dataset.intLinkDone);
        if (link) mutateState("Toggle saved link done", (s) => setInterestFinished(s, link.url, !link.done), { allowUndo: false });
        return;
      }
      const remLinkBtn = e.target.closest("[data-int-link-remove]");
      if (remLinkBtn) {
        const lid = remLinkBtn.dataset.intLinkRemove;
        mutateState("Remove saved link", (s) => {
          const gone = s.interests.savedLinks.find((l) => l.id === lid);
          if (gone?.done) setInterestFinished(s, gone.url, true);
          s.interests.savedLinks = s.interests.savedLinks.filter((l) => l.id !== lid);
        }, { toast: "Removed from saved links" });
        return;
      }
      const statusTab = e.target.closest("[data-int-status-tab]");
      if (statusTab) { app.interestFilters.status = statusTab.dataset.intStatusTab; rerenderInterests(intRoot); return; }
      const layoutBtn = e.target.closest("[data-int-layout]");
      if (layoutBtn) { app.interestFilters.layout = layoutBtn.dataset.intLayout === "grid" ? "grid" : "list"; rerenderInterests(intRoot); return; }
      const statusBtn = e.target.closest("[data-int-status]");
      if (statusBtn) { e.stopPropagation(); setInterestStatus(statusBtn.dataset.intId, statusBtn.dataset.intStatus); return; }
      const themeBtn = e.target.closest("[data-int-theme]");
      if (themeBtn) { const nextTheme = themeBtn.dataset.intTheme; app.interestFilters.theme = app.interestFilters.theme === nextTheme && nextTheme !== "all" ? "all" : nextTheme; app.interestChoice = null; renderAll(); return; }
      if (e.target.closest("[data-int-reset]")) { app.interestFilters = createInterestFilters(); renderAll(); return; }
      const card = e.target.closest("[data-int-open]");
      if (card) openInterestDrawer(card.dataset.intOpen);
    });
    intRoot.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (e.target.closest("button, a, input, select")) return;
      const card = e.target.closest("[data-int-open]");
      if (!card) return;
      e.preventDefault();
      openInterestDrawer(card.dataset.intOpen);
    });
  }
}
