// Backup export, import and reset.

import { todayIso, showToast, downloadTextFile } from "../utils.js";
import { createDefaultState, createDefaultFilters, sanitizeState, isBackup } from "../state.js";
import { getQuizDraft } from "../views/quiz.js";
import { getInterestState, countKnown } from "../views/interests.js";
import { renderAll } from "./render.js";
import { app, undoStack, persistState, applyTheme } from "./context.js";
import { performUndo } from "./actions.js";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function openIoModal() {
  const sumEl = document.getElementById("io-summary");
  if (sumEl) {
    const is = getInterestState(app.state);
    const totalMins = app.state.sessions.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
    const count = (ids) => (app.interestsData ? countKnown(app.interestsData, ids) : ids.length);
    const parts = [
      `<span><strong class="tabular">${(app.state.active || []).length}</strong> doing</span>`,
      `<span><strong class="tabular">${app.state.shortlisted.length}</strong> saved</span>`,
      `<span><strong class="tabular">${app.state.tried.length}</strong> tried</span>`,
      `<span><strong class="tabular">${app.state.dismissed.length}</strong> hidden</span>`,
      `<span><strong class="tabular">${app.state.sessions.length}</strong> times done (${totalMins}m)</span>`,
      `<span><strong class="tabular">${count([...new Set([...is.following, ...is.curious])])}</strong> saved topics</span>`,
      `<span><strong class="tabular">${is.savedLinks.length}</strong> saved links</span>`,
    ];
    sumEl.innerHTML = parts.join("");
  }
  document.getElementById("io-textarea").value = JSON.stringify(app.state, null, 2);
  document.getElementById("io-modal").showModal();
}

export function wireBackupDialog() {
  document.getElementById("io-btn").addEventListener("click", openIoModal);
  document.getElementById("export-json-btn").addEventListener("click", () => { downloadTextFile(`otium-backup-${todayIso()}.json`, JSON.stringify(app.state, null, 2)); showToast("Downloaded JSON backup"); });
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
      undoStack.push("Import backup file", app.state);
      app.state = sanitizeState(parsed);
      const saved = persistState(); applyTheme(); app.quizDraft = getQuizDraft(app.state); app.quizUi = { phase: app.state.quiz ? "results" : "mood", stepIndex: 0 }; renderAll();
      document.getElementById("io-modal").close();
      if (saved) showToast(`Imported ${file.name}`, () => performUndo());
    } catch { showToast("That file is not a Otium backup — nothing changed"); }
  });
  document.getElementById("import-apply-btn").addEventListener("click", () => {
    try {
      const parsed = JSON.parse(document.getElementById("io-textarea").value);
      if (!isBackup(parsed)) throw new Error("not a backup");
      undoStack.push("Import state", app.state);
      app.state = sanitizeState(parsed);
      const saved = persistState(); applyTheme(); app.quizDraft = getQuizDraft(app.state); app.quizUi = { phase: app.state.quiz ? "results" : "mood", stepIndex: 0 }; renderAll();
      document.getElementById("io-modal").close();
      if (saved) showToast("Backup imported", () => performUndo());
    } catch { showToast("That is not a Otium backup — nothing changed"); }
  });
  document.getElementById("reset-state-btn").addEventListener("click", () => {
    if (!window.confirm("Reset all saved hobbies, notes, ratings and sessions? Download a backup first if you want to keep them.")) return;
    undoStack.push("Reset all state", app.state);
    app.state = createDefaultState(); app.filters = createDefaultFilters(); app.quizDraft = getQuizDraft(app.state); app.quizUi = { phase: "mood", stepIndex: 0 }; app.benchSessionFilter = "all";
    app.nearbyCache.clear(); app.nearbyState = null;
    const saved = persistState(); applyTheme(); renderAll();
    document.getElementById("io-modal").close();
    if (saved) showToast("All local data reset", () => performUndo());
  });
}
