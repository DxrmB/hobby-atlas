// For fun: filters, the hobby grid and the empty state.

import { createDefaultFilters, sanitizeBudget } from "../state.js";
import { EXPLORE_PAGE_SIZE } from "../views/catalog.js";
import { renderAll } from "./render.js";
import { openDrawer, openUsefulDrawer, openInterestDrawer } from "./navigation.js";
import { app, keepThroughUndo } from "./context.js";
import { toggleListMember, toggleSaved, toggleCompare, dismissHobby } from "./actions.js";
import { setFilterDrawerOpen } from "./chrome.js";
import { openDismissedModal } from "./session-dialogs.js";

// Phones keep the first hobbies on screen: budget, sort and layout sit in Filters.
function placeToolbarControls(narrow) {
  const slot = document.getElementById("rail-quick-slot");
  const left = document.querySelector(".toolbar-left");
  const row = document.querySelector(".toolbar-row");
  const budget = document.querySelector(".budget-box");
  const controls = document.querySelector(".toolbar-controls");
  if (!slot || !left || !row || !budget || !controls) return;
  if (narrow) slot.append(budget, controls);
  else { left.appendChild(budget); row.appendChild(controls); }
}

export function wireExplore() {
  document.getElementById("quick-toggles").addEventListener("click", (e) => {
    if (e.target.closest("[data-quick-daily]")) {
      app.filters.dailyLife = !app.filters.dailyLife;
      app.exploreLimit = EXPLORE_PAGE_SIZE;
      renderAll();
      return;
    }
    if (e.target.closest("[data-quick-free]")) {
      app.filters.cost = app.filters.cost === "free" ? "all" : "free";
     
      app.exploreLimit = EXPLORE_PAGE_SIZE;
      renderAll();
      return;
    }
    if (e.target.closest("[data-quick-anywhere]")) {
      app.filters.location = app.filters.location === "anywhere" ? "all" : "anywhere";
     
      app.exploreLimit = EXPLORE_PAGE_SIZE;
      renderAll();
    }
  });
  document.getElementById("filter-rail").addEventListener("click", (e) => {
    const toggle = e.target.closest("[data-toggle-filter]");
    if (toggle) {
      const key = toggle.dataset.toggleFilter;
      app.filters[key] = !app.filters[key];
    }
    const item = e.target.closest("[data-own-item]");
    if (item) {
      const id = item.dataset.ownItem;
      // Toggle from the current value so that undoing something else replays correctly.
      const own = !(app.state.owned || []).includes(id);
      keepThroughUndo((s) => { s.owned = own ? [...new Set([...(s.owned || []), id])] : (s.owned || []).filter((x) => x !== id); });
    }
    if (!toggle && !item) return;
    app.exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
  });
  const mobileFilterBtn = document.getElementById("mobile-filter-btn");
  mobileFilterBtn.addEventListener("click", () => {
    const rail = document.getElementById("filter-rail");
    setFilterDrawerOpen(!rail.classList.contains("mobile-open"));
  });
  document.getElementById("filter-close-btn").addEventListener("click", () => setFilterDrawerOpen(false));
  document.getElementById("filter-apply-btn")?.addEventListener("click", () => setFilterDrawerOpen(false));
  document.getElementById("filter-reset-foot-btn")?.addEventListener("click", () => { app.filters = createDefaultFilters(); app.exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });
  document.getElementById("filter-backdrop").addEventListener("click", () => setFilterDrawerOpen(false));
  const bindFilter = (id, key, transform = (v) => v) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", () => { app.filters[key] = transform(el.value); app.exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });
  };
  bindFilter("search-input", "query");
 bindFilter("filter-domain", "domain");
 bindFilter("filter-setting", "setting");
  bindFilter("filter-cost", "cost");
 bindFilter("filter-location", "location");
 bindFilter("filter-weather", "weather");
 bindFilter("filter-access", "access");
 bindFilter("filter-yields", "yields");
 bindFilter("filter-social", "social");
  bindFilter("filter-commitment", "commitment");
 bindFilter("filter-energy", "energy");
 bindFilter("filter-mental", "mentalLoad");
  bindFilter("filter-setup", "setup");
 bindFilter("filter-session", "session");
  bindFilter("filter-learning", "learningCurve");
  bindFilter("filter-ceiling", "skillCeiling");
  bindFilter("filter-status", "status");
  bindFilter("sort-select", "sort");
  bindFilter("budget-input", "budget", sanitizeBudget);
  document.querySelector("[data-quick-nofees]")?.addEventListener("click", () => { app.filters.noMonthly = !app.filters.noMonthly; app.exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });
  document.getElementById("reset-all-filters").addEventListener("click", () => { app.filters = createDefaultFilters(); app.exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });
  document.querySelectorAll("[data-layout]").forEach((btn) => btn.addEventListener("click", () => { keepThroughUndo((s) => { s.viewLayout = btn.dataset.layout; }); renderAll(); }));
  document.getElementById("domain-strip").addEventListener("click", (e) => {
    const domBtn = e.target.closest("[data-domain-chip]");
    if (!domBtn) return;
    const dom = domBtn.dataset.domainChip;
    app.filters.domain = app.filters.domain === dom && dom !== "all" ? "all" : dom;
   
    app.exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
  });
  document.getElementById("subdomain-strip").addEventListener("click", (e) => {
    const subBtn = e.target.closest("[data-subdomain-chip]");
    if (!subBtn) return;
    const name = subBtn.dataset.subdomainChip;
    app.filters.subdomain = app.filters.subdomain === name ? "all" : name;
    app.exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
  });
  document.getElementById("active-filters-bar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-clear-filter]");
    if (!btn) return;
    const def = createDefaultFilters();
    app.filters[btn.dataset.clearFilter] = def[btn.dataset.clearFilter];
   
    app.exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
  });
  document.getElementById("hobby-grid").addEventListener("click", (e) => {
    const actionBtn = e.target.closest("[data-action]");
    const host = e.target.closest("[data-hobby-id]");
    if (!host) return;
    const id = host.dataset.hobbyId;
    if (actionBtn) {
      e.stopPropagation();
      const act = actionBtn.dataset.action;
      if (act === "compare") toggleCompare(id);
      if (act === "star") toggleSaved(id);
      if (act === "tried") toggleListMember("tried", id, "Marked tried", "Unmarked tried");
      if (act === "dismiss") dismissHobby(id);
      return;
    }
    openDrawer(id);
  });
  document.getElementById("hobby-grid").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("button, a, input, select")) return;
    const host = e.target.closest("[data-hobby-id]");
    if (!host) return;
    e.preventDefault();
    openDrawer(host.dataset.hobbyId);
  });
  document.getElementById("explore-more-wrap")?.addEventListener("click", (e) => {
    if (e.target.closest("[data-explore-everything]")) {
      app.showWholeCatalog = true;
      renderAll();
      document.querySelector("#hobby-grid [data-hobby-id]")?.focus({ preventScroll: true });
      return;
    }
    if (e.target.closest("[data-explore-more]")) {
      app.exploreLimit += EXPLORE_PAGE_SIZE;
      renderAll();
      return;
    }
    if (e.target.closest("[data-explore-all]")) {
      app.exploreLimit = Infinity;
      renderAll();
    }
  });
  document.getElementById("empty-state").addEventListener("click", (e) => {
    const drop = e.target.closest("[data-drop-filter]");
    const example = e.target.closest("[data-try-search]");
    const interest = e.target.closest("[data-open-interest]");
    const useful = e.target.closest("[data-open-useful]");
    if (interest) { openInterestDrawer(interest.dataset.openInterest); return; }
    if (useful) { openUsefulDrawer(useful.dataset.openUseful); return; }
    if (drop?.dataset.dropFilter === "dismissed") { openDismissedModal(); return; }
    if (!drop && !example) return;
    const def = createDefaultFilters();
    if (example) app.filters = { ...def, query: example.dataset.trySearch };
    else if (drop.dataset.dropFilter === "all") app.filters = def;
    else {
      const key = drop.dataset.dropFilter;
      app.filters[key] = def[key];
      if (key === "domain") app.filters.subdomain = def.subdomain;
    }
    app.exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
    // The button is gone; carry on from the first result.
    document.querySelector("#hobby-grid .card-primary-btn")?.focus({ preventScroll: true });
  });
  const narrow = window.matchMedia("(max-width: 760px)");
  placeToolbarControls(narrow.matches);
  narrow.addEventListener("change", (e) => placeToolbarControls(e.matches));
}
