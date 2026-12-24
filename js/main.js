import {
  DOMAIN_META, costLabel, SETTING_LABELS, SETUP_SHORT, SESSION_SHORT,
  QUIZ_REJECTION_REASONS, escapeHtml, safeUrl,
  todayIso, showToast, triggerToastUndo, downloadTextFile, DAILY_LIFE_BADGE, SUBDOMAINS,
  focusKey, restoreFocusKey, trapTarget, shareLink,
} from "./utils.js";
import { renderIcon, renderHobbyIconTile } from "./icons.js";
import {
  isValidLocation, geocodeLocation, requestBrowserLocation, findNearbyVenues,
} from "./location.js";
import {
  createDefaultState, createDefaultFilters, sanitizeState, sanitizeQuiz, loadState, watchOtherTabs,
  saveState, UndoStack, applyUrlToFilters, sanitizeBudget, readUrlContext, syncFiltersToUrl, isBackup, MAX_RECENT_PICKS,
  MAX_SHARED_HOBBIES,
} from "./state.js";
import { filterAndSortHobbies, pickContextHobby, prepareSearch, searchSupport, suggestFilterDrops } from "./engine.js";
import {
  EXPLORE_PAGE_SIZE, renderDomainStrip, renderSubdomainStrip, renderActiveFilterPills, renderOwnItems,
  renderCatalog, pickStarters, renderDetailDrawer, renderNearbyResultsHtml, renderCompareModalBody, renderEmptyState,
} from "./views/catalog.js";
import {
  QUIZ_STEPS, MINI_QUIZZES, nextQuizStep, prevQuizStep, pruneQuiz, getQuizDraft, countAnsweredQuizSteps, renderQuizView,
  cleanMiniAnswers, encodeQuizShare, decodeQuizShare,
} from "./views/quiz.js";
import { renderBenchView } from "./views/bench.js";
import {
  renderHomeView, chooseHomeIdeas, chooseWeeklyTry, weeklyReminderFile, searchEverything, describeHomeSearch, HOME_SEARCH_MIN,
} from "./views/home.js";
import {
  createInterestFilters, filterInterests, renderInterestsResults,
  renderInterestsView, renderInterestDrawer, getInterestState, countKnown,
  chooseInterestPick, interestPickStatus, markInterestOpened, setInterestFinished, rememberInterestOffer, savedTopicIds,
} from "./views/interests.js";
import {
  getUsefulItems, getUsefulProgress, searchUsefulItems, renderUsefulView, renderUsefulResults, renderUsefulDrawer,
  setUsefulTick,
} from "./views/useful.js";

let baseHobbies = [];
let ownItems = [];
let interestsData = null;
let pairsData = {};
let shoppingData = null;
let usefulData = { only: [], checklists: {}, entries: [] };
let usefulOnly = new Set();
let usefulQuery = "";
let usefulArea = "";
let usefulAllStarted = false;
let openUsefulId = null;
let interestsPromise = null;
let interestFilters = createInterestFilters();
let interestsFiltersOpen = false;
let openInterestId = null;
// The "free time" suggestion on screen, and the "N more" lists left open in a topic.
let interestChoice = null;
let interestOpenGroups = new Set();
let state = loadState();
let filters = applyUrlToFilters(createDefaultFilters());
const initialUrlCtx = readUrlContext();
let activeView = initialUrlCtx.view;
usefulArea = initialUrlCtx.usefulArea;
let openHobbyId = null;
let exploreLimit = EXPLORE_PAGE_SIZE;
let showWholeCatalog = false;
// The order For fun is showing, so saving a hobby does not move it.
let heldOrder = null;
let pickerMode = "surprise";
let benchSessionFilter = "all";
let quizDraft = getQuizDraft(state);
let quizUi = { phase: state.quiz ? "results" : "mood", stepIndex: 0, rejectingId: null };
// A shared link opens its own results without touching the saved answers.
const sharedQuiz = decodeQuizShare(initialUrlCtx.answers);
if (sharedQuiz) {
  activeView = "quiz";
  quizUi = sharedQuiz.kind === "fun"
    ? { phase: "results", stepIndex: 0, shared: sharedQuiz, code: initialUrlCtx.answers }
    : { phase: "mini", kind: sharedQuiz.kind, stepIndex: MINI_QUIZZES[sharedQuiz.kind].steps.length, answers: structuredClone(sharedQuiz.answers), shared: sharedQuiz, code: initialUrlCtx.answers };
}
let cmdSelectedIndex = 0;
let drawerOpener = null;
let drawerOpenerKey = null;
let dialogReturnKey = null;
let panelBackPending = false;
// A section opened while that step back was still on its way.
let pendingView = null;
let nearbyCache = new Map();
let nearbyState = null;
// Home: how much time was picked, how often "others" was asked for, and what is showing.
let homeTime = "any";
let homeOffset = 0;
let homeKept = null;
// Home: what is in the search box, and the pause before its results are read out.
let homeQuery = "";
let homeAnnounceTimer = 0;
let dataReady = false;
let interestsFailed = false;
// Hobby ids from a friend's "?list=" link while it is being looked at, else null.
let sharedIds = initialUrlCtx.sharedIds.length ? initialUrlCtx.sharedIds : null;
const undoStack = new UndoStack();

function allHobbies() { return [...state.custom, ...baseHobbies]; }
// Everything offered for discovery: Useful-only hobbies are left out.
function funHobbies() { return allHobbies().filter((h) => !usefulOnly.has(h.id)); }
function getHobbyById(id) { return allHobbies().find((h) => h.id === id) || null; }
function usefulItems() { return getUsefulItems(allHobbies(), usefulData); }
function getUsefulItem(id) { return usefulItems().find((it) => it.id === id) || null; }
// A saved thing is a hobby or a Useful skill; both live in the one saved list.
function getSavedName(id) { return getHobbyById(id)?.name || getUsefulItem(id)?.name || id; }
function syncUrl() {
  syncFiltersToUrl(filters, activeView, openHobbyId, openUsefulId, usefulArea, openInterestId, quizUi.shared ? quizUi.code : null, sharedIds || []);
}
function usefulView() { return { areas: usefulData.areas, area: usefulArea, allStarted: usefulAllStarted }; }

// Whether the hobby page holds anything of the user's own for this hobby.
// The note is left out: the Useful page shows it too.
function hasSavedData(id) {
  return ["active", "tried", "dismissed", "compare"].some((key) => (state[key] || []).includes(id))
    || Boolean(state.ratings[id])
    || state.sessions.some((s) => s.hobbyId === id);
}
function getInterestById(id) { return interestsData?.interests?.find((it) => it.id === id) || null; }

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function persistState() {
  return saveState(state, () => {
    showToast("Could not save: storage full — export a JSON backup");
  });
}

// For edits without their own undo step: apply now and carry into older snapshots.
function keepThroughUndo(mutator) {
  mutator(state);
  undoStack.patch(mutator);
  return persistState();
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
  let saved;
  if (allowUndo) {
    undoStack.push(label, state);
    mutator(state);
    saved = persistState();
  } else {
    saved = keepThroughUndo(mutator);
  }
  renderAll();
  if (toast && saved) showToast(toast, allowUndo ? () => performUndo() : null);
}

// Swaps in another saved copy (undo, another tab). Quiz answers on screen that
// came from the old copy are read again; a quiz being answered is left alone.
function swapState(next) {
  const sameQuiz = JSON.stringify(sanitizeQuiz(next.quiz)) === JSON.stringify(sanitizeQuiz(state.quiz));
  state = next;
  if (sameQuiz || quizUi.phase === "step") return;
  quizDraft = getQuizDraft(state);
  if (quizUi.phase === "results" && !quizUi.shared) quizUi = { phase: state.quiz ? "results" : "mood", stepIndex: 0 };
}

function performUndo() {
  const prev = undoStack.pop();
  if (!prev) { showToast("Nothing to undo"); return; }
  swapState(prev.state);
  const saved = persistState();
  applyTheme();
  renderAll();
  if (saved) showToast(`Undid: ${prev.label}`);
}

function toggleListMember(listKey, hobbyId, labelAdd, labelRemove, addToast = null) {
  const name = getSavedName(hobbyId);
  const exists = state[listKey].includes(hobbyId);
  mutateState(
    exists ? `${labelRemove} ${name}` : `${labelAdd} ${name}`,
    (s) => {
      if (exists) s[listKey] = s[listKey].filter((x) => x !== hobbyId);
      else { s[listKey].push(hobbyId); s.dismissed = s.dismissed.filter((x) => x !== hobbyId); }
    },
    { toast: (!exists && addToast) || `${exists ? labelRemove : labelAdd} "${name}"` }
  );
}

// The toast says where a saved hobby went.
function toggleSaved(hobbyId) {
  const name = getSavedName(hobbyId);
  const saved = state.shortlisted.includes(hobbyId);
  toggleListMember("shortlisted", hobbyId, "Saved", "Removed from saved:", saved ? null : `Saved "${name}" to My Bench`);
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
    already ? `Restore ${name}` : `Hide ${name}`,
    (s) => {
      if (already) s.dismissed = s.dismissed.filter((x) => x !== hobbyId);
      else {
        s.dismissed.push(hobbyId);
        s.compare = (s.compare || []).filter((x) => x !== hobbyId);
      }
    },
    { toast: already ? `Restored "${name}"` : `Hid "${name}"` }
  );
}

function toggleActive(hobbyId) {
  const name = getHobbyById(hobbyId)?.name || hobbyId;
  const inActive = (state.active || []).includes(hobbyId);
  const label = inActive ? `No longer doing "${name}"` : `Marked "${name}" as doing`;
  mutateState(
    label,
    (s) => {
      s.active = (s.active || []).filter((x) => x !== hobbyId);
      if (!inActive) {
        s.active.push(hobbyId);
        s.dismissed = s.dismissed.filter((x) => x !== hobbyId);
      }
    },
    { toast: label }
  );
}

function setInterestStatus(interestId, nextStatus) {
  const it = getInterestById(interestId);
  const name = it ? it.name : interestId;
  const cur = getInterestState(state);
  // "following" is what Save writes; a topic saved the older way counts too.
  const saving = nextStatus !== "dismissed";
  const already = saving ? cur.following.includes(interestId) || cur.curious.includes(interestId) : cur.dismissed.includes(interestId);
  const toast = saving
    ? (already ? `Removed from saved: "${name}"` : `Saved "${name}" to My Bench`)
    : (already ? `Restored "${name}"` : `Hid "${name}"`);
  mutateState(
    saving ? `${already ? "Unsave" : "Save"} ${name}` : `${already ? "Restore" : "Hide"} ${name}`,
    (s) => {
      if (!s.interests || typeof s.interests !== "object") {
        s.interests = { following: [], curious: [], dismissed: [], notes: {}, savedLinks: [], ratings: {}, custom: [] };
      }
      s.interests.following = (s.interests.following || []).filter((x) => x !== interestId);
      s.interests.curious = (s.interests.curious || []).filter((x) => x !== interestId);
      s.interests.dismissed = (s.interests.dismissed || []).filter((x) => x !== interestId);
      if (!already) s.interests[nextStatus].push(interestId);
    },
    { toast }
  );
}

// Keep a finished short quiz, so its picks are there next time.
function rememberMiniQuiz() {
  const { kind, answers, stepIndex, shared, fromLink } = quizUi;
  // Answers that came from a link never replace saved ones without "Keep as my answers".
  // Once the person changes one, they are their own and are kept as usual.
  const untouched = fromLink && JSON.stringify(answers) === quizUi.linkAnswers;
  if (shared || (untouched && state.miniQuiz?.[kind]) || stepIndex < MINI_QUIZZES[kind].steps.length) return;
  keepThroughUndo((s) => { s.miniQuiz = { ...s.miniQuiz, [kind]: structuredClone(answers) }; });
}

async function copyQuizLink(kind) {
  const answers = kind === "fun" ? (quizUi.shared?.answers || sanitizeQuiz(pruneQuiz(quizDraft)) || {}) : quizUi.answers;
  const url = `${window.location.href.split(/[?#]/)[0]}?view=quiz&answers=${encodeQuizShare(kind, answers)}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast("Link copied");
  } catch {
    quizUi = { ...quizUi, link: url };
    renderAll();
    document.querySelector("#quiz-root .quiz-link-box input")?.select();
  }
}

// Turn the answers from a shared link into the saved ones, asking before replacing any.
function adoptSharedQuiz() {
  const { kind, answers } = quizUi.shared;
  const existing = kind === "fun" ? state.quiz : state.miniQuiz?.[kind];
  if (existing && !quizUi.confirmAdopt) { quizUi = { ...quizUi, confirmAdopt: true }; renderAll(); return; }
  keepThroughUndo((s) => {
    if (kind === "fun") s.quiz = structuredClone(answers);
    else s.miniQuiz = { ...s.miniQuiz, [kind]: structuredClone(answers) };
  });
  quizDraft = getQuizDraft(state);
  quizUi = { ...quizUi, shared: null, code: null, confirmAdopt: false };
  renderAll();
  focusQuizHeading();
  showToast("Saved as your answers");
}

// Number keys answer the question on screen; Enter and Backspace move on and back.
function handleQuizKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
  const root = document.getElementById("quiz-root");
  const options = root.querySelectorAll("[data-quiz-single], [data-quiz-multi], [data-mini-answer], [data-quiz-mood]");
  if (!options.length) return false;
  let target = null;
  if (/^[1-9]$/.test(e.key)) target = state.singleKeys ? options[Number(e.key) - 1] : null;
  else if (e.key === "Backspace") target = root.querySelector(".quiz-nav-back");
  // Enter on a focused button or link already presses it.
  else if (e.key === "Enter" && !e.target.closest?.("a, button")) target = root.querySelector(".quiz-nav-next");
  if (!target) return false;
  e.preventDefault();
  target.click();
  return true;
}

// Moving between quiz steps and results removes the button that did it.
function focusQuizHeading() {
  const heading = document.querySelector("#quiz-stage-heading") || document.querySelector("#quiz-root h1");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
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
        tags: Array.isArray(h?.tags) ? h.tags.slice(0, 12) : [],
      };
    },
    { toast: reason === "none" ? `Hidden "${name}"` : `Re-ranked away from "${reasonLabel}"` }
  );
  // The reason chips are gone now; continue from the remaining matches.
  document.querySelector("#quiz-root [data-quiz-dismiss]")?.focus({ preventScroll: true });
}

function updateLocationModalUi(statusMsg = "", isError = false) {
  const curEl = document.getElementById("location-current");
  const clearBtn = document.getElementById("location-clear-btn");
  const statusEl = document.getElementById("location-status");
  const menuLabel = document.getElementById("location-menu-label");
  const loc = isValidLocation(state.location) ? state.location : null;
  if (curEl) {
    if (loc) {
      curEl.textContent = `Current location: ${loc.label}`;
      curEl.classList.remove("hidden");
    } else {
      curEl.classList.add("hidden");
    }
  }
  if (clearBtn) clearBtn.classList.toggle("hidden", !loc);
  if (menuLabel) menuLabel.textContent = loc ? loc.label.split(",")[0].slice(0, 14) : "Off";
  if (statusEl) {
    statusEl.textContent = statusMsg;
    statusEl.classList.toggle("is-err", Boolean(isError));
  }
}

function openLocationModal() {
  updateLocationModalUi("");
  const inp = document.getElementById("location-query");
  if (inp) inp.value = "";
  const dlg = document.getElementById("location-modal");
  if (dlg && !dlg.open) {
    dialogReturnKey = captureFocus();
    dlg.showModal();
  }
  inp?.focus();
}

function setUserLocation(loc) {
  nearbyCache.clear();
  nearbyState = null;
  mutateState(
    loc ? `Set location to ${loc.label}` : "Clear location",
    (s) => { s.location = loc; },
    { toast: loc ? `Location set: ${loc.label}` : "Location cleared", allowUndo: false }
  );
  updateLocationModalUi("");
  if (openHobbyId && loc) {
    const h = getHobbyById(openHobbyId);
    if (h?.location?.osmTags?.length) runNearbyLookup(h.id);
  }
}

function nearbyCacheKey(hobbyId, loc, target = "primary") {
  return `${hobbyId}|${target}|${Number(loc.lat).toFixed(3)},${Number(loc.lon).toFixed(3)}|${state.nearbyRadiusKm || 25}`;
}

function setNearbySlot(hobbyId, target, slotState) {
  const prev = nearbyState && nearbyState.hobbyId === hobbyId
    ? nearbyState
    : { hobbyId, primary: null, supplies: null };
  nearbyState = { ...prev, hobbyId, [target]: slotState };
}

async function runNearbyLookup(hobbyId, target = "primary") {
  const h = getHobbyById(hobbyId);
  if (!h?.location || !isValidLocation(state.location)) return;
  const spec = target === "supplies" ? h.location.supplies : h.location;
  if (!spec?.osmTags?.length) return;
  const kind = target === "supplies" || h.location.kind === "shop" ? "shop" : "venue";
  const boxId = target === "supplies" ? "nearby-supplies-results" : "nearby-results";
  const key = nearbyCacheKey(hobbyId, state.location, target);
  if (nearbyCache.has(key)) {
    const slot = { status: "done", kind, venues: nearbyCache.get(key) };
    setNearbySlot(hobbyId, target, slot);
    const box = document.getElementById(boxId);
    if (box && openHobbyId === hobbyId) box.innerHTML = renderNearbyResultsHtml(slot, state);
    return;
  }
  const loadingSlot = { status: "loading", kind, venues: [] };
  setNearbySlot(hobbyId, target, loadingSlot);
  const box = document.getElementById(boxId);
  if (box && openHobbyId === hobbyId) box.innerHTML = renderNearbyResultsHtml(loadingSlot, state);
  try {
    const venues = await findNearbyVenues(spec, state.location, state.nearbyRadiusKm || 25, {
      indoorOnly: target === "primary" && h.setting === "indoors",
    });
    nearbyCache.set(key, venues);
    if (openHobbyId === hobbyId) {
      const doneSlot = { status: "done", kind, venues };
      setNearbySlot(hobbyId, target, doneSlot);
      const targetEl = document.getElementById(boxId);
      if (targetEl) targetEl.innerHTML = renderNearbyResultsHtml(doneSlot, state);
    }
  } catch (err) {
    if (openHobbyId === hobbyId) {
      const word = kind === "shop" ? "shops" : "venues";
      const errSlot = {
        status: "error",
        kind,
        message: err?.message || `Could not load nearby ${word} right now. Try the map links above.`,
      };
      setNearbySlot(hobbyId, target, errSlot);
      const targetEl = document.getElementById(boxId);
      if (targetEl) targetEl.innerHTML = renderNearbyResultsHtml(errSlot, state);
    }
  }
}

function countActiveDrawerFilters(f) {
  const def = createDefaultFilters();
  const keys = ["yields", "onTheGo", "owned", "status", "domain", "subdomain", "cost", "location", "weather", "access", "setting", "setup", "session", "learningCurve", "skillCeiling", "commitment", "energy", "mentalLoad", "social", "tag", "similarTo", "dailyLife", "budget", "noMonthly"];
  let n = 0;
  for (const k of keys) if (f[k] !== def[k]) n += 1;
  return n;
}

function setFilterDrawerOpen(open, { returnFocus = true } = {}) {
  const rail = document.getElementById("filter-rail");
  const backdrop = document.getElementById("filter-backdrop");
  const btn = document.getElementById("mobile-filter-btn");
  if (!rail) return;
  const wasOpen = rail.classList.contains("mobile-open");
  rail.classList.toggle("mobile-open", open);
  rail.setAttribute("aria-hidden", String(!open));
  if (open) { rail.setAttribute("role", "dialog"); rail.setAttribute("aria-modal", "true"); }
  else { rail.removeAttribute("role"); rail.removeAttribute("aria-modal"); }
  backdrop?.classList.toggle("open", open);
  btn?.setAttribute("aria-expanded", String(open));
  if (open && !wasOpen) {
    const target = document.getElementById("filter-close-btn") || rail.querySelector("button, select, input, a[href]");
    target?.focus({ preventScroll: true });
  } else if (!open && wasOpen && returnFocus) {
    btn?.focus({ preventScroll: true });
  }
}

function trapPanelFocus(e) {
  const panel = document.querySelector("#detail-drawer.open, #filter-rail.mobile-open");
  if (!panel) return;
  const items = [...panel.querySelectorAll("button, a[href], input, select, textarea, summary")]
    .filter((el) => !el.disabled && el.tabIndex >= 0 && el.checkVisibility({ visibilityProperty: true }));
  const undo = document.querySelector("#toast:not(.hidden) #toast-undo:not(.hidden)");
  if (undo) items.push(undo);
  const target = trapTarget(items, document.activeElement, e.shiftKey);
  if (!target) return;
  e.preventDefault();
  target.focus();
}

function setMoreMenuOpen(open) {
  const menu = document.getElementById("more-menu");
  const btn = document.getElementById("more-menu-btn");
  if (!menu || !btn) return;
  menu.classList.toggle("hidden", !open);
  btn.setAttribute("aria-expanded", String(open));
}

function setDrawerFooterMenuOpen(open) {
  const menu = document.querySelector("#drawer-footer-menu");
  const btn = document.querySelector("[data-drawer-more-toggle]");
  if (!menu || !btn) return;
  menu.classList.toggle("open", open);
  btn.setAttribute("aria-expanded", String(open));
}

function renderQuizBanner() {
  const banner = document.getElementById("quiz-banner");
  if (!banner) return;
  if (!state.quiz) {
    banner.innerHTML = "";
    banner.classList.add("hidden");
    return;
  }
  banner.classList.remove("hidden");
  const byMatch = filters.sort === "match";
  banner.innerHTML = `
    <div class="quiz-banner-compact">
      <span class="quiz-banner-compact-info">${renderIcon("sparkles")}<span>${byMatch ? "Sorted by your quiz answers" : "You’ve done the quiz"}</span></span>
      <div class="pill-group">
        ${!byMatch ? `<button type="button" class="btn btn-sm btn-primary" data-sort-by-match="1">Best match first</button>` : ""}
        <button type="button" class="btn btn-sm" data-view-quiz-results="1">See your matches</button>
      </div>
    </div>`;
}

function syncNavCurrent() {
  document.querySelectorAll("[data-view-tab]").forEach((btn) => {
    if (btn.dataset.viewTab === activeView) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
}

function focusActiveFilter() {
  const next = document.querySelector("#active-filters-bar [data-clear-filter]") || document.getElementById("mobile-filter-btn");
  next?.focus({ preventScroll: true });
}

// True when the keyboard has nowhere to be: the focused control was removed or hidden.
function focusIsLost() {
  const el = document.activeElement;
  return !el || el === document.body || el.checkVisibility?.({ visibilityProperty: true }) === false;
}

// Puts focus on the open panel or the page heading; a pop-up looks after its own.
function rescueFocus() {
  if (document.querySelector("dialog[open]")) return;
  if (openHobbyId || openInterestId || openUsefulId) {
    document.getElementById("drawer-close")?.focus({ preventScroll: true });
    return;
  }
  const heading = document.querySelector(`[data-view-panel="${activeView}"] h1`);
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

// Smooth scrolling is motion too.
function scrollToTop() {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
}

// The button that was pressed is hidden now, so start the new view at its heading.
function focusViewHeading() {
  const heading = document.querySelector(`[data-view-panel="${activeView}"] h1`);
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

// A button inside a page that leads to another view.
function openView(view) {
  if (view === "useful") usefulArea = "";
  if (view === "quiz" && state.quiz) {
    quizDraft = getQuizDraft(state);
    quizUi = { phase: "results", stepIndex: 0 };
  }
  switchView(view);
  if (view === "quiz") focusQuizHeading();
  else focusViewHeading();
}

function openQueue() {
  interestFilters = { ...createInterestFilters(), layout: interestFilters.layout, sort: interestFilters.sort, status: "queue" };
  openView("interests");
}

function showActivePanel() {
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.viewTab === activeView));
  document.querySelectorAll("[data-view-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.viewPanel !== activeView));
  syncNavCurrent();
}

// Home draws what it can at once; hobbies and topics fill in as they arrive.
function findOnHome() {
  if (!dataReady) return null;
  return searchEverything({
    query: homeQuery, hobbies: funHobbies(), usefulItems: usefulItems(), interests: interestsData, state, day: todayIso(),
  });
}

function renderHome() {
  const items = dataReady ? usefulItems() : [];
  const searching = homeQuery.trim().length >= HOME_SEARCH_MIN;
  const found = searching ? findOnHome() : null;
  // Ideas show under the doors, and again for someone who types that they are bored.
  const ideas = dataReady && (!searching || found?.bored) ? chooseHomeIdeas({
    hobbies: funHobbies(), usefulItems: items, interests: interestsData, state,
    day: todayIso(), time: found?.bored ? found.time : homeTime, offset: homeOffset, kept: homeKept,
  }) : null;
  if (ideas) homeKept = ideas.kept;
  renderHomeView(document.getElementById("home-root"), {
    state, hobbies: dataReady ? allHobbies() : [], usefulItems: items, interests: interestsData, time: homeTime, ideas,
    loading: { data: !dataReady, interests: !interestsData && !interestsFailed },
    query: homeQuery, found,
    weekly: dataReady && !searching ? chooseWeeklyTry({ hobbies: funHobbies(), state, day: todayIso() }) : null,
  });
}

function downloadReminder() {
  const url = location.protocol.startsWith("http") ? `${location.origin}${location.pathname}` : "";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([weeklyReminderFile(todayIso(), url)], { type: "text/calendar" }));
  link.download = "otium-weekly.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  showToast("Open the downloaded file to add it to your calendar.");
}

// Read out once typing pauses, not on every letter.
function announceHomeSearch() {
  clearTimeout(homeAnnounceTimer);
  const said = document.getElementById("home-announce");
  if (homeQuery.trim().length < HOME_SEARCH_MIN) { said.textContent = ""; return; }
  homeAnnounceTimer = setTimeout(() => { said.textContent = describeHomeSearch(findOnHome()); }, 500);
}

function setHomeQuery(value) {
  homeQuery = value;
  renderHome();
  announceHomeSearch();
}

// "See all": the section's own page, searching for the same thing.
// `preset` narrows For fun to what a sentence on Home asked for.
const HOME_PRESETS = { onTheGo: { onTheGo: true }, infinite: { skillCeiling: "infinite" } };
function openSearchedSection(view, query, preset = "") {
  if (view === "explore") {
    filters = { ...createDefaultFilters(), query, ...HOME_PRESETS[preset] };
    exploreLimit = EXPLORE_PAGE_SIZE;
  }
  if (view === "useful") usefulQuery = query;
  if (view === "interests") interestFilters = { ...createInterestFilters(), layout: interestFilters.layout, sort: interestFilters.sort, query };
  openView(view);
}

function announceHomeIdeas() {
  const names = [...document.querySelectorAll("#home-root .home-idea h3")].map((el) => el.textContent);
  document.getElementById("home-announce").textContent = names.length ? `Now showing ${names.join(", ")}` : "Nothing fits that just now";
}

// The hobbies a friend's link names that this version of the app has.
function sharedHobbies() {
  const byId = new Map(baseHobbies.map((h) => [h.id, h]));
  return (sharedIds || []).map((id) => byId.get(id)).filter(Boolean);
}

function addFromSharedList(ids) {
  const wanted = sharedHobbies().filter((h) => ids.includes(h.id) && !state.shortlisted.includes(h.id));
  if (!wanted.length) return;
  const what = wanted.length === 1 ? `"${wanted[0].name}"` : `${wanted.length} hobbies`;
  const adding = new Set(wanted.map((h) => h.id));
  mutateState(`Add ${what} from a shared list`, (s) => {
    for (const id of adding) if (!s.shortlisted.includes(id)) s.shortlisted.push(id);
    s.dismissed = s.dismissed.filter((id) => !adding.has(id));
  }, { toast: `Saved ${what} to My Bench` });
  // The last Add button is gone once everything is saved.
  if (document.activeElement === document.body) document.querySelector("#bench-root [data-list-close]")?.focus({ preventScroll: true });
}

async function shareMyList() {
  // Your own custom entries stay here: the other person would not have them.
  const byId = new Map(baseHobbies.map((h) => [h.id, h]));
  const all = state.shortlisted.filter((id) => byId.has(id));
  const ids = all.slice(0, MAX_SHARED_HOBBIES);
  if (!ids.length) return;
  const names = ids.map((id) => byId.get(id).name).join(", ");
  const url = window.location.protocol.startsWith("http")
    ? `${window.location.origin}${window.location.pathname}?list=${ids.join(",")}`
    : "";
  const result = await shareLink({ title: "Hobbies I saved · Otium", text: url ? `Hobbies I might try: ${names}` : names, url });
  const short = all.length > ids.length ? ` (the first ${ids.length})` : "";
  if (result === "copied") showToast(url ? `Link to your list copied${short}` : `List copied${short}`);
  else if (result === "failed") showToast(url ? `Copy this link: ${url}` : "Could not copy");
}

// Saving or marking a hobby changes what "Best first" would pick next. The list on
// screen keeps its order until the filters change or For fun is opened again.
function holdOrder(found) {
  const key = JSON.stringify([filters, state.quiz]);
  if (heldOrder?.key === key) {
    const at = (x) => heldOrder.at.get(x.hobby.id) ?? heldOrder.at.size;
    found.sort((a, b) => at(a) - at(b));
  }
  heldOrder = { key, at: new Map(found.map((x, i) => [x.hobby.id, i])) };
  return found;
}

// `newStep` gives Back something to undo even when the section stays the same.
// `fromHistory` means Back or forward brought us here, with what Home was searching for.
function switchView(nextView, { newStep = false, fromHistory = false, query = "" } = {}) {
  const hadFocus = !focusIsLost();
  if (!fromHistory && (newStep || nextView !== activeView)) startViewStep(nextView);
  else if (panelIsOpen()) closeDrawer();
  if (!fromHistory) heldOrder = null;
  activeView = nextView;
  // Coming back to Home starts afresh, with its three doors.
  homeQuery = query;
  setMoreMenuOpen(false);
  setFilterDrawerOpen(false, { returnFocus: false });
  if (nextView === "quiz" && !quizUi.phase) {
    quizUi.phase = state.quiz ? "results" : "mood";
  }
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.viewTab === activeView));
  document.querySelectorAll("[data-view-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.viewPanel !== activeView));
  syncNavCurrent();
  renderAll();
  window.scrollTo({ top: 0, behavior: "instant" });
  if (hadFocus && focusIsLost()) rescueFocus();
}

function currentNearbyFor(hobbyId) {
  if (!hobbyId) return null;
  if (nearbyState && nearbyState.hobbyId === hobbyId) return nearbyState;
  if (isValidLocation(state.location)) {
    const h = getHobbyById(hobbyId);
    const pKey = nearbyCacheKey(hobbyId, state.location, "primary");
    const sKey = nearbyCacheKey(hobbyId, state.location, "supplies");
    const primary = nearbyCache.has(pKey)
      ? { status: "done", kind: h?.location?.kind === "shop" ? "shop" : "venue", venues: nearbyCache.get(pKey) }
      : null;
    const supplies = nearbyCache.has(sKey)
      ? { status: "done", kind: "shop", venues: nearbyCache.get(sKey) }
      : null;
    if (primary || supplies) return { hobbyId, primary, supplies };
  }
  return null;
}

// Back and forward. Each section, and each page opened in the side panel, has its
// own history entry. For a panel page, `depth` is how many entries ago the panel
// was opened (closing it goes there in one step) and `hops` how many pages were
// seen inside it before this one (the panel's own Back button steps through them).
function panelIsOpen() { return Boolean(openHobbyId || openInterestId || openUsefulId); }

function panelName(kind, id) {
  const item = kind === "interest" ? getInterestById(id) : kind === "useful" ? getUsefulItem(id) : getHobbyById(id);
  return item?.name || "";
}

function openPage() {
  if (openInterestId) return { kind: "interest", id: openInterestId };
  if (openUsefulId) return { kind: "useful", id: openUsefulId };
  return { kind: "hobby", id: openHobbyId, hobbyPage: true };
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
      panel: true, view: activeView, ...page,
      depth: (entry?.panel ? entry.depth : 0) + 1,
      hops: inside ? entry.hops + 1 : 0,
      from: inside ? panelName(entry.kind, entry.id) : "",
    }, "");
    return;
  }
  // A shared link or a reload has no step to add.
  window.history.replaceState(entry?.panel
    ? { ...entry, ...page }
    : { panel: true, view: activeView, ...page, depth: 0, hops: 0, from: "" }, "");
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
    else window.history.replaceState({ ...entry, view: activeView, y: window.scrollY, q: homeQuery }, "");
    window.history.pushState({ view }, "");
  }
  if (panelIsOpen()) hideDrawer();
}

// The address of a For fun step holds its filters.
function restoreFiltersFromUrl(view) {
  if (view !== "explore" || window.location.protocol === "file:") return false;
  const next = applyUrlToFilters(createDefaultFilters());
  if (JSON.stringify(next) === JSON.stringify(filters)) return false;
  filters = next;
  exploreLimit = EXPLORE_PAGE_SIZE;
  return true;
}

// Back or forward landed on a section or on a page in the side panel.
function showHistoryStep(entry) {
  const view = entry?.view || readUrlContext().view;
  // Read the address before closing the panel writes over it.
  const refiltered = restoreFiltersFromUrl(view);
  if (!entry?.panel && panelIsOpen()) hideDrawer();
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
  if (view !== activeView) {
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
  renderDetailDrawer(h, funHobbies(), state, nearby, interestsData, pairsData, {
    discoverable: !usefulOnly.has(h.id),
    checklist: item?.checklist.length ? getUsefulProgress(item, state) : null,
  });
}

function openDrawer(hobbyId, { push = true, hobbyPage = false } = {}) {
  const h = getHobbyById(hobbyId);
  if (!h) return;
  // A Useful-only hobby opens its checklist; its saved notes are a button away from there.
  if (usefulOnly.has(hobbyId) && !hobbyPage) { openUsefulDrawer(hobbyId, { push }); return; }
  if (push) rememberPanelScroll();
  openInterestId = null;
  openUsefulId = null;
  const moved = openHobbyId !== hobbyId;
  openHobbyId = hobbyId;
  nearbyState = currentNearbyFor(hobbyId);
  renderHobbyDrawer(h, nearbyState);
  // Moving on to a related hobby starts at its top.
  if (moved) document.getElementById("drawer-body").scrollTop = 0;
  document.getElementById("detail-drawer").setAttribute("aria-label", `${h.name} details`);
  showDrawer(push, { kind: "hobby", id: hobbyId, hobbyPage });
  syncUrl();
}

function renderUsefulPage(item) {
  const hobbyLabel = !usefulOnly.has(item.id) ? "Hobby page" : hasSavedData(item.id) ? "My sessions & rating" : "";
  renderUsefulDrawer(item, state, hobbyLabel, { items: usefulItems(), areas: usefulData.areas });
}

function openUsefulDrawer(id, { push = true } = {}) {
  const item = getUsefulItem(id);
  if (!item) return;
  if (push) rememberPanelScroll();
  openHobbyId = null;
  openInterestId = null;
  openUsefulId = id;
  renderUsefulPage(item);
  // Moving on to a related skill starts at its top.
  document.getElementById("drawer-body").scrollTop = 0;
  document.getElementById("detail-drawer").setAttribute("aria-label", `${item.name} details`);
  showDrawer(push, { kind: "useful", id });
  syncUrl();
}

function openInterestDrawer(interestId, { push = true } = {}) {
  const it = getInterestById(interestId);
  if (!it) return;
  if (push) rememberPanelScroll();
  openHobbyId = null;
  openUsefulId = null;
  openInterestId = interestId;
  interestOpenGroups = new Set();
  renderInterestDrawer(it, interestsData, funHobbies(), state);
  document.getElementById("drawer-body").scrollTop = 0;
  document.getElementById("detail-drawer").setAttribute("aria-label", `${it.name} details`);
  showDrawer(push, { kind: "interest", id: interestId });
  syncUrl();
}

function closeDrawer() {
  hideDrawer();
  const entry = window.history.state;
  if (!entry?.panel || panelBackPending) return;
  if (entry.depth > 0) {
    panelBackPending = true;
    window.history.go(-entry.depth);
  } else {
    window.history.replaceState({ view: activeView }, "");
  }
}

function onHistoryMove(e) {
  if (panelBackPending) {
    // Our own go() from closeDrawer; give anything opened meanwhile its entry.
    panelBackPending = false;
    if (pendingView) window.history.pushState({ view: pendingView }, "");
    else if (panelIsOpen()) { notePanelStep(true, false, openPage()); updatePanelBack(); }
    else if (e.state?.panel) window.history.replaceState({ view: activeView }, "");
    pendingView = null;
  } else {
    showHistoryStep(e.state);
  }
  syncUrl();
}

function hideDrawer() {
  openHobbyId = null;
  openInterestId = null;
  openUsefulId = null;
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
  if (lost && activeView === "interests") document.querySelector("#interests-root [data-int-kind]")?.focus({ preventScroll: true });
  else if (lost) rescueFocus();
  syncUrl();
}

function refreshDrawerIfOpen() {
  if (openInterestId) {
    const it = getInterestById(openInterestId);
    if (it) renderInterestDrawer(it, interestsData, funHobbies(), state, { openGroups: interestOpenGroups });
    else closeDrawer();
    return;
  }
  if (openUsefulId) {
    const item = getUsefulItem(openUsefulId);
    if (item) renderUsefulPage(item);
    else closeDrawer();
    return;
  }
  if (!openHobbyId) return;
  const h = getHobbyById(openHobbyId);
  if (h) renderHobbyDrawer(h, currentNearbyFor(openHobbyId));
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
  // Only rewrite the budget box when the filter changed elsewhere, so typing is left alone.
  const budgetEl = document.getElementById("budget-input");
  if (budgetEl && sanitizeBudget(budgetEl.value) !== filters.budget) budgetEl.value = filters.budget;
  setVal("filter-location", filters.location || "all");
  setVal("filter-weather", filters.weather || "all");
  setVal("filter-access", filters.access || "all");
  setVal("filter-yields", filters.yields || "all");
  setVal("filter-social", filters.social);
  setVal("filter-commitment", filters.commitment);
  setVal("filter-energy", filters.energy);
  setVal("filter-mental", filters.mentalLoad);
  setVal("filter-setup", filters.setup);
  setVal("filter-session", filters.session);
  setVal("filter-learning", filters.learningCurve);
  setVal("filter-ceiling", filters.skillCeiling);
  setVal("filter-status", filters.status);
  setVal("sort-select", filters.sort);
  const matchOpt = document.querySelector('#sort-select option[value="match"]');
  if (matchOpt) {
    matchOpt.disabled = !state.quiz;
    matchOpt.textContent = state.quiz ? "Sort: Quiz match" : "Sort: Quiz match (take the quiz first)";
  }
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
    if (el) el.classList.toggle("is-active-filter", (filters[key] ?? filterDefaults[key]) !== filterDefaults[key]);
  }
}

function captureFocus() {
  const el = document.activeElement;
  return !el || el === document.body ? null : focusKey(el);
}

function restoreLostFocus(key) {
  const active = document.activeElement;
  if (active && active !== document.body && document.contains(active)) return;
  restoreFocusKey(key);
}

function interestsUi() {
  return { filtersOpen: interestsFiltersOpen, choice: interestChoice };
}

// The Interests view re-renders itself for tabs, layout and filters.
function rerenderInterests(root) {
  const key = captureFocus();
  renderInterestsView(root, interestsData, interestFilters, state, interestsUi());
  restoreLostFocus(key);
}

// Suggests one pick from the topics in view.
function chooseForFreeTime(root, kind) {
  const pool = filterInterests(interestsData, interestFilters, state);
  const choice = chooseInterestPick(pool, state, kind, { current: interestChoice });
  if (!choice) { showToast("Nothing to pick there. Try another kind or clear a filter."); return; }
  interestChoice = { kind: choice.kind, interestId: choice.interestId, url: choice.url };
  keepThroughUndo((s) => rememberInterestOffer(s, choice.url, choice.reset));
  rerenderInterests(root);
  const said = document.getElementById("int-announce");
  const title = root.querySelector(".int-now-title")?.textContent;
  if (said && title) said.textContent = `${title}, from ${getInterestById(choice.interestId).name}`;
}

// Re-rendering inside the click would pull the link out of the page before it opens.
function notePickOpened(url) {
  if (!url || state.interests.opened.includes(url)) return;
  keepThroughUndo((s) => markInterestOpened(s, url));
  setTimeout(renderAll, 0);
}

function togglePickDone(url) {
  const done = interestPickStatus(url, state) !== "finished";
  mutateState(done ? "Mark as done" : "Mark as not done", (s) => setInterestFinished(s, url, done), { allowUndo: false });
}

function toggleQueuedPick({ intSavePick: interestId, pickUrl: url, pickTitle: title, pickFormat }) {
  const format = pickFormat || "article";
  const exists = state.interests.savedLinks.some((l) => l.interestId === interestId && l.url === url);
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
  interestFilters = { ...createInterestFilters(), layout: interestFilters.layout, sort: interestFilters.sort, status };
  rerenderInterests(root);
  window.scrollTo({ top: 0, behavior: "instant" });
  // The way into an empty queue is not there, so fall back to the chooser.
  (root.querySelector(focusSelector) || root.querySelector("[data-int-kind]"))?.focus({ preventScroll: true });
}

// Says so when a misspelt search was answered with the closest word, and gives help lines if it sounds needed.
function renderSearchNote(catalog, count) {
  const note = document.getElementById("search-note");
  if (!note) return;
  const { corrected, partial } = filters.query.trim() && count ? prepareSearch(catalog, filters.query) : {};
  const text = [searchSupport(filters.query)?.text, corrected && `Showing results for “${corrected}”.`,
    partial && "Nothing has all of those words. These are the closest."].filter(Boolean).join(" ");
  // Rewriting a live region with the same text would announce it again.
  if (note.textContent !== text) note.textContent = text;
}

function renderNoResults(catalog) {
  const query = filters.query.trim().toLowerCase();
  const elsewhere = [];
  if (query.length > 2) {
    const usefulOnlyItems = usefulItems().filter((it) => !it.hobby || usefulOnly.has(it.id));
    elsewhere.push(...searchUsefulItems(usefulOnlyItems, query).slice(0, 3).map((it) => ({ kind: "useful", id: it.id, name: it.name })));
    elsewhere.push(...(interestsData?.interests || [])
      .filter((it) => `${it.name} ${it.tagline}`.toLowerCase().includes(query))
      .slice(0, 3)
      .map((it) => ({ kind: "interest", id: it.id, name: it.name })));
  }
  const hidden = state.dismissed.length
    ? filterAndSortHobbies(catalog, { ...state, dismissed: [] }, filters, interestsData).length
    : 0;
  renderEmptyState(document.getElementById("empty-state"), {
    filters,
    allHobbies: catalog,
    drops: suggestFilterDrops(catalog, state, filters, createDefaultFilters(), interestsData),
    hidden: filters.status === "remaining" ? hidden : 0,
    elsewhere,
  });
}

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

// Offers the link of a hobby, topic or Useful page.
async function sharePanel(kind, id) {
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

function applyKeySetting() {
  document.documentElement.classList.toggle("no-single-keys", !state.singleKeys);
  const toggle = document.getElementById("single-keys-toggle");
  if (toggle) toggle.checked = state.singleKeys;
}

function renderAll() {
  applyKeySetting();
  if (!dataReady) {
    if (activeView === "home") renderHome();
    return;
  }
  // A subdomain only means something inside its own domain.
  if (filters.subdomain !== "all" && !SUBDOMAINS[filters.domain]?.includes(filters.subdomain)) filters.subdomain = "all";
  const focusBefore = captureFocus();
  const hadFocus = !focusIsLost();
  const everything = allHobbies();
  const catalog = funHobbies();
  if (usefulOnly.has(filters.similarTo)) filters.similarTo = null;
  const intDoc = interestsData;

  const elBench = document.getElementById("badge-bench");
  const elDis = document.getElementById("dismissed-count");
  const known = new Set(everything.map((h) => h.id));
  if (elBench) {
    // Everything saved: hobbies, skills, topics and links still to open. Nothing to count, no pill.
    const interests = getInterestState(state);
    const skills = new Set((usefulData.entries || []).map((e) => e.id));
    const saved = new Set([...(state.active || []), ...state.shortlisted].filter((id) => known.has(id) || skills.has(id))).size
      + savedTopicIds(state).length + interests.savedLinks.filter((l) => !l.done).length;
    elBench.textContent = String(saved);
    elBench.classList.toggle("hidden", !saved);
  }
  if (elDis) elDis.textContent = String(state.dismissed.filter((id) => known.has(id)).length);
  const menuLabel = document.getElementById("location-menu-label");
  if (menuLabel) {
    const loc = isValidLocation(state.location) ? state.location : null;
    menuLabel.textContent = loc ? loc.label.split(",")[0].slice(0, 14) : "Off";
  }

  syncFilterInputsFromState();
  syncUrl();
  renderCompareTray();
  refreshCompareModalIfOpen();

  if (activeView === "home") {
    if (!interestsData) ensureInterestsLoaded();
    renderHome();
  } else if (activeView === "explore") {
    const filtered = holdOrder(filterAndSortHobbies(catalog, state, filters, intDoc));
    renderQuizBanner();
    const filterCount = countActiveDrawerFilters(filters);
    const eyebrowEl = document.getElementById("hero-eyebrow");
    if (eyebrowEl) {
      const isFiltered = filterCount > 0 || Boolean(filters.query.trim());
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
    for (const [btn, on] of [[freeBtn, filters.cost === "free"], [anyBtn, filters.location === "anywhere"]]) {
      btn?.classList.toggle("active", on);
      btn?.setAttribute("aria-pressed", String(on));
    }
    const dailyBtn = document.querySelector("[data-quick-daily]");
    if (dailyBtn) {
      dailyBtn.classList.toggle("active", filters.dailyLife);
      dailyBtn.setAttribute("aria-pressed", String(filters.dailyLife));
      dailyBtn.querySelector("[data-daily-count]").textContent = String(catalog.filter((h) => h.dailyLife).length);
    }
    const noFeesBtn = document.querySelector("[data-quick-nofees]");
    if (noFeesBtn) noFeesBtn.hidden = !filters.noMonthly && !filters.budget;
    noFeesBtn?.classList.toggle("active", filters.noMonthly);
    noFeesBtn?.setAttribute("aria-pressed", String(filters.noMonthly));
    for (const btn of document.querySelectorAll("[data-toggle-filter]")) {
      const on = Boolean(filters[btn.dataset.toggleFilter]);
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    renderOwnItems(document.getElementById("own-items"), ownItems, state.owned);
    const ownCount = ownItems.filter((it) => (state.owned || []).includes(it.id)).length;
    document.getElementById("own-count").textContent = ownCount ? `(${ownCount})` : "";
    renderDomainStrip(document.getElementById("domain-strip"), catalog, state, filters.domain);
    renderSubdomainStrip(document.getElementById("subdomain-strip"), catalog, filters.domain, filters.subdomain);
    renderActiveFilterPills(document.getElementById("active-filters-bar"), filters, catalog);
    const starters = isNewcomer() ? pickStarters(filtered) : [];
    const short = starters.length > 0;
    document.getElementById("starter-note").classList.toggle("hidden", !short);
    renderCatalog(
      document.getElementById("hobby-grid"),
      document.getElementById("empty-state"),
      short ? starters : filtered,
      state,
      catalog,
      short ? null : exploreLimit,
      document.getElementById("explore-more-wrap"),
      filters.budget !== ""
    );
    if (short) {
      const more = document.getElementById("explore-more-wrap");
      more.innerHTML = `<button type="button" class="btn" data-explore-everything>See all ${filtered.length} hobbies</button>`;
      more.classList.remove("hidden");
    }
    renderSearchNote(catalog, filtered.length);
    if (!filtered.length) renderNoResults(catalog);
  } else if (activeView === "quiz") {
    const mini = quizUi.phase === "mini" ? quizUi.kind : null;
    if ((mini === "curious" || quizUi.phase === "results") && !interestsData) ensureInterestsLoaded();
    renderQuizView(document.getElementById("quiz-root"), quizDraft, catalog, state, quizUi, {
      usefulItems: mini === "useful" || quizUi.phase === "results" ? usefulItems() : [],
      areas: usefulData.areas,
      interests: interestsData?.interests,
    });
  } else if (activeView === "bench") {
    renderBenchView(document.getElementById("bench-root"), everything, state, benchSessionFilter, intDoc, shoppingData, usefulOnly, {
      usefulItems: usefulItems(), shared: sharedIds ? sharedHobbies() : null,
    });
  } else if (activeView === "useful") {
    renderUsefulView(document.getElementById("useful-root"), usefulItems(), state, usefulQuery, usefulView());
  } else if (activeView === "interests") {
    const intRoot = document.getElementById("interests-root");
    if (!interestsData) ensureInterestsLoaded();
    renderInterestsView(intRoot, intDoc, interestFilters, state, interestsUi());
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
  return !showWholeCatalog && !state.quiz && !state.shortlisted.length && !(state.active || []).length && !state.tried.length
    && JSON.stringify(filters) === JSON.stringify(createDefaultFilters());
}

function ensureInterestsLoaded() {
  if (interestsData) return Promise.resolve();
  if (window.__INTERESTS_DATA__ && Array.isArray(window.__INTERESTS_DATA__.interests)) {
    interestsData = window.__INTERESTS_DATA__;
    return Promise.resolve();
  }
  interestsPromise ||= loadInterests().finally(() => { interestsPromise = null; });
  return interestsPromise;
}

async function loadInterests() {
  try {
    const res = await fetch("./data/interests.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    interestsData = await res.json();
    renderAll();
  } catch {
    interestsFailed = true;
    if (activeView === "home") renderHome();
    const intRoot = document.getElementById("interests-root");
    if (intRoot && activeView === "interests") {
      intRoot.innerHTML = `<div class="empty-state">Could not load data/interests.json. Serve this folder via a local HTTP server.</div>`;
    }
  }
}

// Rating a session is optional: nothing is picked unless a star is tapped.
function setLogRating(value) {
  document.getElementById("log-rating").value = value ? String(value) : "";
  document.querySelectorAll("[data-log-rate]").forEach((btn) => {
    const n = Number(btn.dataset.logRate);
    btn.classList.toggle("filled", n <= value);
    btn.setAttribute("aria-pressed", String(n === value));
  });
}

function openLogSessionModal(hobbyId, presetMinutes = 15, existingSession = null) {
  const h = getHobbyById(hobbyId);
  if (!h && !existingSession) return;
  document.getElementById("log-modal-title").textContent = existingSession ? "Edit" : "I did it";
  document.getElementById("log-edit-id").value = existingSession ? existingSession.id : "";
  document.getElementById("log-hobby-id").value = existingSession ? existingSession.hobbyId : h.id;
  document.getElementById("log-hobby-name").textContent = h ? h.name : (existingSession?.hobbyId || "");
  document.getElementById("log-minutes").value = String(existingSession ? existingSession.minutes : presetMinutes);
  document.getElementById("log-date").value = existingSession ? existingSession.date : todayIso();
  setLogRating(existingSession?.rating || 0);
  document.getElementById("log-note").value = existingSession ? (existingSession.note || "") : "";
  dialogReturnKey = captureFocus();
  document.getElementById("log-modal").showModal();
}

function openDismissedModal() {
  const list = document.getElementById("dismissed-list");
  const search = (document.getElementById("dismissed-search")?.value || "").trim().toLowerCase();
  const items = allHobbies().filter((h) => state.dismissed.includes(h.id) && (!search || h.name.toLowerCase().includes(search)));
  list.innerHTML = items.length
    ? items.map((h) => `<div class="session-row"><div><strong>${escapeHtml(h.name)}</strong><span style="color:var(--muted);margin-left:6px;font-size:0.78rem">${escapeHtml(h.domain)}</span></div><button class="btn btn-sm" data-restore-id="${escapeHtml(h.id)}" aria-label="Restore ${escapeHtml(h.name)}">Restore</button></div>`).join("")
    : `<p style="color:var(--muted);margin:8px 0">No hidden hobbies${search ? " matching search" : ""}.</p>`;
  const dlg = document.getElementById("dismissed-modal");
  if (!dlg.open) dlg.showModal();
}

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
  const { hobby: h, source, poolSize } = pickContextHobby(funHobbies(), state, filters, {
    mode: pickerMode,
    maxTime,
    energy,
    setting,
    atHome,
    freeOnly,
    recentIds: state.recentPicks,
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
  const isStarred = state.shortlisted.includes(h.id);
  const sourceLabel = source === "stack" ? "One you saved" : "New to you";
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

function syncPickerStar() {
  const btn = document.querySelector("#picker-result [data-picker-star]");
  if (!btn) return;
  const starred = state.shortlisted.includes(btn.dataset.pickerStar);
  btn.classList.toggle("btn-primary", starred);
  btn.setAttribute("aria-pressed", String(starred));
  btn.textContent = starred ? "★ Saved" : "☆ Save";
}

function openPickerModal(defaultMode = "surprise") {
  pickerMode = defaultMode === "bench" ? "bench" : "surprise";
  syncPickerModeUi();
  renderPickerResult();
  const dlg = document.getElementById("picker-modal");
  if (dlg && !dlg.open) dlg.showModal();
}

function openIoModal() {
  const sumEl = document.getElementById("io-summary");
  if (sumEl) {
    const is = getInterestState(state);
    const totalMins = state.sessions.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
    const count = (ids) => (interestsData ? countKnown(interestsData, ids) : ids.length);
    const parts = [
      `<span><strong class="tabular">${(state.active || []).length}</strong> doing</span>`,
      `<span><strong class="tabular">${state.shortlisted.length}</strong> saved</span>`,
      `<span><strong class="tabular">${state.tried.length}</strong> tried</span>`,
      `<span><strong class="tabular">${state.dismissed.length}</strong> hidden</span>`,
      `<span><strong class="tabular">${state.sessions.length}</strong> times done (${totalMins}m)</span>`,
      `<span><strong class="tabular">${count([...new Set([...is.following, ...is.curious])])}</strong> saved topics</span>`,
      `<span><strong class="tabular">${is.savedLinks.length}</strong> saved links</span>`,
    ];
    sumEl.innerHTML = parts.join("");
  }
  document.getElementById("io-textarea").value = JSON.stringify(state, null, 2);
  document.getElementById("io-modal").showModal();
}

function getCommandItems(query) {
  const q = query.trim().toLowerCase();
  const commands = [
    { type: "cmd", id: "view-home", label: "Go to Home", sub: "View" },
    { type: "cmd", id: "view-explore", label: "Go to For fun", sub: "View" },
    { type: "cmd", id: "view-useful", label: "Go to Useful", sub: "View" },
    { type: "cmd", id: "view-interests", label: "Go to Curious", sub: "View" },
    { type: "cmd", id: "view-quiz", label: "Open Match Quiz", sub: "View" },
    { type: "cmd", id: "view-bench", label: "Go to My Bench", sub: "View" },
    { type: "cmd", id: "location", label: isValidLocation(state.location) ? `Location: ${state.location.label}` : "Set Location (Find Nearby)", sub: "Action" },
    { type: "cmd", id: "compare", label: `Open Side-by-Side Comparison (${(state.compare || []).length})`, sub: "Compare" },
    { type: "cmd", id: "picker", label: "Pick a Hobby for Right Now", sub: "Action" },
    { type: "cmd", id: "shortcuts", label: "Show Keyboard Shortcuts", sub: "Help" },
    { type: "cmd", id: "toggle-theme", label: "Toggle Light / Dark Theme", sub: "Theme" },
    { type: "cmd", id: "undo", label: "Undo Last Action", sub: "Action" },
  ];
  const search = prepareSearch(allHobbies(), q);
  const usefulMatches = q
    ? searchUsefulItems((usefulData.entries || []).map((e) => ({ ...e, checklist: e.checklist || [] })), q)
      .slice(0, 6)
      .map((e) => ({ type: "useful", id: e.id, label: e.name, sub: "Useful" }))
    : [];
  const hobbyMatches = (q ? allHobbies() : funHobbies())
    .map((h) => ({ h, rel: q ? search.score(h) : 0 }))
    .filter((x) => !q || x.rel > 0)
    .sort((a, b) => b.rel - a.rel)
    .slice(0, q ? 10 : 5)
    .map(({ h }) => ({ type: "hobby", id: h.id, label: h.name, sub: usefulOnly.has(h.id) ? "Useful" : `${h.domain} · ${costLabel(h)}${h.location?.required ? " · Venue" : ""}` }));
  const interestMatches = (interestsData?.interests || [])
    .filter((it) => q && `${it.name} ${it.tagline} ${(it.rabbitHoles || []).join(" ")}`.toLowerCase().includes(q))
    .slice(0, 6)
    .map((it) => ({ type: "interest", id: it.id, label: it.name, sub: `Curious · ${it.theme}` }));
  const cmdMatches = commands.filter((c) => !q || `${c.label} ${c.sub}`.toLowerCase().includes(q));
  return [...cmdMatches, ...usefulMatches, ...interestMatches, ...hobbyMatches].slice(0, 14);
}

function renderCommandPalette() {
  const input = document.getElementById("cmd-input");
  const list = document.getElementById("cmd-list");
  const items = getCommandItems(input.value);
  cmdSelectedIndex = Math.min(cmdSelectedIndex, Math.max(0, items.length - 1));
  list.innerHTML = items.length
    ? items.map((it, idx) => `<button type="button" role="option" id="cmd-opt-${idx}" tabindex="-1" aria-selected="${idx === cmdSelectedIndex}" class="cmd-item ${idx === cmdSelectedIndex ? "selected" : ""}" data-cmd-idx="${idx}"><span>${escapeHtml(it.label)}</span><span class="cmd-sub">${escapeHtml(it.sub)}</span></button>`).join("")
    : `<div style="padding:14px;color:var(--muted);font-size:0.85rem">No matches</div>`;
  list._items = items;
  if (items.length) input.setAttribute("aria-activedescendant", `cmd-opt-${cmdSelectedIndex}`);
  else input.removeAttribute("aria-activedescendant");
  list.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
}

function executeCommandItem(item) {
  document.getElementById("cmd-modal").close();
  if (!item) return;
  if (item.type === "hobby") { openDrawer(item.id); return; }
  if (item.type === "interest") { openInterestDrawer(item.id); return; }
  if (item.type === "useful") { openUsefulDrawer(item.id); return; }
  switch (item.id) {
    case "view-home": switchView("home"); break;
    case "view-explore": switchView("explore"); break;
    case "view-quiz": switchView("quiz"); break;
    case "view-bench": switchView("bench"); break;
    case "view-useful": switchView("useful"); break;
    case "view-interests": switchView("interests"); break;
    case "location": openLocationModal(); break;
    case "compare": openCompareModal(); break;
    case "picker": openPickerModal(); break;
    case "shortcuts": document.getElementById("shortcuts-modal").showModal(); break;
    case "toggle-theme": toggleTheme(); break;
    case "undo": performUndo(); break;
  }
}

function toggleTheme() {
  const theme = state.theme === "dark" ? "light" : "dark";
  keepThroughUndo((s) => { s.theme = theme; });
  applyTheme();
}

function saveQuiz() {
  if (countAnsweredQuizSteps(quizDraft) === 0) return false;
  const quiz = sanitizeQuiz(pruneQuiz(structuredClone(quizDraft)));
  if (!quiz) return false;
  keepThroughUndo((s) => { s.quiz = quiz; });
  return true;
}

function wireEvents() {
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.viewTab)));
  const openCommandPalette = () => {
    const dlg = document.getElementById("cmd-modal"), inp = document.getElementById("cmd-input");
    inp.value = ""; cmdSelectedIndex = 0; renderCommandPalette(); dlg.showModal(); inp.focus();
  };
  document.getElementById("cmd-btn").addEventListener("click", openCommandPalette);
  document.getElementById("location-btn")?.addEventListener("click", openLocationModal);
  document.getElementById("dismissed-btn").addEventListener("click", openDismissedModal);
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
  document.getElementById("io-btn").addEventListener("click", openIoModal);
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

  document.getElementById("location-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = document.getElementById("location-query")?.value.trim();
    if (!q) { updateLocationModalUi("Enter a city, town, or postcode.", true); return; }
    const btn = document.getElementById("location-search-btn");
    if (btn) btn.disabled = true;
    updateLocationModalUi("Looking up location…");
    try {
      const loc = await geocodeLocation(q);
      setUserLocation(loc);
      document.getElementById("location-modal").close();
    } catch (err) {
      updateLocationModalUi(err?.message || "Could not find that location.", true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
  document.getElementById("location-geo-btn")?.addEventListener("click", async () => {
    const btn = document.getElementById("location-geo-btn");
    if (btn) btn.disabled = true;
    updateLocationModalUi("Requesting browser location…");
    try {
      const loc = await requestBrowserLocation();
      setUserLocation(loc);
      document.getElementById("location-modal").close();
    } catch (err) {
      updateLocationModalUi(err?.message || "Could not get browser location.", true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
  document.getElementById("location-clear-btn")?.addEventListener("click", () => {
    setUserLocation(null);
    updateLocationModalUi("Location cleared.");
  });

  document.getElementById("quiz-banner").addEventListener("click", (e) => {
    if (e.target.closest("[data-start-quiz]")) {
      quizDraft = {};
      quizUi = { phase: "mood", stepIndex: 0 };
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
    if (e.target.closest("[data-quick-daily]")) {
      filters.dailyLife = !filters.dailyLife;
      exploreLimit = EXPLORE_PAGE_SIZE;
      renderAll();
      return;
    }
    if (e.target.closest("[data-quick-free]")) {
      filters.cost = filters.cost === "free" ? "all" : "free";
     
      exploreLimit = EXPLORE_PAGE_SIZE;
      renderAll();
      return;
    }
    if (e.target.closest("[data-quick-anywhere]")) {
      filters.location = filters.location === "anywhere" ? "all" : "anywhere";
     
      exploreLimit = EXPLORE_PAGE_SIZE;
      renderAll();
    }
  });

  document.getElementById("filter-rail").addEventListener("click", (e) => {
    const toggle = e.target.closest("[data-toggle-filter]");
    if (toggle) {
      const key = toggle.dataset.toggleFilter;
      filters[key] = !filters[key];
    }
    const item = e.target.closest("[data-own-item]");
    if (item) {
      const id = item.dataset.ownItem;
      // Toggle from the current value so that undoing something else replays correctly.
      const own = !(state.owned || []).includes(id);
      keepThroughUndo((s) => { s.owned = own ? [...new Set([...(s.owned || []), id])] : (s.owned || []).filter((x) => x !== id); });
    }
    if (!toggle && !item) return;
    exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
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
    if (el) el.addEventListener("input", () => { filters[key] = transform(el.value); exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });
  };
  bindFilter("search-input", "query"); bindFilter("filter-domain", "domain"); bindFilter("filter-setting", "setting");
  bindFilter("filter-cost", "cost"); bindFilter("filter-location", "location"); bindFilter("filter-weather", "weather"); bindFilter("filter-access", "access"); bindFilter("filter-yields", "yields"); bindFilter("filter-social", "social");
  bindFilter("filter-commitment", "commitment"); bindFilter("filter-energy", "energy"); bindFilter("filter-mental", "mentalLoad");
  bindFilter("filter-setup", "setup"); bindFilter("filter-session", "session");
  bindFilter("filter-learning", "learningCurve");
  bindFilter("filter-ceiling", "skillCeiling");
  bindFilter("filter-status", "status");
  bindFilter("sort-select", "sort");
  bindFilter("budget-input", "budget", sanitizeBudget);
  document.querySelector("[data-quick-nofees]")?.addEventListener("click", () => { filters.noMonthly = !filters.noMonthly; exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });

  document.getElementById("reset-all-filters").addEventListener("click", () => { filters = createDefaultFilters(); exploreLimit = EXPLORE_PAGE_SIZE; renderAll(); });
  document.querySelectorAll("[data-layout]").forEach((btn) => btn.addEventListener("click", () => { keepThroughUndo((s) => { s.viewLayout = btn.dataset.layout; }); renderAll(); }));

  document.getElementById("domain-strip").addEventListener("click", (e) => {
    const domBtn = e.target.closest("[data-domain-chip]");
    if (!domBtn) return;
    const dom = domBtn.dataset.domainChip;
    filters.domain = filters.domain === dom && dom !== "all" ? "all" : dom;
   
    exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
  });

  document.getElementById("subdomain-strip").addEventListener("click", (e) => {
    const subBtn = e.target.closest("[data-subdomain-chip]");
    if (!subBtn) return;
    const name = subBtn.dataset.subdomainChip;
    filters.subdomain = filters.subdomain === name ? "all" : name;
    exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
  });

  document.getElementById("active-filters-bar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-clear-filter]");
    if (!btn) return;
    const def = createDefaultFilters();
    filters[btn.dataset.clearFilter] = def[btn.dataset.clearFilter];
   
    exploreLimit = EXPLORE_PAGE_SIZE;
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
      showWholeCatalog = true;
      renderAll();
      document.querySelector("#hobby-grid [data-hobby-id]")?.focus({ preventScroll: true });
      return;
    }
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
      const first = state.compare[0];
      mutateState("Clear comparison", (s) => { s.compare = []; }, { allowUndo: false });
      document.querySelector(`[data-view-panel="${activeView}"] [data-hobby-id="${first}"] [data-action="compare"]`)?.focus({ preventScroll: true });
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
    if (example) filters = { ...def, query: example.dataset.trySearch };
    else if (drop.dataset.dropFilter === "all") filters = def;
    else {
      const key = drop.dataset.dropFilter;
      filters[key] = def[key];
      if (key === "domain") filters.subdomain = def.subdomain;
    }
    exploreLimit = EXPLORE_PAGE_SIZE;
    renderAll();
    // The button is gone; carry on from the first result.
    document.querySelector("#hobby-grid .card-primary-btn")?.focus({ preventScroll: true });
  });

  const narrow = window.matchMedia("(max-width: 760px)");
  placeToolbarControls(narrow.matches);
  narrow.addEventListener("change", (e) => placeToolbarControls(e.matches));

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
      filters = createDefaultFilters();
      filters.similarTo = targetId;
      exploreLimit = EXPLORE_PAGE_SIZE;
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
    if (!box || !openUsefulId) return;
    const id = openUsefulId;
    const itemId = box.dataset.usefulTick;
    const on = box.checked;
    keepThroughUndo((s) => setUsefulTick(s, id, itemId, on));
    renderAll();
  });

  const usefulRoot = document.getElementById("useful-root");
  usefulRoot.addEventListener("input", (e) => {
    if (e.target.id !== "useful-search") return;
    usefulQuery = e.target.value;
    renderUsefulResults(usefulRoot, usefulItems(), state, usefulQuery, usefulView());
  });
  usefulRoot.addEventListener("click", (e) => {
    const row = e.target.closest("[data-open-useful]");
    if (row) { openUsefulDrawer(row.dataset.openUseful); return; }
    if (e.target.closest("[data-useful-carry-more]")) {
      usefulAllStarted = !usefulAllStarted;
      renderAll();
      return;
    }
    const areaBtn = e.target.closest("[data-useful-area]");
    if (!areaBtn) return;
    usefulArea = areaBtn.dataset.usefulArea;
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
    const { done, total } = getUsefulProgress(item, state);
    // The next step takes this box's place, so offer a way back.
    mutateState(`tick on ${item.name}`, (s) => setUsefulTick(s, id, itemId, true, { bump: false }), {
      toast: done + 1 === total ? `All of ${item.name} ticked. Nice work.` : `Ticked: ${item.name}`,
    });
    if (document.activeElement === document.body) usefulRoot.querySelector("#useful-chips .chip.active")?.focus({ preventScroll: true });
  });

  document.getElementById("drawer-body").addEventListener("click", (e) => {
    if (openInterestId) {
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
    if (!openHobbyId) return;
    if (e.target.closest("[data-open-location-modal]")) { openLocationModal(); return; }
    const nearbyBtn = e.target.closest("[data-find-nearby]");
    if (nearbyBtn) { runNearbyLookup(nearbyBtn.dataset.findNearby, nearbyBtn.dataset.nearbyTarget || "primary"); return; }
    const relInterest = e.target.closest("[data-open-interest]");
    if (relInterest) { openInterestDrawer(relInterest.dataset.openInterest); return; }
    const rateBtn = e.target.closest("[data-rate]");
    if (rateBtn) {
      const val = Number(rateBtn.dataset.rate);
      const id = openHobbyId;
      const next = state.ratings[id] === val ? 0 : val;
      mutateState(`Rate hobby ${val}/5`, (s) => { s.ratings[id] = next; }, { allowUndo: false });
      return;
    }
    const relBtn = e.target.closest("[data-open-related]");
    if (relBtn) { openDrawer(relBtn.dataset.openRelated); return; }
    const tagBtn = e.target.closest("[data-filter-tag]");
    if (tagBtn) {
      filters = createDefaultFilters();
      filters.tag = tagBtn.dataset.filterTag;
      exploreLimit = EXPLORE_PAGE_SIZE;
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
    if (e.target.open) interestOpenGroups.add(group);
    else interestOpenGroups.delete(group);
  }, true);

  document.getElementById("drawer-body").addEventListener("input", (e) => {
    const text = e.target.value;
    if (e.target.id === "drawer-note-input" && openHobbyId) {
      const id = openHobbyId;
      keepThroughUndo((s) => { s.notes[id] = text; });
    }
    if (e.target.id === "useful-note-input" && openUsefulId) {
      const id = openUsefulId;
      keepThroughUndo((s) => { s.notes[id] = text; });
    }
    if (e.target.id === "int-note-input" && openInterestId) {
      const id = openInterestId;
      keepThroughUndo((s) => { s.interests.notes[id] = text; });
    }
  });

  document.getElementById("drawer-footer").addEventListener("click", (e) => {
    if (openInterestId) {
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
    if (openUsefulId) {
      if (btn?.dataset.drawerAction === "star") toggleSaved(openUsefulId);
      return;
    }
    if (!btn || !openHobbyId) return;
    // On phones the menu closes over this button, so hand focus to its toggle first.
    if (btn.closest("#drawer-footer-menu.open")) document.querySelector("[data-drawer-more-toggle]")?.focus({ preventScroll: true });
    setDrawerFooterMenuOpen(false);
    const act = btn.dataset.drawerAction;
    if (act === "active") toggleActive(openHobbyId);
    if (act === "star") toggleSaved(openHobbyId);
    if (act === "tried") toggleListMember("tried", openHobbyId, "Marked tried", "Unmarked tried");
    if (act === "compare") toggleCompare(openHobbyId);
    if (act === "dismiss") dismissHobby(openHobbyId);
  });

  document.getElementById("quiz-root").addEventListener("click", (e) => {
    const single = e.target.closest("[data-quiz-single]");
    if (single) {
      quizDraft[single.dataset.quizSingle] = single.dataset.val;
      const step = quizUi.stepIndex || 0;
      const next = nextQuizStep(step, quizDraft);
      if (next === null) { saveQuiz(); quizUi = { phase: "results", stepIndex: step }; }
      else quizUi = { phase: "step", stepIndex: next };
      renderAll(); focusQuizHeading(); scrollToTop(); return;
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
      quizUi = { phase: "step", stepIndex: Math.max(0, Math.min(QUIZ_STEPS.length - 1, Number(gotoStep.dataset.quizGotoStep) || 0)) };
      renderAll(); focusQuizHeading(); scrollToTop(); return;
    }
    const mood = e.target.closest("[data-quiz-mood]");
    if (mood) {
      const kind = mood.dataset.quizMood;
      const saved = state.miniQuiz?.[kind];
      quizUi = kind === "fun" ? { phase: "step", stepIndex: 0 }
        : { phase: "mini", kind, stepIndex: saved ? MINI_QUIZZES[kind].steps.length : 0, answers: cleanMiniAnswers(kind, saved) };
      renderAll(); focusQuizHeading(); return;
    }
    const answer = e.target.closest("[data-mini-answer]");
    if (answer) {
      const { miniAnswer: field, val } = answer.dataset;
      const step = MINI_QUIZZES[quizUi.kind].steps[quizUi.stepIndex];
      if (step.type === "multi") {
        const list = new Set(quizUi.answers[field] || []);
        if (list.has(val)) list.delete(val); else list.add(val);
        quizUi.answers[field] = [...list];
        renderAll(); return;
      }
      quizUi.answers[field] = val;
      quizUi = { ...quizUi, stepIndex: quizUi.stepIndex + 1 };
      rememberMiniQuiz();
      renderAll(); focusQuizHeading(); return;
    }
    const miniGo = e.target.closest("[data-mini-go]");
    if (miniGo) {
      const stepIndex = Number(miniGo.dataset.miniGo);
      // Once changed, the answers no longer match the link they came from.
      const fromLink = Boolean(quizUi.shared || quizUi.fromLink);
      const linkAnswers = quizUi.shared ? JSON.stringify(quizUi.answers) : quizUi.linkAnswers;
      quizUi = stepIndex < 0 ? { phase: "mood", stepIndex: 0 } : { phase: "mini", kind: quizUi.kind, answers: quizUi.answers, stepIndex, fromLink, linkAnswers };
      if (stepIndex >= 0) rememberMiniQuiz();
      renderAll(); focusQuizHeading(); scrollToTop(); return;
    }
    const miniAll = e.target.closest("[data-mini-all]");
    if (miniAll) { usefulArea = ""; switchView(miniAll.dataset.miniAll === "useful" ? "useful" : "interests"); return; }
    const miniSkill = e.target.closest("[data-open-useful]");
    if (miniSkill) { openUsefulDrawer(miniSkill.dataset.openUseful); return; }
    const miniTopic = e.target.closest("[data-open-interest]");
    if (miniTopic) { openInterestDrawer(miniTopic.dataset.openInterest); return; }
    const copyBtn = e.target.closest("[data-quiz-copy-link]");
    if (copyBtn) { copyQuizLink(copyBtn.dataset.quizCopyLink); return; }
    if (e.target.closest("[data-quiz-adopt]")) { adoptSharedQuiz(); return; }
    if (e.target.closest("[data-quiz-prev]")) {
      const prev = prevQuizStep(quizUi.stepIndex || 0, quizDraft);
      quizUi = prev < 0 ? { phase: "mood", stepIndex: 0 } : { phase: "step", stepIndex: prev };
      renderAll(); focusQuizHeading(); return;
    }
    if (e.target.closest("[data-quiz-next]")) {
      const next = nextQuizStep(quizUi.stepIndex || 0, quizDraft);
      if (next === null) {
        saveQuiz();
        quizUi = { phase: "results", stepIndex: next - 1 };
      } else quizUi = { phase: "step", stepIndex: next };
      renderAll(); focusQuizHeading(); scrollToTop(); return;
    }
    if (e.target.closest("[data-quiz-show-results]")) {
      if (countAnsweredQuizSteps(quizDraft) === 0) {
        showToast("Answer at least one question to see matches");
        return;
      }
      saveQuiz();
      quizUi = { phase: "results", stepIndex: quizUi.stepIndex || 0 };
      renderAll(); focusQuizHeading(); scrollToTop(); return;
    }
    if (e.target.closest("[data-quiz-retake]")) { quizDraft = {}; quizUi = { phase: "mood", stepIndex: 0 }; renderAll(); focusQuizHeading(); scrollToTop(); return; }
    const starBtn = e.target.closest("[data-quiz-star]");
    if (starBtn) { toggleSaved(starBtn.dataset.quizStar); return; }
    const rejReasonBtn = e.target.closest("[data-quiz-reject-reason]");
    if (rejReasonBtn) { rejectQuizHobby(rejReasonBtn.dataset.hobbyId, rejReasonBtn.dataset.quizRejectReason); return; }
    if (e.target.closest("[data-quiz-reject-cancel]")) {
      const id = quizUi.rejectingId;
      quizUi = { ...quizUi, rejectingId: null };
      renderAll();
      document.querySelector(`#quiz-root [data-quiz-dismiss="${id}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (e.target.closest("[data-quiz-reset-feedback]")) { mutateState("Reset quiz feedback", (s) => { s.quizRejections = {}; }, { toast: "Cleared quiz feedback" }); return; }
    const disBtn = e.target.closest("[data-quiz-dismiss]");
    if (disBtn) { const targetId = disBtn.dataset.quizDismiss; quizUi = { ...quizUi, rejectingId: quizUi.rejectingId === targetId ? null : targetId }; renderAll(); return; }
    const cmpTop = e.target.closest("[data-quiz-compare-top]");
    if (cmpTop) {
      const ids = (cmpTop.dataset.topIds || "").split(",").filter(Boolean).slice(0, 4);
      if (ids.length) { mutateState("Compare top quiz matches", (s) => { s.compare = ids; }, { allowUndo: false }); openCompareModal(); }
      return;
    }
    if (e.target.closest("[data-quiz-apply]")) {
      if (!saveQuiz()) {
        showToast("Answer at least one question to apply a match profile");
        return;
      }
      filters = createDefaultFilters(); filters.sort = "match";
      showToast("Match profile applied"); switchView("explore"); return;
    }
    if (e.target.closest("[data-quiz-clear]")) {
      keepThroughUndo((s) => { s.quiz = null; }); quizDraft = getQuizDraft(state); quizUi = { phase: "mood", stepIndex: 0 };
      if (filters.sort === "match") filters.sort = "recommended";
      showToast("Cleared match profile"); renderAll(); focusQuizHeading(); return;
    }
    if (e.target.closest("[data-open-picker]")) { openPickerModal(); return; }
    const openH = e.target.closest("[data-open-hobby]");
    if (openH) openDrawer(openH.dataset.openHobby);
  });

  document.getElementById("drawer-body").addEventListener("change", (e) => {
    const radius = e.target.closest("#nearby-radius");
    const unit = e.target.closest("#nearby-unit");
    if (!radius && !unit) return;
    const hobbyId = openHobbyId;
    const searchedPrimary = nearbyState?.hobbyId === hobbyId && nearbyState.primary?.status === "done";
    const searchedSupplies = nearbyState?.hobbyId === hobbyId && nearbyState.supplies?.status === "done";
    if (radius) {
      const km = Number(radius.value);
      if (![10, 25, 50].includes(km)) return;
      nearbyState = null;
      mutateState("Set search radius", (s) => { s.nearbyRadiusKm = km; }, { allowUndo: false });
      if (searchedPrimary && hobbyId) runNearbyLookup(hobbyId, "primary");
      if (searchedSupplies && hobbyId) runNearbyLookup(hobbyId, "supplies");
    } else {
      mutateState("Set distance units", (s) => { s.distanceUnit = unit.value === "mi" ? "mi" : "km"; }, { allowUndo: false });
    }
  });
  document.getElementById("bench-root").addEventListener("change", (e) => {
    if (e.target.id === "bench-session-filter") { benchSessionFilter = e.target.value; renderAll(); }
  });

  const homeRoot = document.getElementById("home-root");
  homeRoot.addEventListener("input", (e) => {
    if (e.target.id === "home-search") setHomeQuery(e.target.value);
  });
  // Enter goes to the first result; Escape clears the search from anywhere in it.
  homeRoot.addEventListener("keydown", (e) => {
    const field = homeRoot.querySelector("#home-search");
    if (e.key === "Enter" && e.target === field) {
      e.preventDefault();
      homeRoot.querySelector("#home-main .home-row, #home-main [data-home-try]")?.focus();
    } else if (e.key === "Escape" && homeQuery && !openHobbyId && !openInterestId && !openUsefulId) {
      e.preventDefault();
      setHomeQuery("");
      field.focus();
    }
  });
  homeRoot.addEventListener("click", (e) => {
    const go = e.target.closest("[data-home-go]");
    if (go) { openView(go.dataset.homeGo); return; }
    const all = e.target.closest("[data-home-all]");
    if (all) { openSearchedSection(all.dataset.homeAll, all.dataset.homeQuery, all.dataset.homePreset); return; }
    const more = e.target.closest("[data-home-kind]");
    if (more) {
      // Curious, with one of that kind already chosen.
      interestFilters = { ...createInterestFilters(), layout: interestFilters.layout, sort: interestFilters.sort };
      if (interestsData) chooseForFreeTime(document.getElementById("interests-root"), more.dataset.homeKind);
      openView("interests");
      return;
    }
    const example = e.target.closest("[data-home-try]");
    if (example) {
      setHomeQuery(example.dataset.homeTry);
      homeRoot.querySelector("#home-search").focus();
      return;
    }
    const time = e.target.closest("[data-home-time]");
    if (time) {
      homeTime = time.dataset.homeTime;
      homeOffset = 0;
      renderAll();
      announceHomeIdeas();
      return;
    }
    const tried = e.target.closest("[data-weekly-done]");
    if (tried) {
      const hobbyId = tried.dataset.weeklyDone;
      mutateState(`note that you did ${getSavedName(hobbyId)}`, (s) => {
        s.sessions.unshift({ id: `sess-${Date.now()}`, hobbyId, date: todayIso(), minutes: 10, rating: 0, note: "" });
        if (!s.tried.includes(hobbyId)) s.tried.push(hobbyId);
      }, { toast: `Noted: you did ${getSavedName(hobbyId)}` });
      return;
    }
    const skipped = e.target.closest("[data-weekly-skip]");
    if (skipped) { dismissHobby(skipped.dataset.weeklySkip); return; }
    if (e.target.closest("[data-weekly-remind]")) { downloadReminder(); return; }
    if (e.target.closest("[data-home-shuffle]")) {
      homeOffset += 1;
      renderAll();
      announceHomeIdeas();
      return;
    }
    const pickLink = e.target.closest("[data-int-pick-link]");
    if (pickLink) { notePickOpened(pickLink.dataset.pickUrl); return; }
    const hobby = e.target.closest("[data-open-hobby]");
    if (hobby) { openDrawer(hobby.dataset.openHobby); return; }
    const skill = e.target.closest("[data-open-useful]");
    if (skill) { openUsefulDrawer(skill.dataset.openUseful); return; }
    const topic = e.target.closest("[data-int-open]");
    if (topic) openInterestDrawer(topic.dataset.intOpen);
  });

  document.getElementById("bench-root").addEventListener("click", (e) => {
    const go = e.target.closest("[data-bench-go]");
    if (go) {
      const to = go.dataset.benchGo;
      if (to === "picker") openPickerModal("surprise");
      else if (to === "queue") openQueue();
      else openView(to);
      return;
    }
    if (e.target.closest("[data-share-list]")) { shareMyList(); return; }
    const listAdd = e.target.closest("[data-list-add]");
    if (listAdd) { addFromSharedList([listAdd.dataset.listAdd]); return; }
    if (e.target.closest("[data-list-add-all]")) { addFromSharedList(sharedIds || []); return; }
    if (e.target.closest("[data-list-close]")) { sharedIds = null; renderAll(); focusViewHeading(); return; }
    const pickLink = e.target.closest("[data-int-pick-link]");
    if (pickLink) { notePickOpened(pickLink.dataset.pickUrl); return; }
    const pickDone = e.target.closest("[data-int-pick-done]");
    if (pickDone) {
      togglePickDone(pickDone.dataset.pickUrl);
      // With the last one gone, its whole section goes too.
      if (document.activeElement === document.body) focusViewHeading();
      return;
    }
    const topic = e.target.closest("[data-int-open]");
    if (topic) { openInterestDrawer(topic.dataset.intOpen); return; }
    const skill = e.target.closest("[data-open-useful]");
    if (skill) { openUsefulDrawer(skill.dataset.openUseful); return; }
    const logBtn = e.target.closest("[data-open-log]");
    if (logBtn) { e.stopPropagation(); openLogSessionModal(logBtn.dataset.openLog, 15); return; }
    const editSess = e.target.closest("[data-edit-session]");
    if (editSess) {
      const sess = state.sessions.find((x) => x.id === editSess.dataset.editSession);
      if (sess) openLogSessionModal(sess.hobbyId, sess.minutes, sess);
      return;
    }
    const delSess = e.target.closest("[data-delete-session]");
    if (delSess) { mutateState("Delete session", (s) => { s.sessions = s.sessions.filter((x) => x.id !== delSess.dataset.deleteSession); }, { toast: "Removed" }); return; }
    if (e.target.closest("[data-open-picker]")) { openPickerModal("bench"); return; }
    const openH = e.target.closest("[data-open-hobby]");
    if (openH) openDrawer(openH.dataset.openHobby);
  });

  document.getElementById("bench-root").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("button, a, input, select")) return;
    if (e.target.closest("[data-open-picker]")) { openPickerModal("bench"); return; }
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
        renderInterestsResults(intRoot, interestsData, interestFilters, state);
      }
    });
    intRoot.addEventListener("change", (e) => {
      if (!interestsData) return;
      if (e.target.id === "int-status") interestFilters.status = e.target.value;
      else if (e.target.id === "int-tone") interestFilters.tone = e.target.value;
      else if (e.target.id === "int-format") interestFilters.format = e.target.value;
      else if (e.target.id === "int-sort") interestFilters.sort = e.target.value;
      else return;
      rerenderInterests(intRoot);
    });
    intRoot.addEventListener("click", (e) => {
      if (!interestsData) return;
      if (e.target.closest("[data-int-filters-toggle]")) {
        interestsFiltersOpen = !interestsFiltersOpen;
        rerenderInterests(intRoot);
        return;
      }
      const pickLink = e.target.closest("[data-int-pick-link]");
      if (pickLink) { notePickOpened(pickLink.dataset.pickUrl); return; }
      const kindBtn = e.target.closest("[data-int-kind]");
      if (kindBtn) { chooseForFreeTime(intRoot, kindBtn.dataset.intKind); return; }
      if (e.target.closest("[data-int-another]")) { chooseForFreeTime(intRoot, interestChoice?.kind || "any"); return; }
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
        const link = state.interests.savedLinks.find((l) => l.id === doneLinkBtn.dataset.intLinkDone);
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
      if (statusTab) { interestFilters.status = statusTab.dataset.intStatusTab; rerenderInterests(intRoot); return; }
      const layoutBtn = e.target.closest("[data-int-layout]");
      if (layoutBtn) { interestFilters.layout = layoutBtn.dataset.intLayout === "grid" ? "grid" : "list"; rerenderInterests(intRoot); return; }
      const statusBtn = e.target.closest("[data-int-status]");
      if (statusBtn) { e.stopPropagation(); setInterestStatus(statusBtn.dataset.intId, statusBtn.dataset.intStatus); return; }
      const themeBtn = e.target.closest("[data-int-theme]");
      if (themeBtn) { const nextTheme = themeBtn.dataset.intTheme; interestFilters.theme = interestFilters.theme === nextTheme && nextTheme !== "all" ? "all" : nextTheme; interestChoice = null; renderAll(); return; }
      if (e.target.closest("[data-int-reset]")) { interestFilters = createInterestFilters(); renderAll(); return; }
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

  document.getElementById("log-form").addEventListener("click", (e) => {
    const star = e.target.closest("[data-log-rate]");
    if (!star) return;
    const value = Number(star.dataset.logRate);
    setLogRating(Number(document.getElementById("log-rating").value) === value ? 0 : value);
  });
  document.getElementById("log-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const editId = document.getElementById("log-edit-id").value.trim();
    const hobbyId = document.getElementById("log-hobby-id").value;
    const minutes = Math.max(1, Number(document.getElementById("log-minutes").value) || 10);
    const date = document.getElementById("log-date").value || todayIso();
    const rating = Number(document.getElementById("log-rating").value) || 0;
    const note = document.getElementById("log-note").value.trim();
    const h = getHobbyById(hobbyId);

    if (editId) {
      mutateState(`Edit session for ${h ? h.name : hobbyId}`, (s) => {
        const idx = s.sessions.findIndex((x) => x.id === editId);
        if (idx >= 0) s.sessions[idx] = { ...s.sessions[idx], date, minutes, rating, note };
        if (rating > 0) s.ratings[hobbyId] = rating;
      }, { toast: "Updated" });
    } else {
      mutateState(`note that you did ${h ? h.name : hobbyId}`, (s) => {
        s.sessions.unshift({ id: `sess-${Date.now()}`, hobbyId, date, minutes, rating, note });
        if (!s.tried.includes(hobbyId)) s.tried.push(hobbyId);
        if (rating > 0) s.ratings[hobbyId] = rating;
      }, { toast: `Noted: you did ${h ? h.name : hobbyId}` });
    }
    document.getElementById("log-edit-id").value = "";
    document.getElementById("log-modal").close();
  });

  document.getElementById("dismissed-search").addEventListener("input", openDismissedModal);
  document.getElementById("dismissed-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-restore-id]");
    if (!btn) return;
    const list = e.currentTarget;
    const at = [...list.querySelectorAll("[data-restore-id]")].indexOf(btn);
    dismissHobby(btn.dataset.restoreId);
    openDismissedModal();
    const left = list.querySelectorAll("[data-restore-id]");
    (left[Math.min(at, left.length - 1)] || document.getElementById("dismissed-search"))?.focus({ preventScroll: true });
  });
  document.getElementById("restore-all-btn").addEventListener("click", () => {
    mutateState("Restore all dismissed", (s) => { s.dismissed = []; }, { toast: "Restored all dismissed hobbies" });
    document.getElementById("dismissed-modal").close();
  });

  document.getElementById("export-json-btn").addEventListener("click", () => { downloadTextFile(`otium-backup-${todayIso()}.json`, JSON.stringify(state, null, 2)); showToast("Downloaded JSON backup"); });
  document.getElementById("import-file-btn")?.addEventListener("click", () => { document.getElementById("import-file-input")?.click(); });
  document.getElementById("import-file-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      showToast("That file is too large (max 5 MB) — nothing changed");
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      if (!isBackup(parsed)) throw new Error("not a backup");
      undoStack.push("Import backup file", state);
      state = sanitizeState(parsed);
      const saved = persistState(); applyTheme(); quizDraft = getQuizDraft(state); quizUi = { phase: state.quiz ? "results" : "mood", stepIndex: 0 }; renderAll();
      document.getElementById("io-modal").close();
      if (saved) showToast(`Imported ${file.name}`, () => performUndo());
    } catch { showToast("That file is not a Otium backup — nothing changed"); }
  });
  document.getElementById("import-apply-btn").addEventListener("click", () => {
    try {
      const parsed = JSON.parse(document.getElementById("io-textarea").value);
      if (!isBackup(parsed)) throw new Error("not a backup");
      undoStack.push("Import state", state);
      state = sanitizeState(parsed);
      const saved = persistState(); applyTheme(); quizDraft = getQuizDraft(state); quizUi = { phase: state.quiz ? "results" : "mood", stepIndex: 0 }; renderAll();
      document.getElementById("io-modal").close();
      if (saved) showToast("Backup imported", () => performUndo());
    } catch { showToast("That is not a Otium backup — nothing changed"); }
  });
  document.getElementById("reset-state-btn").addEventListener("click", () => {
    if (!window.confirm("Reset all saved hobbies, notes, ratings and sessions? Download a backup first if you want to keep them.")) return;
    undoStack.push("Reset all state", state);
    state = createDefaultState(); filters = createDefaultFilters(); quizDraft = getQuizDraft(state); quizUi = { phase: "mood", stepIndex: 0 }; benchSessionFilter = "all";
    nearbyCache.clear(); nearbyState = null;
    const saved = persistState(); applyTheme(); renderAll();
    document.getElementById("io-modal").close();
    if (saved) showToast("All local data reset", () => performUndo());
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
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    // A toast shown inside a pop-up moves back out so it survives the close.
    dlg.addEventListener("close", () => {
      for (const id of ["toast", "toast-announce"]) {
        const el = document.getElementById(id);
        if (dlg.contains(el)) document.body.appendChild(el);
      }
      restoreLostFocus(dialogReturnKey);
      dialogReturnKey = null;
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
      if (openHobbyId || openInterestId || openUsefulId) { closeDrawer(); return; }
      if (document.getElementById("filter-rail")?.classList.contains("mobile-open")) { setFilterDrawerOpen(false); return; }
      if (!document.getElementById("more-menu")?.classList.contains("hidden")) {
        setMoreMenuOpen(false);
        document.getElementById("more-menu-btn").focus();
        return;
      }
    }
    if (e.key === "Tab" && !anyModalOpen) { trapPanelFocus(e); return; }
    if (inInput || anyModalOpen) return;
    if (activeView === "quiz" && !openHobbyId && !openInterestId && !openUsefulId && handleQuizKey(e)) return;
    if (e.key === "?" && state.singleKeys) { e.preventDefault(); document.getElementById("shortcuts-modal").showModal(); return; }
    if (e.key === "/" && state.singleKeys && !openHobbyId && !openInterestId && !openUsefulId) {
      e.preventDefault();
      if (activeView === "home") { document.getElementById("home-root").querySelector("#home-search")?.focus(); return; }
      if (activeView === "useful") { document.getElementById("useful-root").querySelector("#useful-search")?.focus(); return; }
      if (activeView === "interests") { document.getElementById("int-search")?.focus(); return; }
      if (activeView !== "explore") switchView("explore");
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
  if (!window.history.state) window.history.replaceState({ view: activeView }, "");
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
  if (activeView === "home") renderHome();
  ensureInterestsLoaded();
  // What the first screen needs is asked for together. All but the hobbies are optional extras.
  const optional = (inlined, url) => loadData(inlined, url).catch(() => null);
  const [hobbies, own, useful] = await Promise.all([
    loadData(window.__HOBBY_DATA__, "./data/hobbies.json").catch(() => null),
    optional(window.__OWN_ITEMS__, "./data/own_items.json"),
    optional(window.__USEFUL_DATA__, "./data/useful.json"),
  ]);
  if (hobbies) {
    baseHobbies = hobbies;
    // Ids this version does not have are dropped from the address too.
    if (sharedIds) sharedIds = sharedIds.filter((id) => hobbies.some((h) => h.id === id));
  } else {
    const err = document.getElementById("error-banner");
    err.textContent = "Could not load data/hobbies.json. Serve this folder via a local HTTP server (e.g., python3 -m http.server 8000).";
    err.classList.remove("hidden");
  }
  if (own) ownItems = own;
  if (useful) usefulData = useful;
  usefulOnly = new Set(usefulData.only || []);
  if (!Object.hasOwn(usefulData.areas || {}, usefulArea)) usefulArea = "";
  dataReady = true;
  showActivePanel();
  renderAll();
  // Something typed while loading has its results now.
  if (activeView === "home" && homeQuery) announceHomeSearch();
  // The shopping list and pairing ideas are only on inner pages, so they wait for the first screen.
  Promise.all([
    optional(window.__SHOPPING_DATA__, "./data/shopping.json"),
    optional(window.__PAIRS_DATA__, "./data/pairs.json"),
  ]).then(([shopping, pairs]) => {
    if (shopping) shoppingData = shopping;
    if (pairs) pairsData = pairs;
    if (activeView === "bench" || openHobbyId) renderAll();
  });
  // A shared link gets no extra entry, so Back still leaves the site.
  if (initialUrlCtx.hobbyId) openDrawer(initialUrlCtx.hobbyId, { push: false });
  else if (initialUrlCtx.usefulId) openUsefulDrawer(initialUrlCtx.usefulId, { push: false });
  else if (initialUrlCtx.interestId) ensureInterestsLoaded().then(() => openInterestDrawer(initialUrlCtx.interestId, { push: false }));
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
