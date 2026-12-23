import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  createDefaultState, createDefaultFilters, readUrlContext, syncFiltersToUrl,
  parseSharedList, MAX_SHARED_HOBBIES, DEFAULT_VIEW,
} from "../js/state.js";
import {
  HOME_TIMES, homeHobbyPool, homeSkillPool, homePickPool, chooseHomeIdeas, getHomeCarryOn, renderHomeView,
} from "../js/views/home.js";
import { renderBenchView } from "../js/views/bench.js";
import { getUsefulItems, setUsefulTick } from "../js/views/useful.js";
import { splitSafety } from "../js/utils.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const hobbies = read("data/hobbies.json");
const interests = read("data/interests.json");
const usefulItems = getUsefulItems(hobbies, read("data/useful.json"));
const DAY = "2026-12-23";

function withAddress(search, fn) {
  const before = globalThis.window;
  let url = null;
  globalThis.window = {
    location: { protocol: "https:", pathname: "/", search },
    history: { state: null, replaceState: (_s, _t, next) => { url = next; } },
  };
  try {
    return fn(() => url);
  } finally {
    globalThis.window = before;
  }
}
const viewFor = (search) => withAddress(search, () => readUrlContext().view);
const written = (...args) => withAddress("", (url) => { syncFiltersToUrl(createDefaultFilters(), ...args); return url(); });
const html = (render) => { const box = { innerHTML: "" }; render(box); return box.innerHTML; };

function savedState() {
  const state = createDefaultState();
  state.active = ["lichess"];
  state.shortlisted = ["photography"];
  setUsefulTick(state, "sewing", usefulItems.find((x) => x.id === "sewing").checklist[0].id, true);
  state.interests = {
    ...state.interests,
    savedLinks: [{ url: "https://example.org/talk", title: "A <talk>", format: "podcast", interestId: interests.interests[0].id, done: false }],
  };
  return state;
}

test("only a bare address opens the landing view; old links go where they did", () => {
  assert.equal(viewFor(""), DEFAULT_VIEW);
  assert.equal(viewFor("?fbclid=abc&utm_source=x"), DEFAULT_VIEW);
  for (const view of ["home", "explore", "quiz", "useful", "interests", "bench"]) assert.equal(viewFor(`?view=${view}`), view);
  for (const search of ["?q=chess", "?domain=music", "?hobby=lichess", "?useful=sewing", "?interest=astronomy", "?cost=free", "?sort=name", "?view=nonsense"]) {
    assert.equal(viewFor(search), "explore", search);
  }
  assert.equal(viewFor("?list=lichess"), "bench");
  assert.equal(viewFor("?list=%3Cscript%3E"), DEFAULT_VIEW);
});

test("the address written for each view reads back as that view", () => {
  assert.equal(written("home"), "/");
  assert.equal(written("home", "lichess"), "/?view=home&hobby=lichess");
  assert.equal(written("explore"), "/?view=explore");
  assert.equal(written("explore", "lichess"), "/?hobby=lichess");
  assert.equal(written("bench", null, null, "", null, null, ["lichess", "photography"]), "/?view=bench&list=lichess,photography");
  assert.equal(written("useful", null, null, "", null, null, ["lichess"]), "/?view=useful", "a shared list stays on My Bench");
  const withSearch = withAddress("", (url) => { syncFiltersToUrl({ ...createDefaultFilters(), query: "chess" }, "home"); return url(); });
  assert.equal(withSearch, "/", "filters belong to For fun");
  for (const view of ["home", "explore", "bench", "quiz"]) assert.equal(viewFor(written(view).slice(1)), view);
});

test("ids from a shared link are validated, de-duplicated and capped", () => {
  assert.deepEqual(parseSharedList(null), []);
  assert.deepEqual(parseSharedList("lichess, photography ,lichess"), ["lichess", "photography"]);
  assert.deepEqual(parseSharedList("__proto__,constructor,<img>,a b,UPPER,../x,,lichess"), ["lichess"]);
  assert.equal(parseSharedList(hobbies.slice(0, 80).map((h) => h.id).join(",")).length, MAX_SHARED_HOBBIES);
  // Every real hobby survives the check, including the longest ones together.
  for (const h of hobbies) assert.deepEqual(parseSharedList(h.id), [h.id]);
  const longest = hobbies.map((h) => h.id).sort((a, b) => b.length - a.length).slice(0, MAX_SHARED_HOBBIES);
  assert.deepEqual(parseSharedList(longest.join(",")), longest);
});

test("suggestions are gentle to start and fit every amount of time", () => {
  const state = createDefaultState();
  for (const { id } of HOME_TIMES) {
    const pool = homeHobbyPool(hobbies, state, id);
    assert.ok(pool.length >= 3, `too few hobbies for ${id}`);
    for (const h of pool) {
      assert.ok(h.cost === "free" && h.learningCurve === "easy" && !h.location?.required && !h.needsCar && !h.ageLegal, h.id);
      assert.ok(!splitSafety(h.summary).note, `${h.id} carries a safety warning`);
    }
    const topics = homePickPool(interests, state, id);
    assert.ok(topics.length >= 3, `too few topics for ${id}`);
    for (const pick of topics.flatMap((t) => t.picks)) {
      assert.ok(!pick.hub && !/wikipedia\.org|reddit\.com/.test(pick.url), pick.url);
    }
  }
  assert.ok(homeSkillPool(usefulItems, state).length >= 3);
  const used = savedState();
  assert.ok(!homeHobbyPool(hobbies, used).some((h) => h.id === "lichess" || h.id === "photography"));
  assert.ok(!homeSkillPool(usefulItems, used).some((x) => x.id === "sewing"));
});

test("ideas hold still for the day and change when asked", () => {
  const state = createDefaultState();
  const args = { hobbies, usefulItems, interests, state, day: DAY };
  const first = chooseHomeIdeas(args);
  assert.ok(first.hobby && first.skill && first.pick);
  const ids = (x) => [x.hobby?.id, x.skill?.id, x.pick?.url];
  assert.deepEqual(ids(chooseHomeIdeas(args)), ids(first));
  assert.notDeepEqual(ids(chooseHomeIdeas({ ...args, offset: 1 })), ids(first));

  state.shortlisted = [first.hobby.id];
  state.interests = { ...state.interests, opened: [first.pick.url] };
  assert.deepEqual(ids(chooseHomeIdeas({ ...args, kept: first.kept })), ids(first), "using an idea does not swap it");
  state.dismissed = [first.hobby.id];
  assert.notEqual(chooseHomeIdeas({ ...args, kept: first.kept }).hobby.id, first.hobby.id);

  const days = Array.from({ length: 14 }, (_, i) => chooseHomeIdeas({ ...args, state: createDefaultState(), day: `2027-01-${i + 1}` }).hobby.id);
  assert.ok(new Set(days).size > 4, days.join());
});

test("Home shows the doors, and Carry on only when there is something", () => {
  const empty = createDefaultState();
  const ideas = chooseHomeIdeas({ hobbies, usefulItems, interests, state: empty, day: DAY });
  const first = html((box) => renderHomeView(box, { state: empty, hobbies, usefulItems, interests, ideas }));
  for (const go of ["explore", "useful", "interests", "quiz"]) assert.ok(first.includes(`data-home-go="${go}"`), go);
  assert.ok(!first.includes("Carry on"));
  assert.equal(getHomeCarryOn({ hobbies, usefulItems, state: empty }).total, 0);

  const state = savedState();
  assert.equal(getHomeCarryOn({ hobbies, usefulItems, state }).total, 4);
  const back = html((box) => renderHomeView(box, { state, hobbies, usefulItems, interests, ideas }));
  assert.ok(back.includes("Carry on"));
  assert.ok(back.includes(`data-open-hobby="lichess"`) && back.includes(`data-open-useful="sewing"`));
  assert.ok(back.includes("A &lt;talk&gt;") && !back.includes("A <talk>"));
});

test("Home draws its doors before any data has arrived", () => {
  const out = html((box) => renderHomeView(box, { state: createDefaultState(), loading: { data: true, interests: true } }));
  assert.ok(out.includes(`data-home-go="explore"`) && out.includes("Finding some ideas"));
  assert.ok(!out.includes("data-home-shuffle"));
});

test("an empty Bench is one start card; a used one hides empty sections", () => {
  const empty = html((box) => renderBenchView(box, hobbies, createDefaultState(), "all", interests, null, new Set(), { usefulItems }));
  assert.ok(empty.includes("Nothing saved yet"));
  for (const go of ["quiz", "explore"]) assert.ok(empty.includes(`data-bench-go="${go}"`), go);
  for (const gone of ["Active (", "Shortlisted (", "Tried (", "data-share-list"]) assert.ok(!empty.includes(gone), gone);

  const full = html((box) => renderBenchView(box, hobbies, savedState(), "all", interests, null, new Set(), { usefulItems }));
  assert.ok(!full.includes("Nothing saved yet") && !full.includes("Tried ("));
  for (const shown of [`Active (<span class="tabular">1</span>)`, "Shortlisted (1)", "data-share-list", `data-open-useful="sewing"`, "A &lt;talk&gt;"]) {
    assert.ok(full.includes(shown), shown);
  }
});

test("a friend's list is shown, never saved by looking at it", () => {
  const state = createDefaultState();
  state.shortlisted = ["photography"];
  const shared = ["lichess", "photography", "crosswords"].map((id) => hobbies.find((h) => h.id === id));
  const before = JSON.stringify(state);
  const out = html((box) => renderBenchView(box, hobbies, state, "all", interests, null, new Set(), { usefulItems, shared }));
  assert.equal(JSON.stringify(state), before);
  assert.ok(out.includes(`data-list-add="lichess"`) && out.includes(`data-list-add="crosswords"`));
  assert.ok(!out.includes(`data-list-add="photography"`), "already saved");
  assert.ok(out.includes("Add all 2 to my shortlist"));
  const none = html((box) => renderBenchView(box, hobbies, state, "all", interests, null, new Set(), { shared: [] }));
  assert.ok(none.includes("That shared list is empty"));
});
