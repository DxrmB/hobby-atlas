import { showToast } from "../utils.js";
import {
  createDefaultFilters, loadState, saveState, UndoStack, applyUrlToFilters, readUrlContext, syncFiltersToUrl,
} from "../state.js";
import { EXPLORE_PAGE_SIZE } from "../views/catalog.js";
import { MINI_QUIZZES, getQuizDraft, decodeQuizShare } from "../views/quiz.js";
import { createInterestFilters } from "../views/interests.js";
import { getUsefulItems } from "../views/useful.js";

// Everything the app's modules share and change. Imported bindings cannot be
// reassigned, so the values live on one object.
export const initialUrlCtx = readUrlContext();
export const app = {
  baseHobbies: [],
  ownItems: [],
  interestsData: null,
  pairsData: {},
  shoppingData: null,
  usefulData: { only: [], checklists: {}, entries: [] },
  usefulOnly: new Set(),
  usefulQuery: "",
  usefulArea: initialUrlCtx.usefulArea,
  usefulAllStarted: false,
  openUsefulId: null,
  interestFilters: createInterestFilters(),
  interestsFiltersOpen: false,
  openInterestId: null,
  // The "free time" suggestion on screen, and the "N more" lists left open in a topic.
  interestChoice: null,
  interestOpenGroups: new Set(),
  state: loadState(),
  filters: applyUrlToFilters(createDefaultFilters()),
  activeView: initialUrlCtx.view,
  openHobbyId: null,
  exploreLimit: EXPLORE_PAGE_SIZE,
  showWholeCatalog: false,
  // The order For fun is showing, so saving a hobby does not move it.
  heldOrder: null,
  benchSessionFilter: "all",
  quizDraft: null,
  quizUi: null,
  dialogReturnKey: null,
  nearbyCache: new Map(),
  nearbyState: null,
  // Home: how much time was picked, how often "others" was asked for, and what is showing.
  homeTime: "any",
  homeOffset: 0,
  homeKept: null,
  // Home: what is in the search box.
  homeQuery: "",
  dataReady: false,
  interestsFailed: false,
  // Hobby ids from a friend's "?list=" link while it is being looked at, else null.
  sharedIds: initialUrlCtx.sharedIds.length ? initialUrlCtx.sharedIds : null,
};
app.quizDraft = getQuizDraft(app.state);
app.quizUi = { phase: app.state.quiz ? "results" : "mood", stepIndex: 0, rejectingId: null };
// A shared link opens its own results without touching the saved answers.
const sharedQuiz = decodeQuizShare(initialUrlCtx.answers);
if (sharedQuiz) {
  app.activeView = "quiz";
  app.quizUi = sharedQuiz.kind === "fun"
    ? { phase: "results", stepIndex: 0, shared: sharedQuiz, code: initialUrlCtx.answers }
    : { phase: "mini", kind: sharedQuiz.kind, stepIndex: MINI_QUIZZES[sharedQuiz.kind].steps.length, answers: structuredClone(sharedQuiz.answers), shared: sharedQuiz, code: initialUrlCtx.answers };
}
export const undoStack = new UndoStack();

export function allHobbies() { return [...app.state.custom, ...app.baseHobbies]; }

// Everything offered for discovery: Useful-only hobbies are left out.
export function funHobbies() { return allHobbies().filter((h) => !app.usefulOnly.has(h.id)); }

export function getHobbyById(id) { return allHobbies().find((h) => h.id === id) || null; }

export function usefulItems() { return getUsefulItems(allHobbies(), app.usefulData); }

export function getUsefulItem(id) { return usefulItems().find((it) => it.id === id) || null; }

// A saved thing is a hobby or a Useful skill; both live in the one saved list.
export function getSavedName(id) { return getHobbyById(id)?.name || getUsefulItem(id)?.name || id; }

export function syncUrl() {
  syncFiltersToUrl(app.filters, app.activeView, app.openHobbyId, app.openUsefulId, app.usefulArea, app.openInterestId, app.quizUi.shared ? app.quizUi.code : null, app.sharedIds || []);
}

export function usefulView() { return { areas: app.usefulData.areas, area: app.usefulArea, allStarted: app.usefulAllStarted }; }

// Whether the hobby page holds anything of the user's own for this hobby.
// The note is left out: the Useful page shows it too.
export function hasSavedData(id) {
  return ["active", "tried", "dismissed", "compare"].some((key) => (app.state[key] || []).includes(id))
    || Boolean(app.state.ratings[id])
    || app.state.sessions.some((s) => s.hobbyId === id);
}

export function getInterestById(id) { return app.interestsData?.interests?.find((it) => it.id === id) || null; }

export function persistState() {
  return saveState(app.state, () => {
    showToast("Could not save: storage full — export a JSON backup");
  });
}

// For edits without their own undo step: apply now and carry into older snapshots.
export function keepThroughUndo(mutator) {
  mutator(app.state);
  undoStack.patch(mutator);
  return persistState();
}

export function applyTheme() {
  document.documentElement.dataset.theme = app.state.theme;
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    btn.textContent = app.state.theme === "dark" ? "☀" : "☾";
    btn.title = app.state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
    btn.setAttribute("aria-label", btn.title);
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = app.state.theme === "dark" ? "#14110f" : "#f7f1e5";
}
