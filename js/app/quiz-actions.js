// The quiz: its answers, keys and clicks.

import { QUIZ_REJECTION_REASONS, showToast } from "../utils.js";
import { createDefaultFilters, sanitizeQuiz } from "../state.js";
import {
  QUIZ_STEPS, MINI_QUIZZES, nextQuizStep, prevQuizStep, pruneQuiz, getQuizDraft, countAnsweredQuizSteps,
  cleanMiniAnswers, encodeQuizShare,
} from "../views/quiz.js";
import { renderAll } from "./render.js";
import { openPickerModal } from "./picker.js";
import { switchView, openDrawer, openUsefulDrawer, openInterestDrawer } from "./navigation.js";
import { app, getHobbyById, keepThroughUndo } from "./context.js";
import { mutateState, toggleSaved } from "./actions.js";
import { focusQuizHeading, scrollToTop } from "./chrome.js";
import { openCompareModal } from "./compare.js";

// Keep a finished short quiz, so its picks are there next time.
function rememberMiniQuiz() {
  const { kind, answers, stepIndex, shared, fromLink } = app.quizUi;
  // Answers that came from a link never replace saved ones without "Keep as my answers".
  // Once the person changes one, they are their own and are kept as usual.
  const untouched = fromLink && JSON.stringify(answers) === app.quizUi.linkAnswers;
  if (shared || (untouched && app.state.miniQuiz?.[kind]) || stepIndex < MINI_QUIZZES[kind].steps.length) return;
  keepThroughUndo((s) => { s.miniQuiz = { ...s.miniQuiz, [kind]: structuredClone(answers) }; });
}

async function copyQuizLink(kind) {
  const answers = kind === "fun" ? (app.quizUi.shared?.answers || sanitizeQuiz(pruneQuiz(app.quizDraft)) || {}) : app.quizUi.answers;
  const url = `${window.location.href.split(/[?#]/)[0]}?view=quiz&answers=${encodeQuizShare(kind, answers)}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast("Link copied");
  } catch {
    app.quizUi = { ...app.quizUi, link: url };
    renderAll();
    document.querySelector("#quiz-root .quiz-link-box input")?.select();
  }
}

// Turn the answers from a shared link into the saved ones, asking before replacing any.
function adoptSharedQuiz() {
  const { kind, answers } = app.quizUi.shared;
  const existing = kind === "fun" ? app.state.quiz : app.state.miniQuiz?.[kind];
  if (existing && !app.quizUi.confirmAdopt) { app.quizUi = { ...app.quizUi, confirmAdopt: true }; renderAll(); return; }
  keepThroughUndo((s) => {
    if (kind === "fun") s.quiz = structuredClone(answers);
    else s.miniQuiz = { ...s.miniQuiz, [kind]: structuredClone(answers) };
  });
  app.quizDraft = getQuizDraft(app.state);
  app.quizUi = { ...app.quizUi, shared: null, code: null, confirmAdopt: false };
  renderAll();
  focusQuizHeading();
  showToast("Saved as your answers");
}

// Number keys answer the question on screen; Enter and Backspace move on and back.
export function handleQuizKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
  const root = document.getElementById("quiz-root");
  const options = root.querySelectorAll("[data-quiz-single], [data-quiz-multi], [data-mini-answer], [data-quiz-mood]");
  if (!options.length) return false;
  let target = null;
  if (/^[1-9]$/.test(e.key)) target = app.state.singleKeys ? options[Number(e.key) - 1] : null;
  else if (e.key === "Backspace") target = root.querySelector(".quiz-nav-back");
  // Enter on a focused button or link already presses it.
  else if (e.key === "Enter" && !e.target.closest?.("a, button")) target = root.querySelector(".quiz-nav-next");
  if (!target) return false;
  e.preventDefault();
  target.click();
  return true;
}

function rejectQuizHobby(hobbyId, reason) {
  const h = getHobbyById(hobbyId);
  const name = h ? h.name : hobbyId;
  const reasonLabel = QUIZ_REJECTION_REASONS[reason] || "Skipped";
  app.quizUi = { ...app.quizUi, rejectingId: null };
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

function saveQuiz() {
  if (countAnsweredQuizSteps(app.quizDraft) === 0) return false;
  const quiz = sanitizeQuiz(pruneQuiz(structuredClone(app.quizDraft)));
  if (!quiz) return false;
  keepThroughUndo((s) => { s.quiz = quiz; });
  return true;
}

export function wireQuiz() {
  document.getElementById("quiz-banner").addEventListener("click", (e) => {
    if (e.target.closest("[data-start-quiz]")) {
      app.quizDraft = {};
      app.quizUi = { phase: "mood", stepIndex: 0 };
      switchView("quiz");
      return;
    }
    if (e.target.closest("[data-view-quiz-results]")) {
      app.quizDraft = getQuizDraft(app.state);
      app.quizUi = { phase: "results", stepIndex: 0 };
      switchView("quiz");
      return;
    }
    if (e.target.closest("[data-sort-by-match]")) {
      app.filters.sort = "match";
      renderAll();
    }
  });
  document.getElementById("quiz-root").addEventListener("click", (e) => {
    const single = e.target.closest("[data-quiz-single]");
    if (single) {
      app.quizDraft[single.dataset.quizSingle] = single.dataset.val;
      const step = app.quizUi.stepIndex || 0;
      const next = nextQuizStep(step, app.quizDraft);
      if (next === null) { saveQuiz(); app.quizUi = { phase: "results", stepIndex: step }; }
      else app.quizUi = { phase: "step", stepIndex: next };
      renderAll(); focusQuizHeading(); scrollToTop(); return;
    }
    const multi = e.target.closest("[data-quiz-multi]");
    if (multi) {
      const f = multi.dataset.quizMulti, list = new Set(app.quizDraft[f] || []);
      if (list.has(multi.dataset.val)) list.delete(multi.dataset.val); else list.add(multi.dataset.val);
      app.quizDraft[f] = [...list];
      renderAll();
      return;
    }
    const gotoStep = e.target.closest("[data-quiz-goto-step]");
    if (gotoStep) {
      app.quizUi = { phase: "step", stepIndex: Math.max(0, Math.min(QUIZ_STEPS.length - 1, Number(gotoStep.dataset.quizGotoStep) || 0)) };
      renderAll(); focusQuizHeading(); scrollToTop(); return;
    }
    const mood = e.target.closest("[data-quiz-mood]");
    if (mood) {
      const kind = mood.dataset.quizMood;
      const saved = app.state.miniQuiz?.[kind];
      app.quizUi = kind === "fun" ? { phase: "step", stepIndex: 0 }
        : { phase: "mini", kind, stepIndex: saved ? MINI_QUIZZES[kind].steps.length : 0, answers: cleanMiniAnswers(kind, saved) };
      renderAll(); focusQuizHeading(); return;
    }
    const answer = e.target.closest("[data-mini-answer]");
    if (answer) {
      const { miniAnswer: field, val } = answer.dataset;
      const step = MINI_QUIZZES[app.quizUi.kind].steps[app.quizUi.stepIndex];
      if (step.type === "multi") {
        const list = new Set(app.quizUi.answers[field] || []);
        if (list.has(val)) list.delete(val); else list.add(val);
        app.quizUi.answers[field] = [...list];
        renderAll(); return;
      }
      app.quizUi.answers[field] = val;
      app.quizUi = { ...app.quizUi, stepIndex: app.quizUi.stepIndex + 1 };
      rememberMiniQuiz();
      renderAll(); focusQuizHeading(); return;
    }
    const miniGo = e.target.closest("[data-mini-go]");
    if (miniGo) {
      const stepIndex = Number(miniGo.dataset.miniGo);
      // Once changed, the answers no longer match the link they came from.
      const fromLink = Boolean(app.quizUi.shared || app.quizUi.fromLink);
      const linkAnswers = app.quizUi.shared ? JSON.stringify(app.quizUi.answers) : app.quizUi.linkAnswers;
      app.quizUi = stepIndex < 0 ? { phase: "mood", stepIndex: 0 } : { phase: "mini", kind: app.quizUi.kind, answers: app.quizUi.answers, stepIndex, fromLink, linkAnswers };
      if (stepIndex >= 0) rememberMiniQuiz();
      renderAll(); focusQuizHeading(); scrollToTop(); return;
    }
    const miniAll = e.target.closest("[data-mini-all]");
    if (miniAll) { app.usefulArea = ""; switchView(miniAll.dataset.miniAll === "useful" ? "useful" : "interests"); return; }
    const miniSkill = e.target.closest("[data-open-useful]");
    if (miniSkill) { openUsefulDrawer(miniSkill.dataset.openUseful); return; }
    const miniTopic = e.target.closest("[data-open-interest]");
    if (miniTopic) { openInterestDrawer(miniTopic.dataset.openInterest); return; }
    const copyBtn = e.target.closest("[data-quiz-copy-link]");
    if (copyBtn) { copyQuizLink(copyBtn.dataset.quizCopyLink); return; }
    if (e.target.closest("[data-quiz-adopt]")) { adoptSharedQuiz(); return; }
    if (e.target.closest("[data-quiz-prev]")) {
      const prev = prevQuizStep(app.quizUi.stepIndex || 0, app.quizDraft);
      app.quizUi = prev < 0 ? { phase: "mood", stepIndex: 0 } : { phase: "step", stepIndex: prev };
      renderAll(); focusQuizHeading(); return;
    }
    if (e.target.closest("[data-quiz-next]")) {
      const next = nextQuizStep(app.quizUi.stepIndex || 0, app.quizDraft);
      if (next === null) {
        saveQuiz();
        app.quizUi = { phase: "results", stepIndex: next - 1 };
      } else app.quizUi = { phase: "step", stepIndex: next };
      renderAll(); focusQuizHeading(); scrollToTop(); return;
    }
    if (e.target.closest("[data-quiz-show-results]")) {
      if (countAnsweredQuizSteps(app.quizDraft) === 0) {
        showToast("Answer at least one question to see matches");
        return;
      }
      saveQuiz();
      app.quizUi = { phase: "results", stepIndex: app.quizUi.stepIndex || 0 };
      renderAll(); focusQuizHeading(); scrollToTop(); return;
    }
    if (e.target.closest("[data-quiz-retake]")) { app.quizDraft = {}; app.quizUi = { phase: "mood", stepIndex: 0 }; renderAll(); focusQuizHeading(); scrollToTop(); return; }
    const starBtn = e.target.closest("[data-quiz-star]");
    if (starBtn) { toggleSaved(starBtn.dataset.quizStar); return; }
    const rejReasonBtn = e.target.closest("[data-quiz-reject-reason]");
    if (rejReasonBtn) { rejectQuizHobby(rejReasonBtn.dataset.hobbyId, rejReasonBtn.dataset.quizRejectReason); return; }
    if (e.target.closest("[data-quiz-reject-cancel]")) {
      const id = app.quizUi.rejectingId;
      app.quizUi = { ...app.quizUi, rejectingId: null };
      renderAll();
      document.querySelector(`#quiz-root [data-quiz-dismiss="${id}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (e.target.closest("[data-quiz-reset-feedback]")) { mutateState("Reset quiz feedback", (s) => { s.quizRejections = {}; }, { toast: "Cleared quiz feedback" }); return; }
    const disBtn = e.target.closest("[data-quiz-dismiss]");
    if (disBtn) { const targetId = disBtn.dataset.quizDismiss; app.quizUi = { ...app.quizUi, rejectingId: app.quizUi.rejectingId === targetId ? null : targetId }; renderAll(); return; }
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
      app.filters = createDefaultFilters(); app.filters.sort = "match";
      showToast("Match profile applied"); switchView("explore"); return;
    }
    if (e.target.closest("[data-quiz-clear]")) {
      keepThroughUndo((s) => { s.quiz = null; }); app.quizDraft = getQuizDraft(app.state); app.quizUi = { phase: "mood", stepIndex: 0 };
      if (app.filters.sort === "match") app.filters.sort = "recommended";
      showToast("Cleared match profile"); renderAll(); focusQuizHeading(); return;
    }
    if (e.target.closest("[data-open-picker]")) { openPickerModal(); return; }
    const openH = e.target.closest("[data-open-hobby]");
    if (openH) openDrawer(openH.dataset.openHobby);
  });
}
