import {
  DOMAIN_META, COST_LABELS, SETTING_LABELS, SETUP_SHORT, SESSION_SHORT,
  LEARNING_CURVE_LABELS, QUIZ_REJECTION_REASONS, escapeHtml, csvCell, safeUrl,
  formatTimer, todayIso, playTimerChime, showToast, triggerToastUndo,
  copyToClipboard, downloadTextFile,
} from "./utils.js";
import { renderIcon, renderHobbyIconTile } from "./icons.js";
import {
  createDefaultState, createDefaultFilters, sanitizeState, loadState,
  saveState, UndoStack, applyUrlToFilters, readUrlContext, syncFiltersToUrl,
} from "./state.js";
import { QUICK_PRESETS, filterAndSortHobbies, pickContextHobby } from "./engine.js";
import {
  EXPLORE_PAGE_SIZE, renderPresets, renderDomainStrip, renderTagCloud, renderActiveFilterPills,
  renderCatalog, renderDetailDrawer, renderCompareModalBody,
} from "./views/catalog.js";
import { renderTriageView } from "./views/triage.js";
import { QUIZ_STEPS, getQuizDraft, renderQuizView } from "./views/quiz.js";
import { renderBenchView } from "./views/bench.js";
import {
  createInterestFilters, filterInterests, renderInterestsResults,
  renderInterestsView, renderInterestDrawer, getInterestState,
} from "./views/interests.js";
import {
  DIRECTORY_PAGE_SIZE, createDirectoryFilters, filterDirectory,
  directoryToCustomHobby, renderDirectoryResults, renderDirectoryView,
} from "./views/directory.js";

let baseHobbies = [];
let interestsData = null;
let interestsLoading = false;
let interestFilters = createInterestFilters();
let openInterestId = null;
let directoryData = null;
let directoryLoading = false;
let directoryFilters = createDirectoryFilters();
let state = loadState();
let filters = applyUrlToFilters(createDefaultFilters());
const initialUrlCtx = readUrlContext();
let activeView = initialUrlCtx.view;
let openHobbyId = null;
let exploreLimit = EXPLORE_PAGE_SIZE;
let pickerLastId = null;
let benchSessionFilter = "all";
let quizDraft = getQuizDraft(state);
let quizUi = { phase: state.quiz ? "results" : "step", stepIndex: 0, rejectingId: null };
let cmdSelectedIndex = 0;
const undoStack = new UndoStack();

const timerState = {
  hobbyId: null,
  defaultMinutes: 10,
  totalSeconds: 600,
  remaining: 600,
  running: false,
  intervalId: null,
};

function allHobbies() { return [...state.custom, ...baseHobbies]; }
function getHobbyById(id) { return allHobbies().find((h) => h.id === id) || null; }
function mergedInterestsData() {
  if (!interestsData) return null;
  const custom = Array.isArray(state.interests?.custom) ? state.interests.custom : [];
  return custom.length ? { ...interestsData, interests: [...custom, ...interestsData.interests] } : interestsData;
}
function getInterestById(id) { return mergedInterestsData()?.interests?.find((it) => it.id === id) || null; }

function setInterestStatus(interestId, nextStatus) {
  const it = getInterestById(interestId);
  const name = it ? it.name : interestId;
  const cur = getInterestState(state);
  const already = cur[nextStatus]?.includes(interestId);
  const labels = {
    following: already ? `Unfollowed "${name}"` : `Following "${name}"`,
    curious: already ? `Removed "${name}" from Curious` : `Marked "${name}" curious`,
    dismissed: already ? `Restored "${name}"` : `Dismissed "${name}"`,
  };
  mutateState(
    already ? `Clear ${nextStatus} on ${name}` : `Mark ${name} ${nextStatus}`,
    (s) => {
      if (!s.interests || typeof s.interests !== "object") {
        s.interests = { following: [], curious: [], dismissed: [], notes: {} };
      }
      s.interests.following = (s.interests.following || []).filter((x) => x !== interestId);
      s.interests.curious = (s.interests.curious || []).filter((x) => x !== interestId);
      s.interests.dismissed = (s.interests.dismissed || []).filter((x) => x !== interestId);
      if (!already) s.interests[nextStatus].push(interestId);
    },
    { toast: labels[nextStatus] || `Updated "${name}"` }
  );
}

function persistState() {
  saveState(state, () => {
    showToast("Local browser storage is full — export a JSON backup");
  });
}

function hasActiveFilters(f) {
  const def = createDefaultFilters();
  return Object.keys(def).some((k) => k !== "sort" && f[k] !== def[k]);
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    btn.textContent = state.theme === "dark" ? "☀" : "☾";
    btn.title = state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
    btn.setAttribute("aria-label", btn.title);
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = state.theme === "dark" ? "#14110f" : "#f7f1e5";
}

function mutateState(label, mutator, { toast = null, allowUndo = true } = {}) {
  if (allowUndo) undoStack.push(label, state);
  mutator(state);
  persistState();
  renderAll();
  if (toast) showToast(toast, allowUndo ? () => performUndo() : null);
}

function performUndo() {
  const prev = undoStack.pop();
  if (!prev) { showToast("Nothing to undo"); return; }
  state = prev.state;
  persistState();
  applyTheme();
  renderAll();
  showToast(`Undid: ${prev.label}`);
}

function toggleListMember(listKey, hobbyId, labelAdd, labelRemove) {
  const h = getHobbyById(hobbyId);
  const name = h ? h.name : hobbyId;
  const exists = state[listKey].includes(hobbyId);
  mutateState(
    exists ? `${labelRemove} ${name}` : `${labelAdd} ${name}`,
    (s) => {
      if (exists) s[listKey] = s[listKey].filter((x) => x !== hobbyId);
      else { s[listKey].push(hobbyId); s.dismissed = s.dismissed.filter((x) => x !== hobbyId); }
    },
    { toast: `${exists ? labelRemove : labelAdd} "${name}"` }
  );
}

function toggleCompare(hobbyId) {
  const h = getHobbyById(hobbyId);
  if (!h) return;
  const list = state.compare || [];
  if (list.includes(hobbyId)) {
    mutateState(`Remove ${h.name} from compare`, (s) => {
      s.compare = (s.compare || []).filter((id) => id !== hobbyId);
    }, { allowUndo: false });
    return;
  }
  if (list.length >= 4) {
    showToast("Comparison tray holds up to 4 hobbies");
    return;
  }
  mutateState(`Add ${h.name} to compare`, (s) => {
    s.compare = [...(s.compare || []), hobbyId];
  }, { allowUndo: false });
}

function dismissHobby(hobbyId) {
  const h = getHobbyById(hobbyId);
  const name = h ? h.name : hobbyId;
  const already = state.dismissed.includes(hobbyId);
  mutateState(
    already ? `Restore ${name}` : `Dismiss ${name}`,
    (s) => {
      if (already) s.dismissed = s.dismissed.filter((x) => x !== hobbyId);
      else {
        s.dismissed.push(hobbyId);
        s.compare = (s.compare || []).filter((x) => x !== hobbyId);
      }
    },
    { toast: already ? `Restored "${name}"` : `Dismissed "${name}"` }
  );
}

function setStackStatus(hobbyId, targetStatus) {
  const h = getHobbyById(hobbyId);
  const name = h ? h.name : hobbyId;
  const inActive = (state.active || []).includes(hobbyId);
  const inPaused = (state.paused || []).includes(hobbyId);
  if (targetStatus === "active") {
    const label = inActive ? `Removed "${name}" from Active Stack` : `Added "${name}" to Active Stack`;
    mutateState(
      label,
      (s) => {
        s.active = (s.active || []).filter((x) => x !== hobbyId);
        s.paused = (s.paused || []).filter((x) => x !== hobbyId);
        if (!inActive) {
          s.active.push(hobbyId);
          s.dismissed = s.dismissed.filter((x) => x !== hobbyId);
        }
      },
      { toast: label }
    );
    return;
  }
  if (targetStatus === "paused") {
    const label = inPaused ? `Unpaused "${name}"` : `Paused "${name}"`;
    mutateState(
      label,
      (s) => {
        s.active = (s.active || []).filter((x) => x !== hobbyId);
        s.paused = (s.paused || []).filter((x) => x !== hobbyId);
        if (!inPaused) s.paused.push(hobbyId);
      },
      { toast: label }
    );
  }
}

function rejectQuizHobby(hobbyId, reason) {
  const h = getHobbyById(hobbyId);
  const name = h ? h.name : hobbyId;
  const reasonLabel = QUIZ_REJECTION_REASONS[reason] || "Skipped";
  quizUi = { ...quizUi, rejectingId: null };
  mutateState(
    `Skip ${name} (${reasonLabel})`,
    (s) => {
      if (!s.dismissed.includes(hobbyId)) s.dismissed.push(hobbyId);
      s.compare = (s.compare || []).filter((x) => x !== hobbyId);
      if (!s.quizRejections || typeof s.quizRejections !== "object") s.quizRejections = {};
      s.quizRejections[hobbyId] = {
        reason,
        cost: h?.cost,
        setup: h?.setup,
        session: h?.session,
        setting: h?.setting,
        energy: h?.energy,
        mentalLoad: h?.mentalLoad,
        domain: h?.domain,
      };
    },
    { toast: reason === "none" ? `Hidden "${name}"` : `Re-ranked away from "${reasonLabel}"` }
  );
}

function cycleProjectStatus(projectId) {
  const order = { idea: "active", active: "done", done: "idea" };
  mutateState("Update project status", (s) => {
    const p = (s.projects || []).find((x) => x.id === projectId);
    if (p) p.status = order[p.status] || "active";
  }, { allowUndo: false });
}

function toggleGearStatus(gearId) {
  mutateState("Toggle gear status", (s) => {
    const g = (s.gearInventory || []).find((x) => x.id === gearId);
    if (g) g.status = g.status === "owned" ? "wishlist" : "owned";
  }, { allowUndo: false });
}

function populateHobbySelect(selectId, preselectId = "", includeEmpty = false) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const sorted = [...allHobbies()].sort((a, b) => a.name.localeCompare(b.name));
  sel.innerHTML = (includeEmpty ? `<option value="">General / shared</option>` : "")
    + sorted.map((h) => `<option value="${escapeHtml(h.id)}">${escapeHtml(h.name)}</option>`).join("");
  if (preselectId) sel.value = preselectId;
}

function openProjectModal(hobbyId = "") {
  const form = document.getElementById("project-form");
  form.reset();
  populateHobbySelect("proj-hobby", hobbyId || (state.active?.[0] || state.shortlisted?.[0] || allHobbies()[0]?.id || ""), false);
  document.getElementById("project-modal").showModal();
  document.getElementById("proj-title")?.focus();
}

function openGearModal(hobbyId = "") {
  const form = document.getElementById("gear-form");
  form.reset();
  populateHobbySelect("gear-hobby", hobbyId, true);
  document.getElementById("gear-modal").showModal();
  document.getElementById("gear-name")?.focus();
}

function openBudgetModal() {
  const inp = document.getElementById("budget-amount");
  if (inp) inp.value = state.hobbyBudget !== null && state.hobbyBudget !== undefined ? String(state.hobbyBudget) : "";
  document.getElementById("budget-modal").showModal();
  inp?.focus();
}

function renderMiniTimer() {
  const bar = document.getElementById("mini-timer");
  const clock = document.getElementById("mini-timer-clock");
  const nameEl = document.getElementById("mini-timer-name");
  const toggleBtn = document.getElementById("mini-timer-toggle");
  const logBtn = document.getElementById("mini-timer-log");
  if (!bar || !clock || !nameEl || !toggleBtn || !logBtn) return;

  if (!timerState.hobbyId) {
    bar.classList.add("hidden");
    return;
  }
  const h = getHobbyById(timerState.hobbyId);
  if (!h) {
    bar.classList.add("hidden");
    return;
  }
  bar.classList.remove("hidden");
  clock.textContent = formatTimer(timerState.remaining);
  nameEl.textContent = h.name;
  toggleBtn.textContent = timerState.running ? "Pause" : "Resume";
  const elapsedSec = Math.max(0, timerState.totalSeconds - timerState.remaining);
  const elapsedMins = Math.max(1, Math.round(elapsedSec / 60));
  logBtn.classList.toggle("hidden", elapsedSec < 30);
  logBtn.textContent = `Log ${elapsedMins}m`;
}

function stopTimerInterval() {
  if (timerState.intervalId) { clearInterval(timerState.intervalId); timerState.intervalId = null; }
  timerState.running = false;
  document.title = "Hobby Atlas";
}

function startOrPauseTimer(hobbyId) {
  if (timerState.hobbyId === hobbyId && timerState.running) {
    stopTimerInterval();
    renderMiniTimer();
    refreshDrawerIfOpen();
    return;
  }
  if (timerState.hobbyId !== hobbyId) {
    stopTimerInterval();
    timerState.hobbyId = hobbyId;
    timerState.totalSeconds = timerState.defaultMinutes * 60;
    timerState.remaining = timerState.totalSeconds;
  }
  if (timerState.remaining <= 0) {
    timerState.totalSeconds = timerState.defaultMinutes * 60;
    timerState.remaining = timerState.totalSeconds;
  }
  timerState.running = true;
  timerState.intervalId = setInterval(() => {
    timerState.remaining -= 1;
    const h = getHobbyById(timerState.hobbyId);
    document.title = `${formatTimer(timerState.remaining)} · ${h ? h.name : "Hobby Atlas"}`;
    const disp = document.getElementById("drawer-timer-display");
    if (disp && openHobbyId === timerState.hobbyId) disp.textContent = formatTimer(timerState.remaining);
    renderMiniTimer();
    if (timerState.remaining <= 0) {
      const doneId = timerState.hobbyId;
      const mins = Math.max(1, Math.round(timerState.totalSeconds / 60));
      stopTimerInterval();
      timerState.hobbyId = null;
      renderMiniTimer();
      refreshDrawerIfOpen();
      if (state.timerSound !== false) playTimerChime();
      showToast(`Timer complete for "${h ? h.name : "hobby"}"`);
      openLogSessionModal(doneId, mins);
    }
  }, 1000);
  renderMiniTimer();
  refreshDrawerIfOpen();
}

function resetTimer() {
  stopTimerInterval();
  timerState.hobbyId = null;
  timerState.totalSeconds = timerState.defaultMinutes * 60;
  timerState.remaining = timerState.totalSeconds;
  renderMiniTimer();
  refreshDrawerIfOpen();
}

function countActiveDrawerFilters(f) {
  const def = createDefaultFilters();
  const keys = ["status", "domain", "cost", "gear", "setting", "setup", "session", "learningCurve", "commitment", "energy", "mentalLoad", "social", "ceiling", "tag", "similarTo", "preset"];
  let n = 0;
  for (const k of keys) if (f[k] !== def[k]) n += 1;
  return n;
}

function setFilterDrawerOpen(open) {
  const rail = document.getElementById("filter-rail");
  const backdrop = document.getElementById("filter-backdrop");
  const btn = document.getElementById("mobile-filter-btn");
  if (!rail) return;
  rail.classList.toggle("mobile-open", open);
  rail.setAttribute("aria-hidden", String(!open));
  backdrop?.classList.toggle("open", open);
  btn?.setAttribute("aria-expanded", String(open));
}

function setMoreMenuOpen(open) {
  const menu = document.getElementById("more-menu");
  const btn = document.getElementById("more-menu-btn");
  if (!menu || !btn) return;
  menu.classList.toggle("hidden", !open);
  btn.setAttribute("aria-expanded", String(open));
}

function renderQuizBanner() {
  const banner = document.getElementById("quiz-banner");
  if (!banner) return;
  if (!state.quiz) {
    banner.innerHTML = `
      <div class="quiz-banner-card">
        <div class="quiz-banner-left">
          <div class="quiz-banner-icon" aria-hidden="true">${renderIcon("sparkles")}</div>
          <div class="quiz-banner-copy">
            <strong>Not sure where to start?</strong>
            <span>Answer 7 quick questions to get ranked hobbies tailored to your budget, time, and mood.</span>
          </div>
        </div>
        <div class="quiz-banner-actions">
          <button type="button" class="btn btn-solid btn-sm" data-start-quiz="1">Take Match Quiz →</button>
        </div>
      </div>`;
    return;
  }
  const byMatch = filters.sort === "match";
  banner.innerHTML = `
    <div class="quiz-banner-compact">
      <span class="quiz-banner-compact-info">${renderIcon("sparkles")}<span>Your Match Quiz profile is saved${byMatch ? " — Explore is ranked by fit" : ""}</span></span>
      <div class="pill-group">
        ${!byMatch ? `<button type="button" class="btn btn-sm btn-primary" data-sort-by-match="1">Sort by Match %</button>` : ""}
        <button type="button" class="btn btn-sm" data-view-quiz-results="1">Top Matches</button>
        <button type="button" class="btn btn-sm btn-ghost" data-retake-quiz="1">Retake</button>
      </div>
    </div>`;
}

function switchView(nextView) {
  activeView = nextView;
  setMoreMenuOpen(false);
  setFilterDrawerOpen(false);
  if (nextView === "quiz" && !quizUi.phase) {
    quizUi.phase = state.quiz ? "results" : "step";
  }
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.viewTab === activeView));
  document.querySelectorAll("[data-view-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.viewPanel !== activeView));
  renderAll();
  window.scrollTo({ top: 0, behavior: "instant" });
}

function openDrawer(hobbyId) {
  const h = getHobbyById(hobbyId);
  if (!h) return;
  openInterestId = null;
  openHobbyId = hobbyId;
  renderDetailDrawer(h, allHobbies(), state, timerState, mergedInterestsData());
  document.getElementById("drawer-backdrop").classList.add("open");
  document.getElementById("detail-drawer").classList.add("open");
  syncFiltersToUrl(filters, activeView, openHobbyId);
}

function openInterestDrawer(interestId) {
  const it = getInterestById(interestId);
  if (!it) return;
  openHobbyId = null;
  openInterestId = interestId;
  renderInterestDrawer(it, mergedInterestsData(), allHobbies(), state);
  document.getElementById("drawer-backdrop").classList.add("open");
  document.getElementById("detail-drawer").classList.add("open");
  syncFiltersToUrl(filters, activeView, null);
}

function closeDrawer() {
  openHobbyId = null;
  openInterestId = null;
  document.getElementById("drawer-backdrop").classList.remove("open");
  document.getElementById("detail-drawer").classList.remove("open");
  syncFiltersToUrl(filters, activeView, null);
}

function refreshDrawerIfOpen() {
  if (openInterestId) {
    const it = getInterestById(openInterestId);
    if (it) renderInterestDrawer(it, mergedInterestsData(), allHobbies(), state);
    else closeDrawer();
    return;
  }
  if (!openHobbyId) return;
  const h = getHobbyById(openHobbyId);
  if (h) renderDetailDrawer(h, allHobbies(), state, timerState, mergedInterestsData());
  else closeDrawer();
}

function renderCompareTray() {
  const tray = document.getElementById("compare-tray");
  const countEl = document.getElementById("compare-count");
  const itemsEl = document.getElementById("compare-tray-items");
  if (!tray || !countEl || !itemsEl) return;

  const byId = new Map(allHobbies().map((h) => [h.id, h]));
  const selected = (state.compare || []).map((id) => byId.get(id)).filter(Boolean);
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

function openCompareModal() {
  const byId = new Map(allHobbies().map((h) => [h.id, h]));
  const selected = (state.compare || []).map((id) => byId.get(id)).filter(Boolean);
  renderCompareModalBody(document.getElementById("compare-modal-body"), selected, state);
  const dlg = document.getElementById("compare-modal");
  if (!dlg.open) dlg.showModal();
}

function refreshCompareModalIfOpen() {
  const dlg = document.getElementById("compare-modal");
  if (dlg?.open) openCompareModal();
}

function syncFilterInputsFromState() {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el && el.value !== String(v)) el.value = String(v); };
  setVal("search-input", filters.query);
  setVal("filter-domain", filters.domain);
  setVal("filter-setting", filters.setting);
  setVal("filter-cost", filters.cost);
  setVal("filter-gear", filters.gear || "all");
  setVal("filter-social", filters.social);
  setVal("filter-commitment", filters.commitment);
  setVal("filter-energy", filters.energy);
  setVal("filter-mental", filters.mentalLoad);
  setVal("filter-setup", filters.setup);
  setVal("filter-session", filters.session);
  setVal("filter-learning", filters.learningCurve);
  setVal("filter-ceiling", filters.ceiling);
  setVal("filter-status", filters.status);
  setVal("sort-select", filters.sort);
  document.querySelectorAll("[data-layout]").forEach((btn) => {
    const active = btn.dataset.layout === state.viewLayout;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  const filterDefaults = createDefaultFilters();
  const selectMap = {
    "filter-domain": "domain",
    "filter-setting": "setting",
    "filter-cost": "cost",
    "filter-gear": "gear",
    "filter-social": "social",
    "filter-commitment": "commitment",
    "filter-energy": "energy",
    "filter-mental": "mentalLoad",
    "filter-setup": "setup",
    "filter-session": "session",
    "filter-learning": "learningCurve",
    "filter-ceiling": "ceiling",
    "filter-status": "status",
  };
  for (const [id, key] of Object.entries(selectMap)) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("is-active-filter", (filters[key] ?? filterDefaults[key]) !== filterDefaults[key]);
  }
}

function captureFocusSelector() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const attrs = ["data-quiz-single", "data-quiz-multi", "data-domain-chip", "data-preset", "data-saved-preset", "data-tag", "data-step-idx", "data-rate", "data-clear-filter", "data-int-theme", "data-int-status-tab", "data-int-layout", "data-dir-persona", "data-dir-cat", "data-dir-tier", "data-dir-layout"];
  for (const attr of attrs) {
    if (el.hasAttribute(attr)) {
      const v = el.getAttribute(attr);
      const valAttr = el.getAttribute("data-val");
      if (valAttr !== null) return `[${attr}="${CSS.escape(v)}"][data-val="${CSS.escape(valAttr)}"]`;
      return `[${attr}="${CSS.escape(v)}"]`;
    }
  }
  return null;
}

function restoreFocusSelector(selector) {
  if (!selector) return;
  const active = document.activeElement;
  if (active && active !== document.body && document.contains(active)) return;
  try {
    const target = document.querySelector(selector);
    if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
  } catch {}
}

function renderAll() {
  const focusSel = captureFocusSelector();
  const catalog = allHobbies();
  const intDoc = mergedInterestsData();
  const filtered = filterAndSortHobbies(catalog, state, filters, intDoc);

  const elBench = document.getElementById("badge-bench");
  const elDis = document.getElementById("dismissed-count");
  if (elBench) elBench.textContent = String(new Set([...(state.active || []), ...state.shortlisted]).size);
  if (elDis) elDis.textContent = String(state.dismissed.length);

  const heroEyebrow = document.getElementById("hero-eyebrow");
  if (heroEyebrow) heroEyebrow.textContent = "Stored locally";

  syncFilterInputsFromState();
  syncFiltersToUrl(filters, activeView, openHobbyId);
  renderCompareTray();
  renderMiniTimer();
  refreshCompareModalIfOpen();

  if (activeView === "explore") {
    renderQuizBanner();
    const filterCount = countActiveDrawerFilters(filters);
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
      resultCountEl.textContent = `Showing ${filtered.length} ${filtered.length === 1 ? "hobby" : "hobbies"}`;
    }
    const freeBtn = document.querySelector("[data-quick-free]");
    const fastBtn = document.querySelector("[data-quick-fast]");
    if (freeBtn) freeBtn.classList.toggle("active", filters.cost === "free");
    if (fastBtn) fastBtn.classList.toggle("active", filters.session === "flexible");
    renderPresets(document.getElementById("preset-strip"), filters.preset, state.savedPresets || []);
    renderDomainStrip(document.getElementById("domain-strip"), catalog, state, filters.domain);
    renderTagCloud(document.getElementById("tag-cloud"), catalog, state, filters.tag);
    renderActiveFilterPills(document.getElementById("active-filters-bar"), filters, catalog);
    renderCatalog(
      document.getElementById("hobby-grid"),
      document.getElementById("empty-state"),
      filtered,
      state,
      catalog,
      exploreLimit,
      document.getElementById("explore-more-wrap")
    );
  } else if (activeView === "triage") {
    renderTriageView(document.getElementById("triage-root"), filtered, catalog, state, hasActiveFilters(filters));
    bindTriageTouchGestures();
  } else if (activeView === "quiz") {
    renderQuizView(document.getElementById("quiz-root"), quizDraft, catalog, state, quizUi);
  } else if (activeView === "bench") {
    renderBenchView(document.getElementById("bench-root"), catalog, state, benchSessionFilter, intDoc);
  } else if (activeView === "interests") {
    const intRoot = document.getElementById("interests-root");
    if (!interestsData) ensureInterestsLoaded();
    renderInterestsView(intRoot, intDoc, interestFilters, state);
  } else if (activeView === "directory") {
    const dirRoot = document.getElementById("directory-root");
    if (!directoryData) ensureDirectoryLoaded();
    renderDirectoryView(dirRoot, directoryData, directoryFilters, state);
  }
  refreshDrawerIfOpen();
  restoreFocusSelector(focusSel);
}

async function ensureInterestsLoaded() {
  if (interestsData || interestsLoading) return;
  if (window.__INTERESTS_DATA__ && Array.isArray(window.__INTERESTS_DATA__.interests)) {
    interestsData = window.__INTERESTS_DATA__;
    return;
  }
  interestsLoading = true;
  try {
    const res = await fetch("./data/interests.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    interestsData = await res.json();
    if (activeView === "interests") renderInterestsView(document.getElementById("interests-root"), mergedInterestsData(), interestFilters, state);
  } catch {
    const intRoot = document.getElementById("interests-root");
    if (intRoot && activeView === "interests") {
      intRoot.innerHTML = `<div class="empty-state">Could not load data/interests.json. Serve this folder via a local HTTP server or open hobby-atlas-standalone.html directly.</div>`;
    }
  } finally {
    interestsLoading = false;
  }
}

async function ensureDirectoryLoaded() {
  if (directoryData || directoryLoading) return;
  if (window.__INTERESTS_DATA__ && Array.isArray(window.__INTERESTS_DATA__.interests)) {
    interestsData = window.__INTERESTS_DATA__;
  } else {
    ensureInterestsLoaded();
  }
  if (window.__DIRECTORY_DATA__ && Array.isArray(window.__DIRECTORY_DATA__.hobbies)) {
    directoryData = window.__DIRECTORY_DATA__;
    return;
  }
  directoryLoading = true;
  try {
    const res = await fetch("./data/directory.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    directoryData = await res.json();
    if (activeView === "directory") renderDirectoryView(document.getElementById("directory-root"), directoryData, directoryFilters, state);
  } catch {
    const dirRoot = document.getElementById("directory-root");
    if (dirRoot && activeView === "directory") {
      dirRoot.innerHTML = `<div class="empty-state">Could not load data/directory.json. Serve this folder via a local HTTP server or open hobby-atlas-standalone.html directly.</div>`;
    }
  } finally {
    directoryLoading = false;
  }
}

function runTriageAction(action) {
  const card = document.getElementById("triage-card");
  if (!card) return;
  const id = card.dataset.triageId;
  const h = getHobbyById(id);
  if (!h) return;
  const animMap = { dismiss: "anim-left", shortlist: "anim-right", tried: "anim-up", skip: "anim-down" };
  card.classList.add(animMap[action] || "anim-down");
  setTimeout(() => {
    if (action === "dismiss") mutateState(`Pass ${h.name}`, (s) => { if (!s.dismissed.includes(id)) s.dismissed.push(id); });
    else if (action === "shortlist") mutateState(`Shortlist ${h.name}`, (s) => { if (!s.shortlisted.includes(id)) s.shortlisted.push(id); });
    else if (action === "tried") mutateState(`Mark tried ${h.name}`, (s) => { if (!s.tried.includes(id)) s.tried.push(id); });
    else if (action === "skip") mutateState(`Skip ${h.name}`, (s) => { if (!s.skipped.includes(id)) s.skipped.push(id); });
  }, 155);
}

function bindTriageTouchGestures() {
  const card = document.getElementById("triage-card");
  if (!card) return;
  let startX = 0, startY = 0;
  card.addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }, { passive: true });
  card.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy)) runTriageAction(dx > 0 ? "shortlist" : "dismiss");
  }, { passive: true });
}

function openLogSessionModal(hobbyId, presetMinutes = 15, existingSession = null) {
  const h = getHobbyById(hobbyId);
  if (!h && !existingSession) return;
  document.getElementById("log-modal-title").textContent = existingSession ? "Edit Session" : "Log Session";
  document.getElementById("log-edit-id").value = existingSession ? existingSession.id : "";
  document.getElementById("log-hobby-id").value = existingSession ? existingSession.hobbyId : h.id;
  document.getElementById("log-hobby-name").textContent = h ? h.name : (existingSession?.hobbyId || "");
  document.getElementById("log-minutes").value = String(existingSession ? existingSession.minutes : presetMinutes);
  document.getElementById("log-date").value = existingSession ? existingSession.date : todayIso();
  document.getElementById("log-quantity").value = existingSession && existingSession.quantity !== undefined && existingSession.quantity !== null ? String(existingSession.quantity) : "";
  const targetHid = existingSession ? existingSession.hobbyId : h.id;
  document.getElementById("log-unit").value = existingSession?.unit || state.sessionUnits?.[targetHid] || "";
  document.getElementById("log-rating").value = String(existingSession ? (existingSession.rating || 4) : (state.ratings[h.id] || 4));
  document.getElementById("log-note").value = existingSession ? (existingSession.note || "") : "";
  document.getElementById("log-modal").showModal();
}

function openDismissedModal() {
  const list = document.getElementById("dismissed-list");
  const search = (document.getElementById("dismissed-search")?.value || "").trim().toLowerCase();
  const items = allHobbies().filter((h) => state.dismissed.includes(h.id) && (!search || h.name.toLowerCase().includes(search)));
  list.innerHTML = items.length
    ? items.map((h) => `<div class="session-row"><div><strong>${escapeHtml(h.name)}</strong><span style="color:var(--muted);margin-left:6px;font-size:0.78rem">${escapeHtml(h.domain)}</span></div><button class="btn btn-sm" data-restore-id="${escapeHtml(h.id)}">Restore</button></div>`).join("")
    : `<p style="color:var(--muted);margin:8px 0">No dismissed hobbies${search ? " matching search" : ""}.</p>`;
  const dlg = document.getElementById("dismissed-modal");
  if (!dlg.open) dlg.showModal();
}

function renderPickerResult() {
  const out = document.getElementById("picker-result");
  if (!out) return;
  const maxTime = document.getElementById("picker-time")?.value || "short";
  const energy = document.getElementById("picker-energy")?.value || "all";
  const setting = document.getElementById("picker-setting")?.value || "all";
  const preferStack = Boolean(document.getElementById("picker-prefer-stack")?.checked);
  const freeOnly = Boolean(document.getElementById("picker-free-only")?.checked);
  const { hobby: h, source, poolSize } = pickContextHobby(allHobbies(), state, filters, {
    maxTime,
    energy,
    setting,
    preferStack,
    freeOnly,
    excludeId: pickerLastId,
  });
  if (!h) {
    out.innerHTML = `<p style="margin:0;color:var(--muted);font-size:0.86rem">No hobbies match those constraints right now. Try broadening time, energy, or setting.</p>`;
    return;
  }
  pickerLastId = h.id;
  const isStarred = state.shortlisted.includes(h.id);
  const sourceLabel = source === "stack" ? "From your Bench" : source === "filtered" ? "From filtered Explore" : "From full catalog";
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
      <span class="badge ${h.cost === "free" ? "badge-free" : ""}">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</span>
      <span class="badge">${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</span>
      ${h.setup ? `<span class="badge">${escapeHtml(SETUP_SHORT[h.setup] || h.setup)}</span>` : ""}
      ${h.session ? `<span class="badge tabular">${escapeHtml(SESSION_SHORT[h.session] || h.session)}</span>` : ""}
      <span class="hairline-meta tabular">${poolSize} option${poolSize === 1 ? "" : "s"}</span>
    </div>
    ${h.firstTenMinutes?.[0] ? `<div class="picker-step-box"><strong>First step:</strong> ${escapeHtml(h.firstTenMinutes[0])}</div>` : ""}
    <div class="pill-group">
      <button type="button" class="btn btn-sm btn-solid" data-picker-open="${escapeHtml(h.id)}">Open Details</button>
      <button type="button" class="btn btn-sm" data-picker-start="${escapeHtml(h.id)}">▶ Start 10m Timer</button>
      <button type="button" class="btn btn-sm ${isStarred ? "btn-primary" : ""}" data-picker-star="${escapeHtml(h.id)}">${isStarred ? "★ Saved" : "☆ Shortlist"}</button>
    </div>`;
}

function openPickerModal() {
  pickerLastId = null;
  renderPickerResult();
  const dlg = document.getElementById("picker-modal");
  if (dlg && !dlg.open) dlg.showModal();
}

function openCustomInterestModal() {
  const form = document.getElementById("interest-form");
  const themeSel = document.getElementById("int-new-theme");
  if (form) form.reset();
  if (themeSel && interestsData?.themes) {
    themeSel.innerHTML = interestsData.themes
      .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`)
      .join("");
  }
  const dlg = document.getElementById("interest-modal");
  if (dlg && !dlg.open) dlg.showModal();
  document.getElementById("int-new-name")?.focus();
}

function buildInterestsMarkdown() {
  const doc = mergedInterestsData();
  const is = getInterestState(state);
  const byId = new Map((doc?.interests || []).map((it) => [it.id, it]));
  const sections = [];
  const formatGroup = (title, ids) => {
    const items = ids.map((id) => byId.get(id)).filter(Boolean);
    if (!items.length) return;
    const lines = [`## ${title}`, ""];
    for (const it of items) {
      const rating = is.ratings[it.id] ? ` · ★${is.ratings[it.id]}/5` : "";
      const note = is.notes[it.id]?.trim() ? `\n  - Note: ${is.notes[it.id].trim()}` : "";
      lines.push(`- **${it.name}**${rating} — ${it.tagline}${note}`);
    }
    sections.push(lines.join("\n"));
  };
  formatGroup("Following", is.following);
  formatGroup("Curious", is.curious);
  if (is.savedLinks.length) {
    const lines = ["## Reading & Watch Queue", ""];
    for (const l of is.savedLinks) {
      const mark = l.done ? "x" : " ";
      lines.push(`- [${mark}] [${l.title}](${l.url}) (${l.format})`);
    }
    sections.push(lines.join("\n"));
  }
  return sections.length ? `# My Interests\n\n${sections.join("\n\n")}` : "# My Interests\n\nNo followed, curious, or queued topics yet.";
}

function buildQueueMarkdown() {
  const is = getInterestState(state);
  if (!is.savedLinks.length) return "# Reading & Watch Queue\n\nEmpty.";
  const lines = ["# Reading & Watch Queue", ""];
  for (const l of is.savedLinks) {
    const mark = l.done ? "x" : " ";
    lines.push(`- [${mark}] [${l.title}](${l.url}) (${l.format})`);
  }
  return lines.join("\n");
}

function openIoModal() {
  const sumEl = document.getElementById("io-summary");
  if (sumEl) {
    const is = getInterestState(state);
    const totalMins = state.sessions.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
    const ratingCount = Object.values(is.ratings || {}).filter((n) => n > 0).length;
    const parts = [
      `<span><strong class="tabular">${(state.active || []).length}</strong> active</span>`,
      `<span><strong class="tabular">${state.shortlisted.length}</strong> shortlisted</span>`,
      `<span><strong class="tabular">${state.tried.length}</strong> tried</span>`,
      `<span><strong class="tabular">${state.dismissed.length}</strong> dismissed</span>`,
      `<span><strong class="tabular">${state.sessions.length}</strong> sessions (${totalMins}m)</span>`,
      `<span><strong class="tabular">${(state.projects || []).length}</strong> projects</span>`,
      `<span><strong class="tabular">${(state.gearInventory || []).length}</strong> gear</span>`,
      `<span><strong class="tabular">${is.following.length}</strong> following · <strong class="tabular">${is.curious.length}</strong> curious</span>`,
      `<span><strong class="tabular">${is.savedLinks.length}</strong> queued</span>`,
      ...(is.custom.length ? [`<span><strong class="tabular">${is.custom.length}</strong> custom interests</span>`] : []),
      ...(ratingCount ? [`<span><strong class="tabular">${ratingCount}</strong> rated interests</span>`] : []),
    ];
    sumEl.innerHTML = parts.join("");
  }
  document.getElementById("io-textarea").value = JSON.stringify(state, null, 2);
  document.getElementById("io-modal").showModal();
}

function buildMarkdownExport(hobbiesList, heading = "Hobby Atlas Export") {
  const lines = [`# ${heading}`, ""];
  for (const h of hobbiesList) {
    const rating = state.ratings[h.id] ? ` · ★${state.ratings[h.id]}/5` : "";
    const note = state.notes[h.id] ? `\n  - Note: ${state.notes[h.id]}` : "";
    const setupPart = h.setup && h.setup !== "quick" ? `, ${SETUP_SHORT[h.setup] || h.setup}` : "";
    const sessPart = h.session && h.session !== "flexible" ? `, ${SESSION_SHORT[h.session] || h.session}` : "";
    const curvePart = h.learningCurve ? `, ${LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve} start` : "";
    lines.push(`- **${h.name}** (${COST_LABELS[h.cost] || h.cost}, ${SETTING_LABELS[h.setting] || h.setting}${setupPart}${sessPart}${curvePart}${rating}) — ${h.tagline}${note}`);
  }
  return lines.join("\n");
}

function buildSessionsCsv() {
  const byId = new Map(allHobbies().map((h) => [h.id, h]));
  const header = ["date", "hobby_id", "hobby_name", "domain", "minutes", "quantity", "unit", "rating", "note"].join(",");
  const rows = state.sessions.map((s) => {
    const h = byId.get(s.hobbyId);
    return [
      csvCell(s.date),
      csvCell(s.hobbyId),
      csvCell(h ? h.name : s.hobbyId),
      csvCell(h ? h.domain : ""),
      csvCell(s.minutes),
      csvCell(s.quantity ?? ""),
      csvCell(s.unit || ""),
      csvCell(s.rating || ""),
      csvCell(s.note || ""),
    ].join(",");
  });
  return [header, ...rows].join("\n");
}

function getCommandItems(query) {
  const q = query.trim().toLowerCase();
  const commands = [
    { type: "cmd", id: "view-explore", label: "Go to Explore Catalog", sub: "View" },
    { type: "cmd", id: "view-interests", label: "Explore Interests (Passive Topics)", sub: "View" },
    { type: "cmd", id: "view-quiz", label: "Open Match Quiz", sub: "View" },
    { type: "cmd", id: "view-triage", label: "Go to Triage Deck", sub: "View" },
    { type: "cmd", id: "view-bench", label: "Go to My Bench & Session Log", sub: "View" },
    { type: "cmd", id: "compare", label: `Open Side-by-Side Comparison (${(state.compare || []).length})`, sub: "Compare" },
    { type: "cmd", id: "picker", label: "Pick a Hobby for Right Now", sub: "Action" },
    { type: "cmd", id: "add-interest", label: "Create Custom Interest", sub: "Action" },
    { type: "cmd", id: "add-project", label: "Add Project / Milestone", sub: "Action" },
    { type: "cmd", id: "add-gear", label: "Add Gear / Wishlist Item", sub: "Action" },
    { type: "cmd", id: "toggle-cozy", label: `${state.cozyMode ? "Disable" : "Enable"} Streak-Free Mode`, sub: "Preference" },
    { type: "cmd", id: "set-budget", label: "Set Hobby Gear Budget", sub: "Preference" },
    { type: "cmd", id: "preset-zero", label: "Filter: Zero-Barrier & Free", sub: "Preset" },
    { type: "cmd", id: "shortcuts", label: "Show Keyboard Shortcuts", sub: "Help" },
    { type: "cmd", id: "toggle-theme", label: "Toggle Light / Dark Theme", sub: "Theme" },
    { type: "cmd", id: "undo", label: "Undo Last Action", sub: "Action" },
  ];
  const hobbyMatches = allHobbies()
    .filter((h) => !q || `${h.name} ${h.tagline} ${(h.tags || []).join(" ")}`.toLowerCase().includes(q))
    .slice(0, q ? 10 : 5)
    .map((h) => ({ type: "hobby", id: h.id, label: h.name, sub: `${h.domain} · ${COST_LABELS[h.cost] || h.cost}${h.setup && h.setup !== "quick" ? ` · ${SETUP_SHORT[h.setup] || h.setup}` : ""}` }));
  const interestMatches = (mergedInterestsData()?.interests || [])
    .filter((it) => q && `${it.name} ${it.tagline} ${(it.rabbitHoles || []).join(" ")}`.toLowerCase().includes(q))
    .slice(0, 6)
    .map((it) => ({ type: "interest", id: it.id, label: it.name, sub: `Interest · ${it.theme}` }));
  const cmdMatches = commands.filter((c) => !q || `${c.label} ${c.sub}`.toLowerCase().includes(q));
  return [...cmdMatches, ...interestMatches, ...hobbyMatches].slice(0, 14);
}

function renderCommandPalette() {
  const input = document.getElementById("cmd-input");
  const list = document.getElementById("cmd-list");
  const items = getCommandItems(input.value);
  cmdSelectedIndex = Math.min(cmdSelectedIndex, Math.max(0, items.length - 1));
  list.innerHTML = items.length
    ? items.map((it, idx) => `<button type="button" class="cmd-item ${idx === cmdSelectedIndex ? "selected" : ""}" data-cmd-idx="${idx}"><span>${escapeHtml(it.label)}</span><span class="cmd-sub">${escapeHtml(it.sub)}</span></button>`).join("")
    : `<div style="padding:14px;color:var(--muted);font-size:0.85rem">No matches</div>`;
  list._items = items;
}

function executeCommandItem(item) {
  document.getElementById("cmd-modal").close();
  if (!item) return;
  if (item.type === "hobby") { openDrawer(item.id); return; }
  if (item.type === "interest") { openInterestDrawer(item.id); return; }
  switch (item.id) {
    case "view-explore": switchView("explore"); break;
    case "view-triage": switchView("triage"); break;
    case "view-quiz": switchView("quiz"); break;
    case "view-bench": switchView("bench"); break;
    case "view-interests": switchView("interests"); break;
    case "compare": openCompareModal(); break;
    case "picker": openPickerModal(); break;
    case "add-interest": openCustomInterestModal(); break;
    case "add-project": openProjectModal(); break;
    case "add-gear": openGearModal(); break;
    case "toggle-cozy":
      mutateState("Toggle streak-free mode", (s) => { s.cozyMode = !s.cozyMode; }, {
        toast: state.cozyMode ? "Streak mode restored" : "Streak-free mode on",
        allowUndo: false,
      });
      break;
    case "set-budget": openBudgetModal(); break;
    case "preset-zero": applyPreset("zero-barrier"); switchView("explore"); break;
    case "shortcuts": document.getElementById("shortcuts-modal").showModal(); break;
    case "toggle-theme": toggleTheme(); break;
    case "undo": performUndo(); break;
  }
}

function toggleTheme() { state.theme = state.theme === "dark" ? "light" : "dark"; persistState(); applyTheme(); }

function applyPreset(presetId) {
  const preset = QUICK_PRESETS.find((p) => p.id === presetId) || (state.savedPresets || []).find((p) => p.id === presetId);
  if (!preset) return;
  exploreLimit = EXPLORE_PAGE_SIZE;
  filters = filters.preset === presetId ? createDefaultFilters() : { ...createDefaultFilters(), ...preset.patch, preset: presetId };
  renderAll();
}

function wireEvents() {
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.viewTab)));
  document.getElementById("brand-home").addEventListener("click", () => switchView("explore"));
  document.getElementById("brand-home").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); switchView("explore"); } });
  document.getElementById("cmd-btn").addEventListener("click", () => {
    const dlg = document.getElementById("cmd-modal"), inp = document.getElementById("cmd-input");
    inp.value = ""; cmdSelectedIndex = 0; renderCommandPalette(); dlg.showModal(); inp.focus();
  });
  document.getElementById("dismissed-btn").addEventListener("click", openDismissedModal);
  document.getElementById("open-picker-btn")?.addEventListener("click", openPickerModal);
  document.getElementById("picker-reroll-btn")?.addEventListener("click", renderPickerResult);
  ["picker-time", "picker-energy", "picker-setting", "picker-prefer-stack", "picker-free-only"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => { pickerLastId = null; renderPickerResult(); });
  });
  document.getElementById("picker-result")?.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-picker-open]");
    if (openBtn) { document.getElementById("picker-modal").close(); openDrawer(openBtn.dataset.pickerOpen); return; }
    const startBtn = e.target.closest("[data-picker-start]");
    if (startBtn) {
      const hid = startBtn.dataset.pickerStart;
      timerState.defaultMinutes = 10;
      document.getElementById("picker-modal").close();
      openDrawer(hid);
      startOrPauseTimer(hid);
      return;
    }
    const starBtn = e.target.closest("[data-picker-star]");
    if (starBtn) {
      const hid = starBtn.dataset.pickerStar;
      toggleListMember("shortlisted", hid, "Shortlisted", "Removed from shortlist");
      const nowStarred = state.shortlisted.includes(hid);
      starBtn.classList.toggle("btn-primary", nowStarred);
      starBtn.textContent = nowStarred ? "★ Saved" : "☆ Shortlist";
    }
  });
  document.getElementById("io-btn").addEventListener("click", openIoModal);
  document.getElementById("shortcuts-btn").addEventListener("click", () => document.getElementById("shortcuts-modal").showModal());
  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);

  document.getElementById("more-menu-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    const menu = document.getElementById("more-menu");
    setMoreMenuOpen(menu.classList.contains("hidden"));
  });
  document.getElementById("more-menu").addEventListener("click", (e) => {
    if (e.target.closest(".more-menu-item")) setMoreMenuOpen(false);
  });

  document.getElementById("quiz-banner").addEventListener("click", (e) => {
    if (e.target.closest("[data-start-quiz]") || e.target.closest("[data-retake-quiz]")) {
      quizUi = { phase: "step", stepIndex: 0 };
      switchView("quiz");
      return;
    }
    if (e.target.closest("[data-view-quiz-results]")) {
      quizDraft = getQuizDraft(state);
      quizUi = { phase: "results", stepIndex: 0 };
      switchView("quiz");
      return;
    }
    if (e.target.closest("[data-sort-by-match]")) {
      filters.sort = "match";
      renderAll();
    }
  });

  document.getElementById("quick-toggles").addEventListener("click", (e) => {
    if (e.target.closest("[data-quick-free]")) {
      filters.cost = filters.cost === "free" ? "all" : "free";
      filters.preset = null;
      exploreLimit = EXPLORE_PAGE_SIZE;
      renderAll();
      return;
    }
    if (e.target.closest("[data-quick-fast]")) {
      filters.session = filters.session === "flexible" ? "all" : "flexible";
      filters.preset = null;
      exploreLimit = EXPLORE_PAGE_SIZE;
      renderAll();
    }
  });

  const mobileFilterBtn = document.getElementById("mobile-filter-btn");
  mobileFilterBtn.addEventListener("click", () => {
    const rail = document.getElementById("filter-rail");
    setFilterDrawerOpen(!rail.classList.contains("mobile-open"));
  });
  document.getElementById("filter-close-btn").addEventListener("click", () => setFilterDrawerOpen(false));
  document.getElementById("filter-apply-btn")?.addEventListener("click", () => setFilterDrawerOpen(false));
  document.getElementById("filter-reset-foot-btn")?.addEventListener("click", () => { filters = createDefaultFilters(); exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });
  document.getElementById("filter-backdrop").addEventListener("click", () => setFilterDrawerOpen(false));

  const bindFilter = (id, key, transform = (v) => v) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", () => { filters[key] = transform(el.value); filters.preset = null; exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });
  };
  bindFilter("search-input", "query"); bindFilter("filter-domain", "domain"); bindFilter("filter-setting", "setting");
  bindFilter("filter-cost", "cost"); bindFilter("filter-gear", "gear"); bindFilter("filter-social", "social");
  bindFilter("filter-commitment", "commitment"); bindFilter("filter-energy", "energy"); bindFilter("filter-mental", "mentalLoad");
  bindFilter("filter-setup", "setup"); bindFilter("filter-session", "session");
  bindFilter("filter-learning", "learningCurve");
  bindFilter("filter-ceiling", "ceiling"); bindFilter("filter-status", "status");
  bindFilter("sort-select", "sort");

  document.getElementById("reset-all-filters").addEventListener("click", () => { filters = createDefaultFilters(); exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });
  document.querySelectorAll("[data-layout]").forEach((btn) => btn.addEventListener("click", () => { state.viewLayout = btn.dataset.layout; persistState(); renderAll(); }));

  document.getElementById("preset-strip").addEventListener("click", (e) => {
    const presetBtn = e.target.closest("[data-preset]");
    if (presetBtn) { applyPreset(presetBtn.dataset.preset); return; }
    const savedBtn = e.target.closest("[data-saved-preset]");
    if (savedBtn) { applyPreset(savedBtn.dataset.savedPreset); return; }
    const delBtn = e.target.closest("[data-delete-preset]");
    if (delBtn) {
      const id = delBtn.dataset.deletePreset;
      mutateState("Delete saved view", (s) => {
        s.savedPresets = (s.savedPresets || []).filter((p) => p.id !== id);
        if (filters.preset === id) filters.preset = null;
      }, { toast: "Removed saved view" });
      return;
    }
    if (e.target.closest("#reset-filters-inline")) { filters = createDefaultFilters(); exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); }
  });

  document.getElementById("domain-strip").addEventListener("click", (e) => {
    const domBtn = e.target.closest("[data-domain-chip]");
    if (!domBtn) return;
    const dom = domBtn.dataset.domainChip;
    filters.domain = filters.domain === dom && dom !== "all" ? "all" : dom;
    filters.preset = null;
    exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
  });

  document.getElementById("tag-cloud").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-tag]");
    if (!chip) return;
    filters.tag = filters.tag === chip.dataset.tag ? null : chip.dataset.tag;
    filters.preset = null;
    exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
  });

  document.getElementById("active-filters-bar").addEventListener("click", (e) => {
    if (e.target.closest("#save-filter-view-btn")) {
      const inp = document.getElementById("preset-name-input");
      inp.value = "";
      document.getElementById("save-preset-modal").showModal();
      inp.focus();
      return;
    }
    const btn = e.target.closest("[data-clear-filter]");
    if (!btn) return;
    const def = createDefaultFilters();
    filters[btn.dataset.clearFilter] = def[btn.dataset.clearFilter];
    filters.preset = null;
    exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
  });

  document.getElementById("save-preset-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const label = document.getElementById("preset-name-input").value.trim();
    if (!label) return;
    const patch = { ...filters };
    delete patch.preset;
    const id = `saved-${Date.now()}`;
    mutateState(`Save view "${label}"`, (s) => {
      s.savedPresets = [{ id, label, patch }, ...(s.savedPresets || [])].slice(0, 12);
    }, { toast: `Saved view "${label}"` });
    filters.preset = id;
    document.getElementById("save-preset-modal").close();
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
      if (act === "star") toggleListMember("shortlisted", id, "Shortlisted", "Removed from shortlist");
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
    if (e.target.closest("[data-explore-more]")) {
      exploreLimit += EXPLORE_PAGE_SIZE;
      renderAll();
      return;
    }
    if (e.target.closest("[data-explore-all]")) {
      exploreLimit = Infinity;
      renderAll();
    }
  });

  document.getElementById("compare-tray").addEventListener("click", (e) => {
    const rem = e.target.closest("[data-compare-remove]");
    if (rem) { toggleCompare(rem.dataset.compareRemove); return; }
    if (e.target.closest("#compare-open-btn")) { openCompareModal(); return; }
    if (e.target.closest("#compare-clear-btn")) {
      mutateState("Clear comparison", (s) => { s.compare = []; }, { allowUndo: false });
    }
  });

  document.getElementById("compare-modal-body").addEventListener("click", (e) => {
    const rem = e.target.closest("[data-compare-remove]");
    if (rem) { toggleCompare(rem.dataset.compareRemove); return; }
    const openBtn = e.target.closest("[data-compare-open]");
    if (openBtn) { document.getElementById("compare-modal").close(); openDrawer(openBtn.dataset.compareOpen); return; }
    const starBtn = e.target.closest("[data-compare-star]");
    if (starBtn) { toggleListMember("shortlisted", starBtn.dataset.compareStar, "Shortlisted", "Removed from shortlist"); }
  });

  document.getElementById("compare-modal-clear").addEventListener("click", () => {
    mutateState("Clear comparison", (s) => { s.compare = []; }, { allowUndo: false });
    document.getElementById("compare-modal").close();
  });

  document.getElementById("mini-timer-toggle").addEventListener("click", () => {
    if (timerState.hobbyId) startOrPauseTimer(timerState.hobbyId);
  });
  document.getElementById("mini-timer-log").addEventListener("click", () => {
    if (!timerState.hobbyId) return;
    const elapsedSec = Math.max(0, timerState.totalSeconds - timerState.remaining);
    const mins = Math.max(1, Math.round(elapsedSec / 60));
    const targetId = timerState.hobbyId;
    resetTimer();
    openLogSessionModal(targetId, mins);
  });
  document.getElementById("mini-timer-open").addEventListener("click", () => {
    if (timerState.hobbyId) openDrawer(timerState.hobbyId);
  });
  document.getElementById("mini-timer-reset").addEventListener("click", resetTimer);

  document.getElementById("drawer-close").addEventListener("click", closeDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);

  document.getElementById("drawer-body").addEventListener("click", (e) => {
    if (openInterestId) {
      const intRateBtn = e.target.closest("[data-int-rate]");
      if (intRateBtn) {
        const val = Number(intRateBtn.dataset.intRate);
        mutateState(`Rate interest ${val}/5`, (s) => {
          if (!s.interests) s.interests = { following: [], curious: [], dismissed: [], notes: {}, savedLinks: [], ratings: {}, custom: [] };
          if (!s.interests.ratings) s.interests.ratings = {};
          s.interests.ratings[openInterestId] = s.interests.ratings[openInterestId] === val ? 0 : val;
        }, { allowUndo: false });
        return;
      }
      const savePick = e.target.closest("[data-int-save-pick]");
      if (savePick) {
        const interestId = savePick.dataset.intSavePick;
        const url = savePick.dataset.pickUrl;
        const title = savePick.dataset.pickTitle;
        const format = savePick.dataset.pickFormat || "article";
        const exists = (state.interests?.savedLinks || []).some((l) => l.interestId === interestId && l.url === url);
        mutateState(exists ? "Remove from queue" : "Save to queue", (s) => {
          if (!s.interests) s.interests = { following: [], curious: [], dismissed: [], notes: {}, savedLinks: [] };
          if (!Array.isArray(s.interests.savedLinks)) s.interests.savedLinks = [];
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
        }, { toast: exists ? "Removed from queue" : "Saved to queue" });
        return;
      }
      const relInt = e.target.closest("[data-int-open-rel]");
      if (relInt) { openInterestDrawer(relInt.dataset.intOpenRel); return; }
      const relHobby = e.target.closest("[data-open-hobby]");
      if (relHobby) { openDrawer(relHobby.dataset.openHobby); return; }
      return;
    }
    if (!openHobbyId) return;
    const relInterest = e.target.closest("[data-open-interest]");
    if (relInterest) { openInterestDrawer(relInterest.dataset.openInterest); return; }
    const rateBtn = e.target.closest("[data-rate]");
    if (rateBtn) { const val = Number(rateBtn.dataset.rate); mutateState(`Rate hobby ${val}/5`, (s) => { s.ratings[openHobbyId] = s.ratings[openHobbyId] === val ? 0 : val; }, { allowUndo: false }); return; }
    const relBtn = e.target.closest("[data-open-related]");
    if (relBtn) { openDrawer(relBtn.dataset.openRelated); return; }
    const simBtn = e.target.closest("[data-find-similar]");
    if (simBtn) {
      const targetId = simBtn.dataset.findSimilar;
      closeDrawer();
      filters = createDefaultFilters();
      filters.similarTo = targetId;
      exploreLimit = EXPLORE_PAGE_SIZE;
      switchView("explore");
      return;
    }
    const logBtn = e.target.closest("[data-open-log]");
    if (logBtn) { openLogSessionModal(logBtn.dataset.openLog, 15); return; }
    const addGearBtn = e.target.closest("[data-open-add-gear]");
    if (addGearBtn) { openGearModal(addGearBtn.dataset.openAddGear || openHobbyId); return; }
    const toggleGearBtn = e.target.closest("[data-gear-toggle]");
    if (toggleGearBtn) { toggleGearStatus(toggleGearBtn.dataset.gearToggle); return; }
    const delGearBtn = e.target.closest("[data-gear-delete]");
    if (delGearBtn) {
      const id = delGearBtn.dataset.gearDelete;
      mutateState("Remove gear item", (s) => { s.gearInventory = (s.gearInventory || []).filter((g) => g.id !== id); }, { toast: "Removed gear item" });
      return;
    }
    const addProjBtn = e.target.closest("[data-open-add-project]");
    if (addProjBtn) { openProjectModal(addProjBtn.dataset.openAddProject || openHobbyId); return; }
    const cycleProjBtn = e.target.closest("[data-project-cycle]");
    if (cycleProjBtn) { cycleProjectStatus(cycleProjBtn.dataset.projectCycle); return; }
    const delProjBtn = e.target.closest("[data-project-delete]");
    if (delProjBtn) {
      const id = delProjBtn.dataset.projectDelete;
      mutateState("Delete project", (s) => { s.projects = (s.projects || []).filter((p) => p.id !== id); }, { toast: "Removed project" });
      return;
    }
    if (e.target.closest("[data-toggle-sound]")) {
      state.timerSound = state.timerSound === false;
      persistState();
      refreshDrawerIfOpen();
      return;
    }
    const setTimerBtn = e.target.closest("[data-timer-set]");
    if (setTimerBtn) {
      stopTimerInterval();
      timerState.defaultMinutes = Number(setTimerBtn.dataset.timerSet);
      timerState.hobbyId = null;
      timerState.totalSeconds = timerState.defaultMinutes * 60;
      timerState.remaining = timerState.totalSeconds;
      renderMiniTimer();
      refreshDrawerIfOpen();
      return;
    }
    const toggleTimerBtn = e.target.closest("[data-timer-toggle]");
    if (toggleTimerBtn) { startOrPauseTimer(toggleTimerBtn.dataset.timerToggle); return; }
    const finishTimerBtn = e.target.closest("[data-timer-finish]");
    if (finishTimerBtn) {
      const mins = Number(finishTimerBtn.dataset.timerFinish) || 1;
      const targetId = openHobbyId;
      resetTimer();
      openLogSessionModal(targetId, mins);
      return;
    }
    if (e.target.closest("[data-timer-reset]")) resetTimer();
  });

  document.getElementById("drawer-body").addEventListener("change", (e) => {
    if (!openHobbyId) return;
    const cb = e.target.closest("[data-step-idx]");
    if (cb) {
      const idx = Number(cb.dataset.stepIdx);
      mutateState("Toggle action step", (s) => {
        const cur = new Set(s.stepsDone[openHobbyId] || []);
        if (cb.checked) cur.add(idx); else cur.delete(idx);
        s.stepsDone[openHobbyId] = [...cur];
      }, { allowUndo: false });
      return;
    }
    const nextCb = e.target.closest("[data-next-step-idx]");
    if (nextCb) {
      const idx = Number(nextCb.dataset.nextStepIdx);
      mutateState("Toggle follow-up step", (s) => {
        if (!s.nextStepsDone || typeof s.nextStepsDone !== "object") s.nextStepsDone = {};
        const cur = new Set(s.nextStepsDone[openHobbyId] || []);
        if (nextCb.checked) cur.add(idx); else cur.delete(idx);
        s.nextStepsDone[openHobbyId] = [...cur];
      }, { allowUndo: false });
    }
  });

  document.getElementById("drawer-body").addEventListener("input", (e) => {
    if (e.target.id === "drawer-note-input" && openHobbyId) { state.notes[openHobbyId] = e.target.value; persistState(); }
    if (e.target.id === "int-note-input" && openInterestId) {
      if (!state.interests || typeof state.interests !== "object") {
        state.interests = { following: [], curious: [], dismissed: [], notes: {} };
      }
      state.interests.notes[openInterestId] = e.target.value;
      persistState();
    }
  });

  document.getElementById("drawer-footer").addEventListener("click", (e) => {
    if (openInterestId) {
      const delCustom = e.target.closest("[data-int-delete-custom]");
      if (delCustom) {
        const cid = delCustom.dataset.intDeleteCustom;
        mutateState("Delete custom interest", (s) => {
          if (!s.interests) return;
          s.interests.custom = (s.interests.custom || []).filter((it) => it.id !== cid);
          s.interests.following = (s.interests.following || []).filter((id) => id !== cid);
          s.interests.curious = (s.interests.curious || []).filter((id) => id !== cid);
          s.interests.dismissed = (s.interests.dismissed || []).filter((id) => id !== cid);
          s.interests.savedLinks = (s.interests.savedLinks || []).filter((l) => l.interestId !== cid);
          if (s.interests.notes) delete s.interests.notes[cid];
          if (s.interests.ratings) delete s.interests.ratings[cid];
        }, { toast: "Deleted custom interest" });
        closeDrawer();
        return;
      }
      const intBtn = e.target.closest("[data-int-status]");
      if (intBtn) setInterestStatus(intBtn.dataset.intId, intBtn.dataset.intStatus);
      return;
    }
    const btn = e.target.closest("[data-drawer-action]");
    if (!btn || !openHobbyId) return;
    const act = btn.dataset.drawerAction;
    if (act === "active") setStackStatus(openHobbyId, "active");
    if (act === "paused") setStackStatus(openHobbyId, "paused");
    if (act === "star") toggleListMember("shortlisted", openHobbyId, "Shortlisted", "Removed from shortlist");
    if (act === "tried") toggleListMember("tried", openHobbyId, "Marked tried", "Unmarked tried");
    if (act === "compare") toggleCompare(openHobbyId);
    if (act === "dismiss") dismissHobby(openHobbyId);
  });

  document.getElementById("triage-root").addEventListener("click", (e) => {
    const actBtn = e.target.closest("[data-triage-act]");
    if (actBtn) { runTriageAction(actBtn.dataset.triageAct); return; }
    if (e.target.closest("[data-triage-undo]")) { performUndo(); return; }
    if (e.target.closest("[data-triage-clear-filters]")) { filters = createDefaultFilters(); renderAll(); return; }
    const cmp = e.target.closest("[data-triage-compare]");
    if (cmp) { toggleCompare(cmp.dataset.triageCompare); return; }
    const det = e.target.closest("[data-triage-detail]");
    if (det) { openDrawer(det.dataset.triageDetail); return; }
    if (e.target.closest("[data-triage-reset-skipped]")) { mutateState("Restore skipped hobbies", (s) => { s.skipped = []; }); return; }
    const sw = e.target.closest("[data-switch-view]");
    if (sw) switchView(sw.dataset.switchView);
  });

  document.getElementById("quiz-root").addEventListener("click", (e) => {
    const single = e.target.closest("[data-quiz-single]");
    if (single) {
      const f = single.dataset.quizSingle;
      quizDraft[f] = single.dataset.val;
      renderAll();
      return;
    }
    const multi = e.target.closest("[data-quiz-multi]");
    if (multi) {
      const f = multi.dataset.quizMulti, list = new Set(quizDraft[f] || []);
      if (list.has(multi.dataset.val)) list.delete(multi.dataset.val); else list.add(multi.dataset.val);
      quizDraft[f] = [...list];
      renderAll();
      return;
    }
    const gotoStep = e.target.closest("[data-quiz-goto-step]");
    if (gotoStep) {
      const idx = Math.max(0, Math.min(QUIZ_STEPS.length - 1, Number(gotoStep.dataset.quizGotoStep) || 0));
      quizUi = { phase: "step", stepIndex: idx };
      renderAll();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (e.target.closest("[data-quiz-prev]")) {
      quizUi = { phase: "step", stepIndex: Math.max(0, (quizUi.stepIndex || 0) - 1) };
      renderAll();
      return;
    }
    if (e.target.closest("[data-quiz-next]")) {
      const next = (quizUi.stepIndex || 0) + 1;
      if (next >= QUIZ_STEPS.length) {
        state.quiz = structuredClone(quizDraft);
        persistState();
        quizUi = { phase: "results", stepIndex: QUIZ_STEPS.length - 1 };
      } else {
        quizUi = { phase: "step", stepIndex: next };
      }
      renderAll();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (e.target.closest("[data-quiz-show-results]")) {
      state.quiz = structuredClone(quizDraft);
      persistState();
      quizUi = { phase: "results", stepIndex: quizUi.stepIndex || 0 };
      renderAll();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (e.target.closest("[data-quiz-retake]")) {
      quizUi = { phase: "step", stepIndex: 0 };
      renderAll();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const starBtn = e.target.closest("[data-quiz-star]");
    if (starBtn) {
      toggleListMember("shortlisted", starBtn.dataset.quizStar, "Shortlisted", "Removed from shortlist");
      return;
    }
    const rejReasonBtn = e.target.closest("[data-quiz-reject-reason]");
    if (rejReasonBtn) {
      rejectQuizHobby(rejReasonBtn.dataset.hobbyId, rejReasonBtn.dataset.quizRejectReason);
      return;
    }
    if (e.target.closest("[data-quiz-reject-cancel]")) {
      quizUi = { ...quizUi, rejectingId: null };
      renderAll();
      return;
    }
    if (e.target.closest("[data-quiz-reset-feedback]")) {
      mutateState("Reset quiz feedback", (s) => { s.quizRejections = {}; }, { toast: "Cleared quiz feedback" });
      return;
    }
    const disBtn = e.target.closest("[data-quiz-dismiss]");
    if (disBtn) {
      const targetId = disBtn.dataset.quizDismiss;
      quizUi = { ...quizUi, rejectingId: quizUi.rejectingId === targetId ? null : targetId };
      renderAll();
      return;
    }
    const cmpTop = e.target.closest("[data-quiz-compare-top]");
    if (cmpTop) {
      const ids = (cmpTop.dataset.topIds || "").split(",").filter(Boolean).slice(0, 4);
      if (ids.length) {
        mutateState("Compare top quiz matches", (s) => { s.compare = ids; }, { allowUndo: false });
        openCompareModal();
      }
      return;
    }
    if (e.target.closest("[data-quiz-apply]")) {
      state.quiz = structuredClone(quizDraft);
      persistState();
      filters = createDefaultFilters();
      filters.sort = "match";
      showToast("Match profile applied");
      switchView("explore");
      return;
    }
    if (e.target.closest("[data-quiz-clear]")) {
      state.quiz = null;
      persistState();
      quizDraft = getQuizDraft(state);
      quizUi = { phase: "step", stepIndex: 0 };
      if (filters.sort === "match") filters.sort = "recommended";
      showToast("Cleared match profile");
      renderAll();
      return;
    }
    const openPickerBtn = e.target.closest("[data-open-picker]");
    if (openPickerBtn) { openPickerModal(); return; }
    const openH = e.target.closest("[data-open-hobby]");
    if (openH) openDrawer(openH.dataset.openHobby);
  });

  document.getElementById("bench-root").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("button, a, input, select")) return;
    const openPickerBtn = e.target.closest("[data-open-picker]");
    if (openPickerBtn) { openPickerModal(); return; }
    const openH = e.target.closest("[data-open-hobby]");
    if (!openH) return;
    e.preventDefault();
    openDrawer(openH.dataset.openHobby);
  });

  document.getElementById("bench-root").addEventListener("change", (e) => {
    if (e.target.id === "bench-session-filter") {
      benchSessionFilter = e.target.value;
      renderAll();
    }
  });

  document.getElementById("bench-root").addEventListener("click", async (e) => {
    if (e.target.closest("[data-toggle-cozy]")) {
      const next = !state.cozyMode;
      mutateState("Toggle streak-free mode", (s) => { s.cozyMode = next; }, {
        toast: next ? "Streak-free mode on" : "Streak mode restored",
        allowUndo: false,
      });
      return;
    }
    const pauseBtn = e.target.closest("[data-stack-pause]");
    if (pauseBtn) { e.stopPropagation(); setStackStatus(pauseBtn.dataset.stackPause, "paused"); return; }
    const resumeBtn = e.target.closest("[data-stack-resume]");
    if (resumeBtn) { e.stopPropagation(); setStackStatus(resumeBtn.dataset.stackResume, "active"); return; }
    const nextStepBtn = e.target.closest("[data-complete-next-step]");
    if (nextStepBtn) {
      const hid = nextStepBtn.dataset.completeNextStep;
      const idx = Number(nextStepBtn.dataset.nextStepIdx);
      const h = getHobbyById(hid);
      mutateState(`Complete follow-up step for ${h ? h.name : hid}`, (s) => {
        if (!s.nextStepsDone || typeof s.nextStepsDone !== "object") s.nextStepsDone = {};
        const cur = new Set(s.nextStepsDone[hid] || []);
        cur.add(idx);
        s.nextStepsDone[hid] = [...cur];
      }, { toast: "Checked off next small step" });
      return;
    }
    const addProjBtn = e.target.closest("[data-open-add-project]");
    if (addProjBtn) { openProjectModal(addProjBtn.dataset.openAddProject || ""); return; }
    const cycleProjBtn = e.target.closest("[data-project-cycle]");
    if (cycleProjBtn) { e.stopPropagation(); cycleProjectStatus(cycleProjBtn.dataset.projectCycle); return; }
    const delProjBtn = e.target.closest("[data-project-delete]");
    if (delProjBtn) {
      e.stopPropagation();
      const id = delProjBtn.dataset.projectDelete;
      mutateState("Delete project", (s) => { s.projects = (s.projects || []).filter((p) => p.id !== id); }, { toast: "Removed project" });
      return;
    }
    const editBudgetBtn = e.target.closest("[data-edit-budget]");
    if (editBudgetBtn) { openBudgetModal(); return; }
    const addGearBtn = e.target.closest("[data-open-add-gear]");
    if (addGearBtn) { openGearModal(addGearBtn.dataset.openAddGear || ""); return; }
    const toggleGearBtn = e.target.closest("[data-gear-toggle]");
    if (toggleGearBtn) { e.stopPropagation(); toggleGearStatus(toggleGearBtn.dataset.gearToggle); return; }
    const delGearBtn = e.target.closest("[data-gear-delete]");
    if (delGearBtn) {
      e.stopPropagation();
      const id = delGearBtn.dataset.gearDelete;
      mutateState("Remove gear item", (s) => { s.gearInventory = (s.gearInventory || []).filter((g) => g.id !== id); }, { toast: "Removed gear item" });
      return;
    }
    const domCov = e.target.closest("[data-bench-domain]");
    if (domCov) {
      filters = createDefaultFilters();
      filters.domain = domCov.dataset.benchDomain;
      switchView("explore");
      return;
    }
    const stepBtn = e.target.closest("[data-complete-step]");
    if (stepBtn) {
      const hid = stepBtn.dataset.completeStep;
      const idx = Number(stepBtn.dataset.stepIdx);
      const h = getHobbyById(hid);
      mutateState(`Complete step for ${h ? h.name : hid}`, (s) => {
        const cur = new Set(s.stepsDone[hid] || []);
        cur.add(idx);
        s.stepsDone[hid] = [...cur];
      }, { toast: `Completed step ${idx + 1}` });
      return;
    }
    const logBtn = e.target.closest("[data-open-log]");
    if (logBtn) { e.stopPropagation(); openLogSessionModal(logBtn.dataset.openLog, 15); return; }
    const editSess = e.target.closest("[data-edit-session]");
    if (editSess) {
      const sess = state.sessions.find((x) => x.id === editSess.dataset.editSession);
      if (sess) openLogSessionModal(sess.hobbyId, sess.minutes, sess);
      return;
    }
    const delSess = e.target.closest("[data-delete-session]");
    if (delSess) { mutateState("Delete session log", (s) => { s.sessions = s.sessions.filter((x) => x.id !== delSess.dataset.deleteSession); }, { toast: "Removed session" }); return; }
    if (e.target.closest("[data-export-shortlist]")) {
      const byId = new Map(allHobbies().map((h) => [h.id, h]));
      const items = state.shortlisted.map((id) => byId.get(id)).filter(Boolean);
      const md = buildMarkdownExport(items, "My Shortlisted Hobbies");
      try { await copyToClipboard(md); showToast(`Copied ${items.length} shortlisted hobbies as Markdown`); }
      catch { openIoModal(); document.getElementById("io-textarea").value = md; }
      return;
    }
    const openPickerBtn = e.target.closest("[data-open-picker]");
    if (openPickerBtn) { openPickerModal(); return; }
    const openH = e.target.closest("[data-open-hobby]");
    if (openH) openDrawer(openH.dataset.openHobby);
  });

  document.getElementById("bench-root").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("button, a, input, select")) return;
    const openPickerBtn = e.target.closest("[data-open-picker]");
    if (openPickerBtn) { openPickerModal(); return; }
    const openH = e.target.closest("[data-open-hobby]");
    if (!openH) return;
    e.preventDefault();
    openDrawer(openH.dataset.openHobby);
  });

  const intRoot = document.getElementById("interests-root");
  if (intRoot) {
    intRoot.addEventListener("input", (e) => {
      if (e.target.id === "int-search" && interestsData) {
        interestFilters.query = e.target.value;
        renderInterestsResults(intRoot, mergedInterestsData(), interestFilters, state);
      }
    });
    intRoot.addEventListener("change", (e) => {
      if (!interestsData) return;
      if (e.target.id === "int-status") interestFilters.status = e.target.value;
      else if (e.target.id === "int-tone") interestFilters.tone = e.target.value;
      else if (e.target.id === "int-format") interestFilters.format = e.target.value;
      else if (e.target.id === "int-sort") interestFilters.sort = e.target.value;
      else return;
      renderInterestsView(intRoot, mergedInterestsData(), interestFilters, state);
    });
    intRoot.addEventListener("click", async (e) => {
      if (!interestsData) return;
      if (e.target.closest("[data-int-new]")) { openCustomInterestModal(); return; }
      if (e.target.closest("[data-int-export-md]")) {
        const md = buildInterestsMarkdown();
        try { await copyToClipboard(md); showToast("Copied Interests as Markdown"); }
        catch { openIoModal(); document.getElementById("io-textarea").value = md; }
        return;
      }
      if (e.target.closest("[data-int-queue-mark-all]")) {
        mutateState("Mark all queued links done", (s) => {
          for (const l of s.interests?.savedLinks || []) l.done = true;
        }, { toast: "Marked all queued links done" });
        return;
      }
      if (e.target.closest("[data-int-queue-clear-done]")) {
        mutateState("Clear completed queued links", (s) => {
          if (s.interests?.savedLinks) {
            s.interests.savedLinks = s.interests.savedLinks.filter((l) => !l.done);
          }
        }, { toast: "Cleared completed links" });
        return;
      }
      if (e.target.closest("[data-int-queue-export-md]")) {
        const md = buildQueueMarkdown();
        try { await copyToClipboard(md); showToast("Copied Queue as Markdown"); }
        catch { openIoModal(); document.getElementById("io-textarea").value = md; }
        return;
      }
      const doneLinkBtn = e.target.closest("[data-int-link-done]");
      if (doneLinkBtn) {
        const lid = doneLinkBtn.dataset.intLinkDone;
        mutateState("Toggle queued link done", (s) => {
          const item = (s.interests?.savedLinks || []).find((l) => l.id === lid);
          if (item) item.done = !item.done;
        }, { allowUndo: false });
        return;
      }
      const remLinkBtn = e.target.closest("[data-int-link-remove]");
      if (remLinkBtn) {
        const lid = remLinkBtn.dataset.intLinkRemove;
        mutateState("Remove queued link", (s) => {
          if (s.interests?.savedLinks) {
            s.interests.savedLinks = s.interests.savedLinks.filter((l) => l.id !== lid);
          }
        }, { toast: "Removed from queue" });
        return;
      }
      const statusTab = e.target.closest("[data-int-status-tab]");
      if (statusTab) {
        interestFilters.status = statusTab.dataset.intStatusTab;
        renderInterestsView(intRoot, mergedInterestsData(), interestFilters, state);
        return;
      }
      const layoutBtn = e.target.closest("[data-int-layout]");
      if (layoutBtn) {
        interestFilters.layout = layoutBtn.dataset.intLayout === "grid" ? "grid" : "list";
        renderInterestsView(intRoot, mergedInterestsData(), interestFilters, state);
        return;
      }
      const statusBtn = e.target.closest("[data-int-status]");
      if (statusBtn) {
        e.stopPropagation();
        setInterestStatus(statusBtn.dataset.intId, statusBtn.dataset.intStatus);
        return;
      }
      const themeBtn = e.target.closest("[data-int-theme]");
      if (themeBtn) {
        const nextTheme = themeBtn.dataset.intTheme;
        interestFilters.theme = interestFilters.theme === nextTheme && nextTheme !== "all" ? "all" : nextTheme;
        renderAll();
        return;
      }
      if (e.target.closest("[data-int-reset]")) {
        interestFilters = createInterestFilters();
        renderAll();
        return;
      }
      if (e.target.closest("[data-int-random]")) {
        const pool = filterInterests(mergedInterestsData(), interestFilters, state);
        if (!pool.length) { showToast("No interests match those filters"); return; }
        const pick = pool[Math.floor(Math.random() * pool.length)];
        openInterestDrawer(pick.id);
        return;
      }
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

  const dirRoot = document.getElementById("directory-root");
  if (dirRoot) {
    dirRoot.addEventListener("input", (e) => {
      if (e.target.id === "dir-search" && directoryData) {
        directoryFilters.query = e.target.value;
        directoryFilters.limit = DIRECTORY_PAGE_SIZE;
        renderDirectoryResults(dirRoot, directoryData, directoryFilters, state);
      }
    });
    dirRoot.addEventListener("change", (e) => {
      if (e.target.id === "dir-sort" && directoryData) {
        directoryFilters.sort = e.target.value;
        if (directoryFilters.sort === "shuffle") directoryFilters.seed = Math.floor(Math.random() * 1e9) || 1;
        directoryFilters.limit = DIRECTORY_PAGE_SIZE;
        renderDirectoryView(dirRoot, directoryData, directoryFilters, state);
      }
    });
    dirRoot.addEventListener("click", (e) => {
      if (!directoryData) return;
      const dirLayoutBtn = e.target.closest("[data-dir-layout]");
      if (dirLayoutBtn) {
        directoryFilters.layout = dirLayoutBtn.dataset.dirLayout === "grid" ? "grid" : "list";
        renderDirectoryView(dirRoot, directoryData, directoryFilters, state);
        return;
      }
      const personaBtn = e.target.closest("[data-dir-persona]");
      if (personaBtn) {
        const name = personaBtn.dataset.dirPersona;
        if (directoryFilters.persona === name) {
          directoryFilters.persona = null;
          directoryFilters.cats = [];
        } else {
          const p = directoryData.personas.find((x) => x.name === name);
          directoryFilters.persona = name;
          directoryFilters.cats = p ? [...p.categories] : [];
          directoryFilters.tier = null;
        }
        directoryFilters.limit = DIRECTORY_PAGE_SIZE;
        renderAll();
        return;
      }
      const catBtn = e.target.closest("[data-dir-cat]");
      if (catBtn) {
        const id = catBtn.dataset.dirCat;
        const set = new Set(directoryFilters.cats);
        if (set.has(id)) set.delete(id); else set.add(id);
        directoryFilters.cats = [...set];
        directoryFilters.persona = null;
        directoryFilters.limit = DIRECTORY_PAGE_SIZE;
        renderAll();
        return;
      }
      const tierBtn = e.target.closest("[data-dir-tier]");
      if (tierBtn) {
        const id = tierBtn.dataset.dirTier;
        directoryFilters.tier = directoryFilters.tier === id ? null : id;
        directoryFilters.limit = DIRECTORY_PAGE_SIZE;
        renderAll();
        return;
      }
      if (e.target.closest("[data-dir-reset]")) {
        directoryFilters = createDirectoryFilters();
        renderAll();
        return;
      }
      if (e.target.closest("[data-dir-random]")) {
        const pool = filterDirectory(directoryData, directoryFilters);
        if (!pool.length) { showToast("No hobbies match those filters"); return; }
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick.atlasId) { openDrawer(pick.atlasId); return; }
        directoryFilters.query = pick.name;
        directoryFilters.limit = DIRECTORY_PAGE_SIZE;
        renderDirectoryView(dirRoot, directoryData, directoryFilters, state);
        showToast(`Spotlight: ${pick.name}`);
        return;
      }
      if (e.target.closest("[data-dir-more]")) {
        directoryFilters.limit += DIRECTORY_PAGE_SIZE;
        renderDirectoryResults(dirRoot, directoryData, directoryFilters, state);
        return;
      }
      const openBtn = e.target.closest("[data-dir-open]");
      if (openBtn) { openDrawer(openBtn.dataset.dirOpen); return; }
      const addBtn = e.target.closest("[data-dir-add]");
      if (addBtn) {
        const entry = directoryData.hobbies.find((h) => h.name === addBtn.dataset.dirAdd);
        if (!entry) return;
        const exists = (state.custom || []).some((c) => String(c.name || "").trim().toLowerCase() === entry.name.toLowerCase());
        if (exists) { showToast(`"${entry.name}" is already in your Atlas`); return; }
        const customEntry = directoryToCustomHobby(entry, directoryData);
        mutateState(`Add ${entry.name} from directory`, (s) => { s.custom.unshift(customEntry); }, { toast: `Added "${entry.name}" to your Atlas` });
      }
    });
  }

  document.getElementById("log-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const editId = document.getElementById("log-edit-id").value.trim();
    const hobbyId = document.getElementById("log-hobby-id").value;
    const minutes = Math.max(1, Number(document.getElementById("log-minutes").value) || 10);
    const date = document.getElementById("log-date").value || todayIso();
    const rawQty = document.getElementById("log-quantity").value.trim();
    const quantity = rawQty !== "" && Number.isFinite(Number(rawQty)) ? Number(rawQty) : null;
    const unit = document.getElementById("log-unit").value.trim().slice(0, 24);
    const rating = Number(document.getElementById("log-rating").value) || 0;
    const note = document.getElementById("log-note").value.trim();
    const h = getHobbyById(hobbyId);

    if (editId) {
      mutateState(`Edit session for ${h ? h.name : hobbyId}`, (s) => {
        const idx = s.sessions.findIndex((x) => x.id === editId);
        if (idx >= 0) s.sessions[idx] = { ...s.sessions[idx], date, minutes, quantity, unit, rating, note };
        if (rating > 0) s.ratings[hobbyId] = rating;
        if (unit) { if (!s.sessionUnits) s.sessionUnits = {}; s.sessionUnits[hobbyId] = unit; }
      }, { toast: "Updated session" });
    } else {
      mutateState(`Log session for ${h ? h.name : hobbyId}`, (s) => {
        s.sessions.unshift({ id: `sess-${Date.now()}`, hobbyId, date, minutes, quantity, unit, rating, note });
        if (!s.tried.includes(hobbyId)) s.tried.push(hobbyId);
        if (rating > 0) s.ratings[hobbyId] = rating;
        if (unit) { if (!s.sessionUnits) s.sessionUnits = {}; s.sessionUnits[hobbyId] = unit; }
      }, { toast: `Logged ${minutes}m session` });
    }
    document.getElementById("log-edit-id").value = "";
    document.getElementById("log-modal").close();
  });

  document.getElementById("project-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const hobbyId = document.getElementById("proj-hobby").value;
    const title = document.getElementById("proj-title").value.trim();
    const status = document.getElementById("proj-status").value || "active";
    const milestone = document.getElementById("proj-milestone").value.trim();
    if (!hobbyId || !title) return;
    mutateState(`Add project "${title}"`, (s) => {
      if (!Array.isArray(s.projects)) s.projects = [];
      s.projects.unshift({ id: `proj-${Date.now()}`, hobbyId, title, status, milestone, createdAt: todayIso() });
    }, { toast: `Added project "${title}"` });
    document.getElementById("project-modal").close();
  });

  document.getElementById("gear-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("gear-name").value.trim();
    const hobbyId = document.getElementById("gear-hobby").value || "";
    const status = document.getElementById("gear-status").value === "owned" ? "owned" : "wishlist";
    const rawPrice = document.getElementById("gear-price").value.trim();
    const price = rawPrice !== "" && Number.isFinite(Number(rawPrice)) && Number(rawPrice) >= 0 ? Number(rawPrice) : null;
    const priority = document.getElementById("gear-priority").value || "medium";
    const url = safeUrl(document.getElementById("gear-url").value.trim());
    const note = document.getElementById("gear-note").value.trim();
    if (!name) return;
    mutateState(`Add gear "${name}"`, (s) => {
      if (!Array.isArray(s.gearInventory)) s.gearInventory = [];
      s.gearInventory.unshift({ id: `gear-${Date.now()}`, hobbyId, name, status, price, url, priority, note });
    }, { toast: `Saved "${name}" to ${status === "owned" ? "owned gear" : "wishlist"}` });
    document.getElementById("gear-modal").close();
  });

  document.getElementById("budget-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = document.getElementById("budget-amount").value.trim();
    const amount = raw !== "" && Number.isFinite(Number(raw)) && Number(raw) >= 0 ? Number(raw) : null;
    mutateState("Update hobby budget", (s) => { s.hobbyBudget = amount; }, {
      toast: amount !== null ? `Budget set to €${amount}` : "Budget cleared",
      allowUndo: false,
    });
    document.getElementById("budget-modal").close();
  });

  document.getElementById("dismissed-search").addEventListener("input", openDismissedModal);
  document.getElementById("dismissed-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-restore-id]");
    if (!btn) return;
    dismissHobby(btn.dataset.restoreId);
    openDismissedModal();
  });
  document.getElementById("restore-all-btn").addEventListener("click", () => {
    mutateState("Restore all dismissed", (s) => { s.dismissed = []; }, { toast: "Restored all dismissed hobbies" });
    document.getElementById("dismissed-modal").close();
  });

  document.getElementById("interest-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("int-new-name").value.trim();
    const theme = document.getElementById("int-new-theme").value || "science";
    const tagline = document.getElementById("int-new-tagline").value.trim();
    const summary = document.getElementById("int-new-summary").value.trim() || tagline;
    const rabbits = document.getElementById("int-new-rabbits").value
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    const pickTitle = document.getElementById("int-new-pick-title").value.trim();
    const pickFormat = document.getElementById("int-new-pick-format").value || "article";
    const pickUrl = safeUrl(document.getElementById("int-new-pick-url").value.trim());
    if (!name || !tagline) return;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "topic";
    const id = `custom-int-${slug}-${Date.now().toString(36).slice(-4)}`;
    const starterPicks = pickTitle ? [{ title: pickTitle, format: pickFormat, url: pickUrl, note: "" }] : [];
    const formats = starterPicks.length ? [pickFormat] : ["article"];
    mutateState(`Create interest "${name}"`, (s) => {
      if (!s.interests) s.interests = { following: [], curious: [], dismissed: [], notes: {}, savedLinks: [], ratings: {}, custom: [] };
      if (!Array.isArray(s.interests.custom)) s.interests.custom = [];
      s.interests.custom.unshift({
        id,
        name,
        tagline,
        summary,
        theme,
        cadence: "timeless",
        tones: [],
        formats,
        rabbitHoles: rabbits,
        starterPicks,
        relatedInterests: [],
        relatedHobbies: [],
        isCustom: true,
      });
      if (!s.interests.following.includes(id)) s.interests.following.unshift(id);
    }, { toast: `Created "${name}"` });
    document.getElementById("interest-modal").close();
    openInterestDrawer(id);
  });

  document.getElementById("export-json-btn").addEventListener("click", () => { downloadTextFile(`hobby-atlas-backup-${todayIso()}.json`, JSON.stringify(state, null, 2)); showToast("Downloaded JSON backup"); });
  document.getElementById("import-file-btn")?.addEventListener("click", () => {
    document.getElementById("import-file-input")?.click();
  });
  document.getElementById("import-file-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      undoStack.push("Import backup file", state);
      state = sanitizeState(parsed);
      persistState(); applyTheme(); quizDraft = getQuizDraft(state); quizUi = { phase: state.quiz ? "results" : "step", stepIndex: 0 }; renderAll();
      document.getElementById("io-modal").close();
      showToast(`Imported ${file.name}`, () => performUndo());
    } catch { showToast("Could not read valid JSON from that file"); }
  });
  document.getElementById("export-int-md-btn")?.addEventListener("click", async () => {
    const md = buildInterestsMarkdown();
    try { await copyToClipboard(md); showToast("Copied Interests as Markdown"); }
    catch { document.getElementById("io-textarea").value = md; showToast("Clipboard blocked — Markdown placed in box below"); }
  });
  document.getElementById("export-csv-btn").addEventListener("click", () => {
    downloadTextFile(`hobby-atlas-sessions-${todayIso()}.csv`, buildSessionsCsv(), "text/csv;charset=utf-8");
    showToast(`Downloaded ${state.sessions.length} session${state.sessions.length === 1 ? "" : "s"} as CSV`);
  });
  document.getElementById("export-md-btn").addEventListener("click", async () => {
    const items = filterAndSortHobbies(allHobbies(), state, filters).map((x) => x.hobby);
    const md = buildMarkdownExport(items, "Hobby Atlas Filtered Catalog");
    try { await copyToClipboard(md); showToast(`Copied ${items.length} hobbies as Markdown`); }
    catch { document.getElementById("io-textarea").value = md; showToast("Clipboard blocked — Markdown placed in box below"); }
  });
  document.getElementById("import-apply-btn").addEventListener("click", () => {
    try {
      const parsed = JSON.parse(document.getElementById("io-textarea").value);
      undoStack.push("Import state", state);
      state = sanitizeState(parsed);
      persistState(); applyTheme(); quizDraft = getQuizDraft(state); quizUi = { phase: state.quiz ? "results" : "step", stepIndex: 0 }; renderAll();
      document.getElementById("io-modal").close();
      showToast("Backup imported", () => performUndo());
    } catch { showToast("Invalid JSON — could not import"); }
  });
  document.getElementById("reset-state-btn").addEventListener("click", () => {
    undoStack.push("Reset all state", state);
    state = createDefaultState(); filters = createDefaultFilters(); quizDraft = getQuizDraft(state); quizUi = { phase: "step", stepIndex: 0 }; benchSessionFilter = "all";
    persistState(); applyTheme(); renderAll();
    document.getElementById("io-modal").close();
    showToast("All local data reset", () => performUndo());
  });

  const cmdInput = document.getElementById("cmd-input"), cmdList = document.getElementById("cmd-list");
  cmdInput.addEventListener("input", () => { cmdSelectedIndex = 0; renderCommandPalette(); });
  cmdInput.addEventListener("keydown", (e) => {
    const items = cmdList._items || [];
    if (e.key === "ArrowDown") { e.preventDefault(); cmdSelectedIndex = (cmdSelectedIndex + 1) % Math.max(1, items.length); renderCommandPalette(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); cmdSelectedIndex = (cmdSelectedIndex - 1 + Math.max(1, items.length)) % Math.max(1, items.length); renderCommandPalette(); }
    else if (e.key === "Enter") { e.preventDefault(); executeCommandItem(items[cmdSelectedIndex]); }
  });
  cmdList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cmd-idx]");
    if (btn) executeCommandItem((cmdList._items || [])[Number(btn.dataset.cmdIdx)]);
  });

  document.querySelectorAll("dialog").forEach((dlg) => {
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
  });

  const topBtn = document.getElementById("back-to-top");
  window.addEventListener("scroll", () => {
    if (topBtn) topBtn.classList.toggle("hidden", window.scrollY < 500);
  }, { passive: true });
  if (topBtn) topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  document.addEventListener("click", (e) => {
    const closeId = e.target.closest("[data-close]")?.dataset.close;
    if (closeId) document.getElementById(closeId)?.close();
    if (!e.target.closest(".more-menu-wrap")) setMoreMenuOpen(false);
  });
  document.getElementById("toast-undo").addEventListener("click", triggerToastUndo);

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    const anyModalOpen = Boolean(document.querySelector("dialog[open]"));
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); document.getElementById("cmd-btn").click(); return; }
    if (e.key === "Escape" && !anyModalOpen) {
      if (openHobbyId || openInterestId) { closeDrawer(); return; }
      if (document.getElementById("filter-rail")?.classList.contains("mobile-open")) { setFilterDrawerOpen(false); return; }
      if (!document.getElementById("more-menu")?.classList.contains("hidden")) { setMoreMenuOpen(false); return; }
    }
    if (inInput || anyModalOpen) return;
    if (e.key === "?") { e.preventDefault(); document.getElementById("shortcuts-modal").showModal(); return; }
    if (e.key === "/") {
      e.preventDefault();
      if (activeView === "interests") { document.getElementById("int-search")?.focus(); return; }
      if (activeView === "directory") { document.getElementById("dir-search")?.focus(); return; }
      if (activeView !== "explore") switchView("explore");
      document.getElementById("search-input")?.focus();
      return;
    }
    if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") || (activeView === "triage" && e.key.toLowerCase() === "z")) { e.preventDefault(); performUndo(); return; }
    if (activeView === "triage" && !openHobbyId) {
      if (e.key === "ArrowLeft") { e.preventDefault(); runTriageAction("dismiss"); }
      if (e.key === "ArrowRight") { e.preventDefault(); runTriageAction("shortlist"); }
      if (e.key === "ArrowUp") { e.preventDefault(); runTriageAction("tried"); }
      if (e.key === "ArrowDown") { e.preventDefault(); runTriageAction("skip"); }
    }
  });
}

async function init() {
  applyTheme();
  const domainSelect = document.getElementById("filter-domain");
  if (domainSelect) {
    for (const dom of Object.keys(DOMAIN_META)) {
      const opt = document.createElement("option");
      opt.value = dom; opt.textContent = dom; domainSelect.appendChild(opt);
    }
  }
  wireEvents();
  try {
    if (Array.isArray(window.__HOBBY_DATA__)) baseHobbies = window.__HOBBY_DATA__;
    else {
      const res = await fetch("./data/hobbies.json");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      baseHobbies = await res.json();
    }
  } catch {
    const err = document.getElementById("error-banner");
    err.textContent = "Could not load data/hobbies.json. Serve this folder via a local HTTP server (e.g., python3 -m http.server 8000) or open hobby-atlas-standalone.html directly.";
    err.classList.remove("hidden");
  }
  if (window.__INTERESTS_DATA__ && Array.isArray(window.__INTERESTS_DATA__.interests)) {
    interestsData = window.__INTERESTS_DATA__;
  } else {
    ensureInterestsLoaded();
  }
  if (window.__DIRECTORY_DATA__ && Array.isArray(window.__DIRECTORY_DATA__.hobbies)) {
    directoryData = window.__DIRECTORY_DATA__;
  }
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.viewTab === activeView));
  document.querySelectorAll("[data-view-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.viewPanel !== activeView));
  renderAll();
  if (initialUrlCtx.hobbyId) openDrawer(initialUrlCtx.hobbyId);
  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

init();
