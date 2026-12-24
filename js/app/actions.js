// Changes to the saved state, with their toasts and undo.

import { showToast } from "../utils.js";
import { sanitizeQuiz } from "../state.js";
import { getQuizDraft } from "../views/quiz.js";
import { getInterestState } from "../views/interests.js";
import { renderAll } from "./render.js";
import {
  app, undoStack, getHobbyById, getSavedName, getInterestById, persistState, keepThroughUndo, applyTheme,
} from "./context.js";

export function mutateState(label, mutator, { toast = null, allowUndo = true } = {}) {
  let saved;
  if (allowUndo) {
    undoStack.push(label, app.state);
    mutator(app.state);
    saved = persistState();
  } else {
    saved = keepThroughUndo(mutator);
  }
  renderAll();
  if (toast && saved) showToast(toast, allowUndo ? () => performUndo() : null);
}

// Swaps in another saved copy (undo, another tab). Quiz answers on screen that
// came from the old copy are read again; a quiz being answered is left alone.
export function swapState(next) {
  const sameQuiz = JSON.stringify(sanitizeQuiz(next.quiz)) === JSON.stringify(sanitizeQuiz(app.state.quiz));
  app.state = next;
  if (sameQuiz || app.quizUi.phase === "step") return;
  app.quizDraft = getQuizDraft(app.state);
  if (app.quizUi.phase === "results" && !app.quizUi.shared) app.quizUi = { phase: app.state.quiz ? "results" : "mood", stepIndex: 0 };
}

export function performUndo() {
  const prev = undoStack.pop();
  if (!prev) { showToast("Nothing to undo"); return; }
  swapState(prev.state);
  const saved = persistState();
  applyTheme();
  renderAll();
  if (saved) showToast(`Undid: ${prev.label}`);
}

export function toggleListMember(listKey, hobbyId, labelAdd, labelRemove, addToast = null) {
  const name = getSavedName(hobbyId);
  const exists = app.state[listKey].includes(hobbyId);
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
export function toggleSaved(hobbyId) {
  const name = getSavedName(hobbyId);
  const saved = app.state.shortlisted.includes(hobbyId);
  toggleListMember("shortlisted", hobbyId, "Saved", "Removed from saved:", saved ? null : `Saved "${name}" to My Bench`);
}

export function toggleCompare(hobbyId) {
  const h = getHobbyById(hobbyId);
  if (!h) return;
  const list = app.state.compare || [];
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

export function dismissHobby(hobbyId) {
  const h = getHobbyById(hobbyId);
  const name = h ? h.name : hobbyId;
  const already = app.state.dismissed.includes(hobbyId);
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

export function toggleActive(hobbyId) {
  const name = getHobbyById(hobbyId)?.name || hobbyId;
  const inActive = (app.state.active || []).includes(hobbyId);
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

export function setInterestStatus(interestId, nextStatus) {
  const it = getInterestById(interestId);
  const name = it ? it.name : interestId;
  const cur = getInterestState(app.state);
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

export function toggleTheme() {
  const theme = app.state.theme === "dark" ? "light" : "dark";
  keepThroughUndo((s) => { s.theme = theme; });
  applyTheme();
}
