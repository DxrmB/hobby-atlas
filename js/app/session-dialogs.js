// The session log and the hidden-list pop-up.

import { escapeHtml, todayIso } from "../utils.js";
import { app, allHobbies, getHobbyById } from "./context.js";
import { mutateState, dismissHobby } from "./actions.js";
import { captureFocus } from "./chrome.js";

// Rating a session is optional: nothing is picked unless a star is tapped.
function setLogRating(value) {
  document.getElementById("log-rating").value = value ? String(value) : "";
  document.querySelectorAll("[data-log-rate]").forEach((btn) => {
    const n = Number(btn.dataset.logRate);
    btn.classList.toggle("filled", n <= value);
    btn.setAttribute("aria-pressed", String(n === value));
  });
}

export function openLogSessionModal(hobbyId, presetMinutes = 15, existingSession = null) {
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
  app.dialogReturnKey = captureFocus();
  document.getElementById("log-modal").showModal();
}

export function openDismissedModal() {
  const list = document.getElementById("dismissed-list");
  const search = (document.getElementById("dismissed-search")?.value || "").trim().toLowerCase();
  const items = allHobbies().filter((h) => app.state.dismissed.includes(h.id) && (!search || h.name.toLowerCase().includes(search)));
  list.innerHTML = items.length
    ? items.map((h) => `<div class="session-row"><div><strong>${escapeHtml(h.name)}</strong><span style="color:var(--muted);margin-left:6px;font-size:0.78rem">${escapeHtml(h.domain)}</span></div><button class="btn btn-sm" data-restore-id="${escapeHtml(h.id)}" aria-label="Restore ${escapeHtml(h.name)}">Restore</button></div>`).join("")
    : `<p style="color:var(--muted);margin:8px 0">No hidden hobbies${search ? " matching search" : ""}.</p>`;
  const dlg = document.getElementById("dismissed-modal");
  if (!dlg.open) dlg.showModal();
}

export function wireSessionDialogs() {
  document.getElementById("dismissed-btn").addEventListener("click", openDismissedModal);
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
}
