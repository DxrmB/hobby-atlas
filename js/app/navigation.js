// Sections, the side panel, and Back and forward.

import { showToast, restoreFocusKey, shareLink } from "../utils.js";
import { createDefaultFilters, applyUrlToFilters, readUrlContext } from "../state.js";
import { EXPLORE_PAGE_SIZE, renderDetailDrawer } from "../views/catalog.js";
import { getQuizDraft } from "../views/quiz.js";
import { createInterestFilters, renderInterestDrawer } from "../views/interests.js";
import { getUsefulProgress, renderUsefulDrawer } from "../views/useful.js";
import { renderAll } from "./render.js";
import {
  app, funHobbies, getHobbyById, usefulItems, getUsefulItem, syncUrl, hasSavedData, getInterestById,
} from "./context.js";
import {
  focusQuizHeading, setFilterDrawerOpen, setMoreMenuOpen, focusIsLost, rescueFocus, focusViewHeading, captureFocus,
} from "./chrome.js";
import { currentNearbyFor } from "./nearby.js";

let drawerOpener = null;
let drawerOpenerKey = null;
let panelBackPending = false;

// A section opened while that step back was still on its way.
let pendingView = null;

function syncNavCurrent() {
  document.querySelectorAll("[data-view-tab]").forEach((btn) => {
    if (btn.dataset.viewTab === app.activeView) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
}

// A button inside a page that leads to another view.
export function openView(view) {
  if (view === "useful") app.usefulArea = "";
  if (view === "quiz" && app.state.quiz) {
    app.quizDraft = getQuizDraft(app.state);
    app.quizUi = { phase: "results", stepIndex: 0 };
  }
  switchView(view);
  if (view === "quiz") focusQuizHeading();
  else focusViewHeading();
}

export function openQueue() {
  app.interestFilters = { ...createInterestFilters(), layout: app.interestFilters.layout, sort: app.interestFilters.sort, status: "queue" };
  openView("interests");
}

export function showActivePanel() {
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.viewTab === app.activeView));
  document.querySelectorAll("[data-view-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.viewPanel !== app.activeView));
  syncNavCurrent();
}

// `newStep` gives Back something to undo even when the section stays the same.
// `fromHistory` means Back or forward brought us here, with what Home was searching for.
export function switchView(nextView, { newStep = false, fromHistory = false, query = "" } = {}) {
  const hadFocus = !focusIsLost();
  if (!fromHistory && (newStep || nextView !== app.activeView)) startViewStep(nextView);
  else if (panelIsOpen()) closeDrawer();
  if (!fromHistory) app.heldOrder = null;
  app.activeView = nextView;
  // Coming back to Home starts afresh, with its three doors.
  app.homeQuery = query;
  setMoreMenuOpen(false);
  setFilterDrawerOpen(false, { returnFocus: false });
  if (nextView === "quiz" && !app.quizUi.phase) {
    app.quizUi.phase = app.state.quiz ? "results" : "mood";
  }
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.viewTab === app.activeView));
  document.querySelectorAll("[data-view-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.viewPanel !== app.activeView));
  syncNavCurrent();
  renderAll();
  window.scrollTo({ top: 0, behavior: "instant" });
  if (hadFocus && focusIsLost()) rescueFocus();
}

// Back and forward. Each section, and each page opened in the side panel, has its
// own history entry. For a panel page, `depth` is how many entries ago the panel
// was opened (closing it goes there in one step) and `hops` how many pages were
// seen inside it before this one (the panel's own Back button steps through them).
function panelIsOpen() { return Boolean(app.openHobbyId || app.openInterestId || app.openUsefulId); }

function panelName(kind, id) {
  const item = kind === "interest" ? getInterestById(id) : kind === "useful" ? getUsefulItem(id) : getHobbyById(id);
  return item?.name || "";
}

function openPage() {
  if (app.openInterestId) return { kind: "interest", id: app.openInterestId };
  if (app.openUsefulId) return { kind: "useful", id: app.openUsefulId };
  return { kind: "hobby", id: app.openHobbyId, hobbyPage: true };
}

// Notes how far down the panel was, so coming back to this page starts there.
function rememberPanelScroll() {
  const entry = window.history.state;
  if (panelBackPending || !entry?.panel || !panelIsOpen()) return;
  window.history.replaceState({ ...entry, top: document.getElementById("drawer-body").scrollTop }, "");
}

// Gives a newly opened page its history entry, or says what is on the one it has.
function notePanelStep(push, wasOpen, page) {
  if (panelBackPending) return;
  const entry = window.history.state;
  const inside = Boolean(wasOpen && entry?.panel);
  const moved = entry?.kind !== page.kind || entry?.id !== page.id;
  if (push && (inside ? moved : !entry?.panel)) {
    window.history.pushState({
      panel: true, view: app.activeView, ...page,
      depth: (entry?.panel ? entry.depth : 0) + 1,
      hops: inside ? entry.hops + 1 : 0,
      from: inside ? panelName(entry.kind, entry.id) : "",
    }, "");
    return;
  }
  // A shared link or a reload has no step to add.
  window.history.replaceState(entry?.panel
    ? { ...entry, ...page }
    : { panel: true, view: app.activeView, ...page, depth: 0, hops: 0, from: "" }, "");
}

function updatePanelBack() {
  const entry = window.history.state;
  const back = Boolean(entry?.panel && entry.hops > 0);
  document.getElementById("drawer-back-row").classList.toggle("hidden", !back);
  if (back) document.getElementById("drawer-back").textContent = entry.from ? `← Back to ${entry.from}` : "← Back";
}

// Notes where the page was, then starts a new step for the section being opened.
function startViewStep(view) {
  if (panelBackPending) {
    pendingView = view;
  } else {
    const entry = window.history.state;
    if (panelIsOpen()) rememberPanelScroll();
    else window.history.replaceState({ ...entry, view: app.activeView, y: window.scrollY, q: app.homeQuery }, "");
    window.history.pushState({ view }, "");
  }
  if (panelIsOpen()) hideDrawer();
}

// The address of a For fun step holds its filters.
function restoreFiltersFromUrl(view) {
  if (view !== "explore" || window.location.protocol === "file:") return false;
  const next = applyUrlToFilters(createDefaultFilters());
  if (JSON.stringify(next) === JSON.stringify(app.filters)) return false;
  app.filters = next;
  app.exploreLimit = EXPLORE_PAGE_SIZE;
  return true;
}

// Back or forward landed on a section or on a page in the side panel.
function showHistoryStep(entry) {
  const view = entry?.view || readUrlContext().view;
  // Read the address before closing the panel writes over it.
  const refiltered = restoreFiltersFromUrl(view);
  if (!entry?.panel && panelIsOpen()) hideDrawer();
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
  if (view !== app.activeView) {
    if (panelIsOpen()) hideDrawer();
    switchView(view, { fromHistory: true, query: (view === "home" && entry?.q) || "" });
    if (!entry?.panel) window.scrollTo({ top: entry?.y || 0, behavior: "instant" });
  } else if (refiltered) {
    renderAll();
  }
  if (!entry?.panel) return;
  if (entry.kind === "interest") openInterestDrawer(entry.id, { push: false });
  else if (entry.kind === "useful") openUsefulDrawer(entry.id, { push: false });
  else openDrawer(entry.id, { push: false, hobbyPage: entry.hobbyPage });
  document.getElementById("drawer-body").scrollTop = entry.top || 0;
}

function showDrawer(push, page) {
  const drawer = document.getElementById("detail-drawer");
  const wasOpen = drawer.classList.contains("open");
  if (!wasOpen) {
    drawerOpener = document.activeElement;
    drawerOpenerKey = captureFocus();
  }
  notePanelStep(push, wasOpen, page);
  updatePanelBack();
  document.getElementById("drawer-backdrop").classList.add("open");
  drawer.classList.add("open");
  const heading = wasOpen && drawer.querySelector(".drawer-header h2");
  if (heading) heading.tabIndex = -1;
  (heading || document.getElementById("drawer-close")).focus({ preventScroll: true });
}

function renderHobbyDrawer(h, nearby) {
  const item = h.dailyLife ? getUsefulItem(h.id) : null;
  renderDetailDrawer(h, funHobbies(), app.state, nearby, app.interestsData, app.pairsData, {
    discoverable: !app.usefulOnly.has(h.id),
    checklist: item?.checklist.length ? getUsefulProgress(item, app.state) : null,
  });
}

export function openDrawer(hobbyId, { push = true, hobbyPage = false } = {}) {
  const h = getHobbyById(hobbyId);
  if (!h) return;
  // A Useful-only hobby opens its checklist; its saved notes are a button away from there.
  if (app.usefulOnly.has(hobbyId) && !hobbyPage) { openUsefulDrawer(hobbyId, { push }); return; }
  if (push) rememberPanelScroll();
  app.openInterestId = null;
  app.openUsefulId = null;
  const moved = app.openHobbyId !== hobbyId;
  app.openHobbyId = hobbyId;
  app.nearbyState = currentNearbyFor(hobbyId);
  renderHobbyDrawer(h, app.nearbyState);
  // Moving on to a related hobby starts at its top.
  if (moved) document.getElementById("drawer-body").scrollTop = 0;
  document.getElementById("detail-drawer").setAttribute("aria-label", `${h.name} details`);
  showDrawer(push, { kind: "hobby", id: hobbyId, hobbyPage });
  syncUrl();
}

function renderUsefulPage(item) {
  const hobbyLabel = !app.usefulOnly.has(item.id) ? "Hobby page" : hasSavedData(item.id) ? "My sessions & rating" : "";
  renderUsefulDrawer(item, app.state, hobbyLabel, { items: usefulItems(), areas: app.usefulData.areas });
}

export function openUsefulDrawer(id, { push = true } = {}) {
  const item = getUsefulItem(id);
  if (!item) return;
  if (push) rememberPanelScroll();
  app.openHobbyId = null;
  app.openInterestId = null;
  app.openUsefulId = id;
  renderUsefulPage(item);
  // Moving on to a related skill starts at its top.
  document.getElementById("drawer-body").scrollTop = 0;
  document.getElementById("detail-drawer").setAttribute("aria-label", `${item.name} details`);
  showDrawer(push, { kind: "useful", id });
  syncUrl();
}

export function openInterestDrawer(interestId, { push = true } = {}) {
  const it = getInterestById(interestId);
  if (!it) return;
  if (push) rememberPanelScroll();
  app.openHobbyId = null;
  app.openUsefulId = null;
  app.openInterestId = interestId;
  app.interestOpenGroups = new Set();
  renderInterestDrawer(it, app.interestsData, funHobbies(), app.state);
  document.getElementById("drawer-body").scrollTop = 0;
  document.getElementById("detail-drawer").setAttribute("aria-label", `${it.name} details`);
  showDrawer(push, { kind: "interest", id: interestId });
  syncUrl();
}

export function closeDrawer() {
  hideDrawer();
  const entry = window.history.state;
  if (!entry?.panel || panelBackPending) return;
  if (entry.depth > 0) {
    panelBackPending = true;
    window.history.go(-entry.depth);
  } else {
    window.history.replaceState({ view: app.activeView }, "");
  }
}

export function onHistoryMove(e) {
  if (panelBackPending) {
    // Our own go() from closeDrawer; give anything opened meanwhile its entry.
    panelBackPending = false;
    if (pendingView) window.history.pushState({ view: pendingView }, "");
    else if (panelIsOpen()) { notePanelStep(true, false, openPage()); updatePanelBack(); }
    else if (e.state?.panel) window.history.replaceState({ view: app.activeView }, "");
    pendingView = null;
  } else {
    showHistoryStep(e.state);
  }
  syncUrl();
}

function hideDrawer() {
  app.openHobbyId = null;
  app.openInterestId = null;
  app.openUsefulId = null;
  document.getElementById("drawer-backdrop").classList.remove("open");
  document.getElementById("detail-drawer").classList.remove("open");
  if (drawerOpener?.isConnected && drawerOpener !== document.body) drawerOpener.focus({ preventScroll: true });
  else if (!restoreFocusKey(drawerOpenerKey) && drawerOpener?.dataset?.openUseful) {
    // A tick can move the skill from the starters to "Carry on".
    document.querySelector(`#useful-root [data-open-useful="${drawerOpener.dataset.openUseful}"]`)?.focus({ preventScroll: true });
  }
  drawerOpener = null;
  drawerOpenerKey = null;
  // A linked panel has no opener, and dismissing the suggested topic removes it.
  const lost = focusIsLost() || document.getElementById("detail-drawer").contains(document.activeElement);
  if (lost && app.activeView === "interests") document.querySelector("#interests-root [data-int-kind]")?.focus({ preventScroll: true });
  else if (lost) rescueFocus();
  syncUrl();
}

export function refreshDrawerIfOpen() {
  if (app.openInterestId) {
    const it = getInterestById(app.openInterestId);
    if (it) renderInterestDrawer(it, app.interestsData, funHobbies(), app.state, { openGroups: app.interestOpenGroups });
    else closeDrawer();
    return;
  }
  if (app.openUsefulId) {
    const item = getUsefulItem(app.openUsefulId);
    if (item) renderUsefulPage(item);
    else closeDrawer();
    return;
  }
  if (!app.openHobbyId) return;
  const h = getHobbyById(app.openHobbyId);
  if (h) renderHobbyDrawer(h, currentNearbyFor(app.openHobbyId));
  else closeDrawer();
}

// Offers the link of a hobby, topic or Useful page.
export async function sharePanel(kind, id) {
  const item = kind === "interest" ? getInterestById(id) : kind === "useful" ? getUsefulItem(id) : getHobbyById(id);
  if (!item) return;
  let url = "";
  if (window.location.protocol.startsWith("http")) {
    const link = new URL(window.location.pathname, window.location.origin);
    if (kind !== "hobby") link.searchParams.set("view", kind === "interest" ? "interests" : "useful");
    link.searchParams.set(kind, id);
    url = link.href;
  }
  const result = await shareLink({ title: `${item.name} · Otium`, text: item.tagline, url });
  if (result === "copied") showToast(url ? "Link copied" : "Name and description copied");
  else if (result === "failed") showToast(url ? `Copy this link: ${url}` : "Could not copy");
}
