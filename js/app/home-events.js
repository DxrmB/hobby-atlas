// Home: search, ideas and the weekly reminder.

import { todayIso, showToast } from "../utils.js";
import { createDefaultFilters } from "../state.js";
import { EXPLORE_PAGE_SIZE } from "../views/catalog.js";
import { weeklyReminderFile, describeHomeSearch, HOME_SEARCH_MIN } from "../views/home.js";
import { createInterestFilters } from "../views/interests.js";
import { findOnHome, renderHome, renderAll } from "./render.js";
import { openView, openDrawer, openUsefulDrawer, openInterestDrawer } from "./navigation.js";
import { app, getSavedName } from "./context.js";
import { mutateState, dismissHobby } from "./actions.js";
import { chooseForFreeTime, notePickOpened } from "./interest-events.js";

let homeAnnounceTimer = 0;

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
export function announceHomeSearch() {
  clearTimeout(homeAnnounceTimer);
  const said = document.getElementById("home-announce");
  if (app.homeQuery.trim().length < HOME_SEARCH_MIN) { said.textContent = ""; return; }
  homeAnnounceTimer = setTimeout(() => { said.textContent = describeHomeSearch(findOnHome()); }, 500);
}

function setHomeQuery(value) {
  app.homeQuery = value;
  renderHome();
  announceHomeSearch();
}

// "See all": the section's own page, searching for the same thing.
// `preset` narrows For fun to what a sentence on Home asked for.
const HOME_PRESETS = { onTheGo: { onTheGo: true }, infinite: { skillCeiling: "infinite" } };

function openSearchedSection(view, query, preset = "") {
  if (view === "explore") {
    app.filters = { ...createDefaultFilters(), query, ...HOME_PRESETS[preset] };
    app.exploreLimit = EXPLORE_PAGE_SIZE;
  }
  if (view === "useful") app.usefulQuery = query;
  if (view === "interests") app.interestFilters = { ...createInterestFilters(), layout: app.interestFilters.layout, sort: app.interestFilters.sort, query };
  openView(view);
}

function announceHomeIdeas() {
  const names = [...document.querySelectorAll("#home-root .home-idea h3")].map((el) => el.textContent);
  document.getElementById("home-announce").textContent = names.length ? `Now showing ${names.join(", ")}` : "Nothing fits that just now";
}

export function wireHome() {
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
    } else if (e.key === "Escape" && app.homeQuery && !app.openHobbyId && !app.openInterestId && !app.openUsefulId) {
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
      app.interestFilters = { ...createInterestFilters(), layout: app.interestFilters.layout, sort: app.interestFilters.sort };
      if (app.interestsData) chooseForFreeTime(document.getElementById("interests-root"), more.dataset.homeKind);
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
      app.homeTime = time.dataset.homeTime;
      app.homeOffset = 0;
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
      app.homeOffset += 1;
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
}
