import { DOMAIN_META, showToast, triggerToastUndo, focusKey, restoreFocusKey } from "./utils.js";
import { watchOtherTabs } from "./state.js";
import { renderHome, applyKeySetting, renderAll, ensureInterestsLoaded } from "./app/render.js";
import { wirePicker } from "./app/picker.js";
import { openCommandPalette, wireCommandPalette } from "./app/command-palette.js";
import {
  showActivePanel, switchView, openDrawer, openUsefulDrawer, openInterestDrawer, closeDrawer, onHistoryMove,
} from "./app/navigation.js";
import { announceHomeSearch, wireHome } from "./app/home-events.js";
import {
  initialUrlCtx, app, undoStack, keepThroughUndo, applyTheme, getHobbyById, getUsefulItem, getInterestById,
} from "./app/context.js";
import { wireBackupDialog } from "./app/backup-dialog.js";
import { swapState, performUndo, toggleTheme } from "./app/actions.js";
import { handleQuizKey, wireQuiz } from "./app/quiz-actions.js";
import {
  setFilterDrawerOpen, trapPanelFocus, setMoreMenuOpen, setDrawerFooterMenuOpen, focusIsLost, rescueFocus,
  scrollToTop, restoreLostFocus,
} from "./app/chrome.js";
import { wireNearby } from "./app/nearby.js";
import { wireBench } from "./app/bench-events.js";
import { wireCompare } from "./app/compare.js";
import { wireInterests } from "./app/interest-events.js";
import { wireExplore } from "./app/explore-events.js";
import { wireSessionDialogs } from "./app/session-dialogs.js";
import { wireDrawer } from "./app/drawer-events.js";
import { wireUseful } from "./app/useful-events.js";

function wireEvents() {
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.viewTab)));
  wireCommandPalette();
  wireNearby();
  wireSessionDialogs();
  wirePicker();
  wireBackupDialog();
  wireQuiz();
  wireExplore();
  wireCompare();
  wireDrawer();
  wireUseful();
  wireBench();
  wireHome();
  wireInterests();
  document.getElementById("shortcuts-btn").addEventListener("click", () => document.getElementById("shortcuts-modal").showModal());
  // People who dictate or type by voice can turn the one-key shortcuts off.
  document.getElementById("single-keys-toggle").addEventListener("change", (e) => {
    keepThroughUndo((s) => { s.singleKeys = e.target.checked; });
    applyKeySetting();
  });
  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);
  document.getElementById("more-menu-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    const menu = document.getElementById("more-menu");
    const open = menu.classList.contains("hidden");
    setMoreMenuOpen(open);
    // A click from Enter or Space has no pointer detail.
    if (open && e.detail === 0) menu.querySelector(".more-menu-item")?.focus();
  });
  // Focus the menu button first, so a dialog opened from the menu returns focus there.
  document.getElementById("more-menu").addEventListener("click", (e) => {
    if (e.target.closest(".more-menu-item")) document.getElementById("more-menu-btn").focus({ preventScroll: true });
  }, true);
  document.querySelector(".more-menu-wrap").addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1, Home: 0, End: 0 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    setMoreMenuOpen(true);
    const items = [...document.querySelectorAll("#more-menu .more-menu-item")].filter((el) => el.checkVisibility?.() !== false);
    const i = items.indexOf(document.activeElement);
    let next = i === -1 ? (step > 0 ? 0 : items.length - 1) : (i + step + items.length) % items.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = items.length - 1;
    items[next].focus();
  });
  document.querySelector(".more-menu-wrap").addEventListener("focusout", (e) => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setMoreMenuOpen(false);
  });
  document.getElementById("more-menu").addEventListener("click", (e) => {
    if (e.target.closest(".more-menu-item")) setMoreMenuOpen(false);
  });
  document.querySelectorAll("dialog").forEach((dlg) => {
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    // A toast shown inside a pop-up moves back out so it survives the close.
    dlg.addEventListener("close", () => {
      for (const id of ["toast", "toast-announce"]) {
        const el = document.getElementById(id);
        if (dlg.contains(el)) document.body.appendChild(el);
      }
      restoreLostFocus(app.dialogReturnKey);
      app.dialogReturnKey = null;
      if (focusIsLost()) rescueFocus();
    });
  });
  watchOtherTabs((saved) => {
    // Older undo steps would put this tab's copy back over theirs.
    undoStack.clear();
    swapState(saved);
    applyTheme();
    renderAll();
  });
  const topBtn = document.getElementById("back-to-top");
  window.addEventListener("scroll", () => { if (topBtn) topBtn.classList.toggle("hidden", window.scrollY < 500); }, { passive: true });
  if (topBtn) topBtn.addEventListener("click", () => scrollToTop());
  document.addEventListener("click", (e) => {
    const closeId = e.target.closest("[data-close]")?.dataset.close;
    if (closeId) document.getElementById(closeId)?.close();
    if (!e.target.closest(".more-menu-wrap")) setMoreMenuOpen(false);
  });
  // Undo removes its own button, so put focus back where it was before the toast.
  let beforeToast = null;
  document.getElementById("toast").addEventListener("focusin", (e) => {
    if (e.relatedTarget) beforeToast = focusKey(e.relatedTarget);
  });
  document.getElementById("toast-undo").addEventListener("click", () => {
    const hadFocus = document.activeElement?.id === "toast-undo";
    triggerToastUndo();
    if (hadFocus && !restoreFocusKey(beforeToast)) rescueFocus();
  });
  document.getElementById("skip-link").addEventListener("click", (e) => {
    // Move focus without adding "#app-main" to the address or the history.
    e.preventDefault();
    document.getElementById("app-main").focus();
  });
  // The drawer's "more" menu closes once the keyboard moves past it.
  document.getElementById("detail-drawer").addEventListener("focusout", (e) => {
    const wrap = e.target.closest(".drawer-footer-more-wrap");
    if (wrap && e.relatedTarget && !wrap.contains(e.relatedTarget)) setDrawerFooterMenuOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    const anyModalOpen = Boolean(document.querySelector("dialog[open]"));
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openCommandPalette(); return; }
    if (e.key === "Escape" && !anyModalOpen) {
      if (document.querySelector("#drawer-footer-menu")?.classList.contains("open")) {
        setDrawerFooterMenuOpen(false);
        document.querySelector("[data-drawer-more-toggle]")?.focus({ preventScroll: true });
        return;
      }
      if (app.openHobbyId || app.openInterestId || app.openUsefulId) { closeDrawer(); return; }
      if (document.getElementById("filter-rail")?.classList.contains("mobile-open")) { setFilterDrawerOpen(false); return; }
      if (!document.getElementById("more-menu")?.classList.contains("hidden")) {
        setMoreMenuOpen(false);
        document.getElementById("more-menu-btn").focus();
        return;
      }
    }
    if (e.key === "Tab" && !anyModalOpen) { trapPanelFocus(e); return; }
    if (inInput || anyModalOpen) return;
    if (app.activeView === "quiz" && !app.openHobbyId && !app.openInterestId && !app.openUsefulId && handleQuizKey(e)) return;
    if (e.key === "?" && app.state.singleKeys) { e.preventDefault(); document.getElementById("shortcuts-modal").showModal(); return; }
    if (e.key === "/" && app.state.singleKeys && !app.openHobbyId && !app.openInterestId && !app.openUsefulId) {
      e.preventDefault();
      if (app.activeView === "home") { document.getElementById("home-root").querySelector("#home-search")?.focus(); return; }
      if (app.activeView === "useful") { document.getElementById("useful-root").querySelector("#useful-search")?.focus(); return; }
      if (app.activeView === "interests") { document.getElementById("int-search")?.focus(); return; }
      if (app.activeView !== "explore") switchView("explore");
      document.getElementById("search-input")?.focus();
      return;
    }
    if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")) { e.preventDefault(); performUndo(); return; }
  });
}

// The standalone file carries its data inside it; otherwise it is fetched.
async function loadData(inlined, url) {
  if (inlined) return inlined;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function init() {
  applyTheme();
  window.history.scrollRestoration = "manual";
  window.addEventListener("popstate", onHistoryMove);
  if (!window.history.state) window.history.replaceState({ view: app.activeView }, "");
  const domainSelect = document.getElementById("filter-domain");
  if (domainSelect) {
    for (const dom of Object.keys(DOMAIN_META)) {
      const opt = document.createElement("option");
      opt.value = dom; opt.textContent = dom; domainSelect.appendChild(opt);
    }
  }
  wireEvents();
  // Home's doors need no data, so it is on screen before anything has loaded.
  showActivePanel();
  if (app.activeView === "home") renderHome();
  ensureInterestsLoaded();
  // What the first screen needs is asked for together. All but the hobbies are optional extras.
  const optional = (inlined, url) => loadData(inlined, url).catch(() => null);
  const [hobbies, own, useful] = await Promise.all([
    loadData(window.__HOBBY_DATA__, "./data/hobbies.json").catch(() => null),
    optional(window.__OWN_ITEMS__, "./data/own_items.json"),
    optional(window.__USEFUL_DATA__, "./data/useful.json"),
  ]);
  if (hobbies) {
    app.baseHobbies = hobbies;
    // Ids this version does not have are dropped from the address too.
    if (app.sharedIds) app.sharedIds = app.sharedIds.filter((id) => hobbies.some((h) => h.id === id));
  } else {
    const err = document.getElementById("error-banner");
    err.textContent = "Could not load data/hobbies.json. Serve this folder via a local HTTP server (e.g., python3 -m http.server 8000).";
    err.classList.remove("hidden");
  }
  if (own) app.ownItems = own;
  if (useful) app.usefulData = useful;
  app.usefulOnly = new Set(app.usefulData.only || []);
  if (!Object.hasOwn(app.usefulData.areas || {}, app.usefulArea)) app.usefulArea = "";
  app.dataReady = true;
  showActivePanel();
  renderAll();
  // Something typed while loading has its results now.
  if (app.activeView === "home" && app.homeQuery) announceHomeSearch();
  // The shopping list and pairing ideas are only on inner pages, so they wait for the first screen.
  Promise.all([
    optional(window.__SHOPPING_DATA__, "./data/shopping.json"),
    optional(window.__PAIRS_DATA__, "./data/pairs.json"),
  ]).then(([shopping, pairs]) => {
    if (shopping) app.shoppingData = shopping;
    if (pairs) app.pairsData = pairs;
    if (app.activeView === "bench" || app.openHobbyId) renderAll();
  });
  // A shared link gets no extra entry, so Back still leaves the site.
  const missing = () => showToast("That link points to something that isn’t here. Try a search.");
  if (initialUrlCtx.hobbyId) {
    openDrawer(initialUrlCtx.hobbyId, { push: false });
    if (hobbies && !getHobbyById(initialUrlCtx.hobbyId)) missing();
  } else if (initialUrlCtx.usefulId) {
    openUsefulDrawer(initialUrlCtx.usefulId, { push: false });
    if (hobbies && !getUsefulItem(initialUrlCtx.usefulId)) missing();
  } else if (initialUrlCtx.interestId) {
    ensureInterestsLoaded().then(() => {
      openInterestDrawer(initialUrlCtx.interestId, { push: false });
      if (app.interestsData && !getInterestById(initialUrlCtx.interestId)) missing();
    });
  }
  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    // A tab left open checks for a new version when you come back to it, and says so.
    const hadWorker = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadWorker) showToast("Otium was updated. Reload to see the new version.");
    });
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update().catch(() => {});
      });
    }).catch(() => {});
  }
}

init();
