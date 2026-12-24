// My Bench, including a list shared by a friend.

import { showToast, shareLink } from "../utils.js";
import { MAX_SHARED_HOBBIES } from "../state.js";
import { renderAll } from "./render.js";
import { openPickerModal } from "./picker.js";
import { openView, openQueue, openDrawer, openUsefulDrawer, openInterestDrawer } from "./navigation.js";
import { app } from "./context.js";
import { mutateState } from "./actions.js";
import { focusViewHeading } from "./chrome.js";
import { notePickOpened, togglePickDone } from "./interest-events.js";
import { openLogSessionModal } from "./session-dialogs.js";

// The hobbies a friend's link names that this version of the app has.
export function sharedHobbies() {
  const byId = new Map(app.baseHobbies.map((h) => [h.id, h]));
  return (app.sharedIds || []).map((id) => byId.get(id)).filter(Boolean);
}

function addFromSharedList(ids) {
  const wanted = sharedHobbies().filter((h) => ids.includes(h.id) && !app.state.shortlisted.includes(h.id));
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
  const byId = new Map(app.baseHobbies.map((h) => [h.id, h]));
  const all = app.state.shortlisted.filter((id) => byId.has(id));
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

export function wireBench() {
  document.getElementById("bench-root").addEventListener("change", (e) => {
    if (e.target.id === "bench-session-filter") { app.benchSessionFilter = e.target.value; renderAll(); }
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
    if (e.target.closest("[data-list-add-all]")) { addFromSharedList(app.sharedIds || []); return; }
    if (e.target.closest("[data-list-close]")) { app.sharedIds = null; renderAll(); focusViewHeading(); return; }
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
      const sess = app.state.sessions.find((x) => x.id === editSess.dataset.editSession);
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
}
