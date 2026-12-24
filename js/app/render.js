// Draws the view on screen from the current state.

import { todayIso, SUBDOMAINS } from "../utils.js";
import { renderIcon } from "../icons.js";
import { isValidLocation } from "../location.js";
import { createDefaultFilters, sanitizeBudget } from "../state.js";
import { filterAndSortHobbies, suggestFilterDrops } from "../engine.js";
import { prepareSearch, searchSupport } from "../search.js";
import {
  renderDomainStrip, renderSubdomainStrip, renderActiveFilterPills, renderOwnItems, renderCatalog, pickStarters,
  renderEmptyState,
} from "../views/catalog.js";
import { renderQuizView } from "../views/quiz.js";
import { renderBenchView } from "../views/bench.js";
import { renderHomeView, chooseHomeIdeas, chooseWeeklyTry, searchEverything, HOME_SEARCH_MIN } from "../views/home.js";
import { renderInterestsView, getInterestState, savedTopicIds } from "../views/interests.js";
import { searchUsefulItems, renderUsefulView } from "../views/useful.js";
import { syncPickerStar } from "./picker.js";
import { refreshDrawerIfOpen } from "./navigation.js";
import { app, allHobbies, funHobbies, usefulItems, syncUrl, usefulView } from "./context.js";
import { focusIsLost, rescueFocus, captureFocus, restoreLostFocus } from "./chrome.js";
import { sharedHobbies } from "./bench-events.js";
import { renderCompareTray, refreshCompareModalIfOpen } from "./compare.js";
import { openDismissedModal } from "./session-dialogs.js";

let interestsPromise = null;

function countActiveDrawerFilters(f) {
  const def = createDefaultFilters();
  const keys = ["yields", "onTheGo", "owned", "status", "domain", "subdomain", "cost", "location", "weather", "access", "setting", "setup", "session", "learningCurve", "skillCeiling", "commitment", "energy", "mentalLoad", "social", "tag", "similarTo", "dailyLife", "budget", "noMonthly"];
  let n = 0;
  for (const k of keys) if (f[k] !== def[k]) n += 1;
  return n;
}

function renderQuizBanner() {
  const banner = document.getElementById("quiz-banner");
  if (!banner) return;
  if (!app.state.quiz) {
    banner.innerHTML = "";
    banner.classList.add("hidden");
    return;
  }
  banner.classList.remove("hidden");
  const byMatch = app.filters.sort === "match";
  banner.innerHTML = `
    <div class="quiz-banner-compact">
      <span class="quiz-banner-compact-info">${renderIcon("sparkles")}<span>${byMatch ? "Sorted by your quiz answers" : "You’ve done the quiz"}</span></span>
      <div class="pill-group">
        ${!byMatch ? `<button type="button" class="btn btn-sm btn-primary" data-sort-by-match="1">Sort by my quiz</button>` : ""}
        <button type="button" class="btn btn-sm" data-view-quiz-results="1">See your matches</button>
      </div>
    </div>`;
}

// Home draws what it can at once; hobbies and topics fill in as they arrive.
export function findOnHome() {
  if (!app.dataReady) return null;
  return searchEverything({
    query: app.homeQuery, hobbies: funHobbies(), usefulItems: usefulItems(), interests: app.interestsData, state: app.state, day: todayIso(),
  });
}

export function renderHome() {
  const items = app.dataReady ? usefulItems() : [];
  const searching = app.homeQuery.trim().length >= HOME_SEARCH_MIN;
  const found = searching ? findOnHome() : null;
  // Ideas show under the doors, and again for someone who types that they are bored.
  const ideas = app.dataReady && (!searching || found?.bored) ? chooseHomeIdeas({
    hobbies: funHobbies(), usefulItems: items, interests: app.interestsData, state: app.state,
    day: todayIso(), time: found?.bored ? found.time : app.homeTime, offset: app.homeOffset, kept: app.homeKept,
  }) : null;
  if (ideas) app.homeKept = ideas.kept;
  renderHomeView(document.getElementById("home-root"), {
    state: app.state, hobbies: app.dataReady ? allHobbies() : [], usefulItems: items, interests: app.interestsData, time: app.homeTime, ideas,
    loading: { data: !app.dataReady, interests: !app.interestsData && !app.interestsFailed },
    query: app.homeQuery, found,
    weekly: app.dataReady && !searching ? chooseWeeklyTry({ hobbies: funHobbies(), state: app.state, day: todayIso() }) : null,
  });
}

// Saving or marking a hobby changes what "Best first" would pick next. The list on
// screen keeps its order until the filters change or For fun is opened again.
function holdOrder(found) {
  const key = JSON.stringify([app.filters, app.state.quiz]);
  if (app.heldOrder?.key === key) {
    const at = (x) => app.heldOrder.at.get(x.hobby.id) ?? app.heldOrder.at.size;
    found.sort((a, b) => at(a) - at(b));
  }
  app.heldOrder = { key, at: new Map(found.map((x, i) => [x.hobby.id, i])) };
  return found;
}

function syncFilterInputsFromState() {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el && el.value !== String(v)) el.value = String(v); };
  setVal("search-input", app.filters.query);
  setVal("filter-domain", app.filters.domain);
  setVal("filter-setting", app.filters.setting);
  setVal("filter-cost", app.filters.cost);
  // Only rewrite the budget box when the filter changed elsewhere, so typing is left alone.
  const budgetEl = document.getElementById("budget-input");
  if (budgetEl && sanitizeBudget(budgetEl.value) !== app.filters.budget) budgetEl.value = app.filters.budget;
  setVal("filter-location", app.filters.location || "all");
  setVal("filter-weather", app.filters.weather || "all");
  setVal("filter-access", app.filters.access || "all");
  setVal("filter-yields", app.filters.yields || "all");
  setVal("filter-social", app.filters.social);
  setVal("filter-commitment", app.filters.commitment);
  setVal("filter-energy", app.filters.energy);
  setVal("filter-mental", app.filters.mentalLoad);
  setVal("filter-setup", app.filters.setup);
  setVal("filter-session", app.filters.session);
  setVal("filter-learning", app.filters.learningCurve);
  setVal("filter-ceiling", app.filters.skillCeiling);
  setVal("filter-status", app.filters.status);
  setVal("sort-select", app.filters.sort);
  const matchOpt = document.querySelector('#sort-select option[value="match"]');
  if (matchOpt) {
    matchOpt.disabled = !app.state.quiz;
    matchOpt.textContent = app.state.quiz ? "Sort: Quiz match" : "Sort: Quiz match (take the quiz first)";
  }
  document.querySelectorAll("[data-layout]").forEach((btn) => {
    const active = btn.dataset.layout === app.state.viewLayout;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  const filterDefaults = createDefaultFilters();
  const selectMap = {
    "filter-domain": "domain",
    "filter-setting": "setting",
    "filter-cost": "cost",
    "filter-location": "location",
    "filter-weather": "weather",
    "filter-access": "access",
    "filter-yields": "yields",
    "filter-social": "social",
    "filter-commitment": "commitment",
    "filter-energy": "energy",
    "filter-mental": "mentalLoad",
    "filter-setup": "setup",
    "filter-session": "session",
    "filter-learning": "learningCurve",
    "filter-ceiling": "skillCeiling",
    "filter-status": "status",
  };
  for (const [id, key] of Object.entries(selectMap)) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("is-active-filter", (app.filters[key] ?? filterDefaults[key]) !== filterDefaults[key]);
  }
}

export function interestsUi() {
  return { filtersOpen: app.interestsFiltersOpen, choice: app.interestChoice };
}

// Says so when a misspelt search was answered with the closest word, and gives help lines if it sounds needed.
function renderSearchNote(catalog, count) {
  const note = document.getElementById("search-note");
  if (!note) return;
  const { corrected, partial } = app.filters.query.trim() && count ? prepareSearch(catalog, app.filters.query) : {};
  const text = [searchSupport(app.filters.query)?.text, corrected && `Showing results for “${corrected}”.`,
    partial && "Nothing has all of those words. These are the closest."].filter(Boolean).join(" ");
  // Rewriting a live region with the same text would announce it again.
  if (note.textContent !== text) note.textContent = text;
}

function renderNoResults(catalog) {
  const query = app.filters.query.trim().toLowerCase();
  const elsewhere = [];
  if (query.length > 2) {
    const usefulOnlyItems = usefulItems().filter((it) => !it.hobby || app.usefulOnly.has(it.id));
    elsewhere.push(...searchUsefulItems(usefulOnlyItems, query).slice(0, 3).map((it) => ({ kind: "useful", id: it.id, name: it.name })));
    elsewhere.push(...(app.interestsData?.interests || [])
      .filter((it) => `${it.name} ${it.tagline}`.toLowerCase().includes(query))
      .slice(0, 3)
      .map((it) => ({ kind: "interest", id: it.id, name: it.name })));
  }
  const hidden = app.state.dismissed.length
    ? filterAndSortHobbies(catalog, { ...app.state, dismissed: [] }, app.filters, app.interestsData).length
    : 0;
  renderEmptyState(document.getElementById("empty-state"), {
    filters: app.filters,
    allHobbies: catalog,
    drops: suggestFilterDrops(catalog, app.state, app.filters, createDefaultFilters(), app.interestsData),
    hidden: app.filters.status === "remaining" ? hidden : 0,
    elsewhere,
  });
}

export function applyKeySetting() {
  document.documentElement.classList.toggle("no-single-keys", !app.state.singleKeys);
  const toggle = document.getElementById("single-keys-toggle");
  if (toggle) toggle.checked = app.state.singleKeys;
}

export function renderAll() {
  applyKeySetting();
  if (!app.dataReady) {
    if (app.activeView === "home") renderHome();
    return;
  }
  // A subdomain only means something inside its own domain.
  if (app.filters.subdomain !== "all" && !SUBDOMAINS[app.filters.domain]?.includes(app.filters.subdomain)) app.filters.subdomain = "all";
  const focusBefore = captureFocus();
  const hadFocus = !focusIsLost();
  const everything = allHobbies();
  const catalog = funHobbies();
  if (app.usefulOnly.has(app.filters.similarTo)) app.filters.similarTo = null;
  const intDoc = app.interestsData;

  const elBench = document.getElementById("badge-bench");
  const elDis = document.getElementById("dismissed-count");
  const known = new Set(everything.map((h) => h.id));
  if (elBench) {
    // Everything saved: hobbies, skills, topics and links still to open. Nothing to count, no pill.
    const interests = getInterestState(app.state);
    const skills = new Set((app.usefulData.entries || []).map((e) => e.id));
    const saved = new Set([...(app.state.active || []), ...app.state.shortlisted].filter((id) => known.has(id) || skills.has(id))).size
      + savedTopicIds(app.state).length + interests.savedLinks.filter((l) => !l.done).length;
    elBench.textContent = String(saved);
    elBench.classList.toggle("hidden", !saved);
  }
  if (elDis) elDis.textContent = String(app.state.dismissed.filter((id) => known.has(id)).length);
  const menuLabel = document.getElementById("location-menu-label");
  if (menuLabel) {
    const loc = isValidLocation(app.state.location) ? app.state.location : null;
    menuLabel.textContent = loc ? loc.label.split(",")[0].slice(0, 14) : "Off";
  }

  syncFilterInputsFromState();
  syncUrl();
  renderCompareTray();
  refreshCompareModalIfOpen();

  if (app.activeView === "home") {
    if (!app.interestsData) ensureInterestsLoaded();
    renderHome();
  } else if (app.activeView === "explore") {
    const filtered = holdOrder(filterAndSortHobbies(catalog, app.state, app.filters, intDoc));
    renderQuizBanner();
    const filterCount = countActiveDrawerFilters(app.filters);
    const eyebrowEl = document.getElementById("hero-eyebrow");
    if (eyebrowEl) {
      const isFiltered = filterCount > 0 || Boolean(app.filters.query.trim());
      const text = isFiltered
        ? `${filtered.length} of ${catalog.length} hobbies`
        : `${catalog.length} hobbies to try`;
      // Rewriting a live region with the same text would announce it again.
      if (eyebrowEl.textContent !== text) eyebrowEl.textContent = text;
    }
    const badgeEl = document.getElementById("filter-count-badge");
    const badgeRailEl = document.getElementById("filter-count-badge-rail");
    const resetFootBtn = document.getElementById("filter-reset-foot-btn");
    const resultCountEl = document.getElementById("filter-result-count");
    if (badgeEl) {
      badgeEl.textContent = String(filterCount);
      badgeEl.classList.toggle("hidden", filterCount === 0);
    }
    if (badgeRailEl) {
      badgeRailEl.textContent = String(filterCount);
      badgeRailEl.classList.toggle("hidden", filterCount === 0);
    }
    if (resetFootBtn) resetFootBtn.classList.toggle("hidden", filterCount === 0);
    if (resultCountEl) {
      const shown = `Showing ${filtered.length} ${filtered.length === 1 ? "hobby" : "hobbies"}`;
      if (resultCountEl.textContent !== shown) resultCountEl.textContent = shown;
    }
    const freeBtn = document.querySelector("[data-quick-free]");
    const anyBtn = document.querySelector("[data-quick-anywhere]");
    for (const [btn, on] of [[freeBtn, app.filters.cost === "free"], [anyBtn, app.filters.location === "anywhere"]]) {
      btn?.classList.toggle("active", on);
      btn?.setAttribute("aria-pressed", String(on));
    }
    const dailyBtn = document.querySelector("[data-quick-daily]");
    if (dailyBtn) {
      dailyBtn.classList.toggle("active", app.filters.dailyLife);
      dailyBtn.setAttribute("aria-pressed", String(app.filters.dailyLife));
      dailyBtn.querySelector("[data-daily-count]").textContent = String(catalog.filter((h) => h.dailyLife).length);
    }
    const noFeesBtn = document.querySelector("[data-quick-nofees]");
    if (noFeesBtn) noFeesBtn.hidden = !app.filters.noMonthly && !app.filters.budget;
    noFeesBtn?.classList.toggle("active", app.filters.noMonthly);
    noFeesBtn?.setAttribute("aria-pressed", String(app.filters.noMonthly));
    for (const btn of document.querySelectorAll("[data-toggle-filter]")) {
      const on = Boolean(app.filters[btn.dataset.toggleFilter]);
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    renderOwnItems(document.getElementById("own-items"), app.ownItems, app.state.owned);
    const ownCount = app.ownItems.filter((it) => (app.state.owned || []).includes(it.id)).length;
    document.getElementById("own-count").textContent = ownCount ? `(${ownCount})` : "";
    renderDomainStrip(document.getElementById("domain-strip"), catalog, app.state, app.filters.domain);
    renderSubdomainStrip(document.getElementById("subdomain-strip"), catalog, app.filters.domain, app.filters.subdomain);
    renderActiveFilterPills(document.getElementById("active-filters-bar"), app.filters, catalog);
    const starters = isNewcomer() ? pickStarters(filtered) : [];
    const short = starters.length > 0;
    document.getElementById("starter-note").classList.toggle("hidden", !short);
    renderCatalog(
      document.getElementById("hobby-grid"),
      document.getElementById("empty-state"),
      short ? starters : filtered,
      app.state,
      catalog,
      short ? null : app.exploreLimit,
      document.getElementById("explore-more-wrap"),
      app.filters.budget !== ""
    );
    if (short) {
      const more = document.getElementById("explore-more-wrap");
      more.innerHTML = `<button type="button" class="btn" data-explore-everything>See all ${filtered.length} hobbies</button>`;
      more.classList.remove("hidden");
    }
    renderSearchNote(catalog, filtered.length);
    if (!filtered.length) renderNoResults(catalog);
  } else if (app.activeView === "quiz") {
    const mini = app.quizUi.phase === "mini" ? app.quizUi.kind : null;
    if ((mini === "curious" || app.quizUi.phase === "results") && !app.interestsData) ensureInterestsLoaded();
    renderQuizView(document.getElementById("quiz-root"), app.quizDraft, catalog, app.state, app.quizUi, {
      usefulItems: mini === "useful" || app.quizUi.phase === "results" ? usefulItems() : [],
      areas: app.usefulData.areas,
      interests: app.interestsData?.interests,
    });
  } else if (app.activeView === "bench") {
    renderBenchView(document.getElementById("bench-root"), everything, app.state, app.benchSessionFilter, intDoc, app.shoppingData, app.usefulOnly, {
      usefulItems: usefulItems(), shared: app.sharedIds ? sharedHobbies() : null,
    });
  } else if (app.activeView === "useful") {
    renderUsefulView(document.getElementById("useful-root"), usefulItems(), app.state, app.usefulQuery, usefulView());
  } else if (app.activeView === "interests") {
    const intRoot = document.getElementById("interests-root");
    if (!app.interestsData) ensureInterestsLoaded();
    renderInterestsView(intRoot, intDoc, app.interestFilters, app.state, interestsUi());
  }
  refreshDrawerIfOpen();
  // An open Hidden list must follow other tabs, or "Restore" would hide a hobby again.
  if (document.getElementById("dismissed-modal")?.open) openDismissedModal();
  restoreLostFocus(focusBefore);
  syncPickerStar();
  if (hadFocus && focusIsLost()) rescueFocus();
}

// Nothing saved, no quiz and nothing narrowed down yet.
function isNewcomer() {
  return !app.showWholeCatalog && !app.state.quiz && !app.state.shortlisted.length && !(app.state.active || []).length && !app.state.tried.length
    && JSON.stringify(app.filters) === JSON.stringify(createDefaultFilters());
}

export function ensureInterestsLoaded() {
  if (app.interestsData) return Promise.resolve();
  if (window.__INTERESTS_DATA__ && Array.isArray(window.__INTERESTS_DATA__.interests)) {
    app.interestsData = window.__INTERESTS_DATA__;
    return Promise.resolve();
  }
  interestsPromise ||= loadInterests().finally(() => { interestsPromise = null; });
  return interestsPromise;
}

async function loadInterests() {
  try {
    const res = await fetch("./data/interests.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    app.interestsData = await res.json();
    renderAll();
  } catch {
    app.interestsFailed = true;
    if (app.activeView === "home") renderHome();
    const intRoot = document.getElementById("interests-root");
    if (intRoot && app.activeView === "interests") {
      intRoot.innerHTML = `<div class="empty-state">Could not load data/interests.json. Serve this folder via a local HTTP server.</div>`;
    }
  }
}
