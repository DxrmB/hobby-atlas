import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  getUsefulItems, searchUsefulItems, renderUsefulView, renderUsefulDrawer, usefulAreaLabel, groupUsefulByArea,
  setUsefulTick, getStartedUseful, getNextUsefulStep, getUsefulStarters, getRelatedUseful,
} from "../js/views/useful.js";
import { createDefaultState, sanitizeState, UndoStack, readUrlContext, syncFiltersToUrl, createDefaultFilters } from "../js/state.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const hobbies = read("data/hobbies.json");
const useful = read("data/useful.json");
const items = getUsefulItems(hobbies, useful);
const byId = new Map(items.map((item) => [item.id, item]));
const steps = (id) => byId.get(id).checklist.map((c) => c.id);

function render(state, query = "", view = {}) {
  const list = { innerHTML: "" };
  const box = { innerHTML: "", querySelector: (sel) => (sel === "#useful-list" ? list : null) };
  renderUsefulView(box, items, state, query, { areas: useful.areas, ...view });
  return { top: box.innerHTML, list: list.innerHTML };
}
const ids = (html, attr = "data-open-useful") => [...html.matchAll(new RegExp(`${attr}="([^"]*)"`, "g"))].map((m) => m[1]);

test("areas have plain labels and group every skill once", () => {
  for (const id of Object.keys(useful.areas)) assert.notEqual(usefulAreaLabel(id).toLowerCase(), id, `no plain label for ${id}`);
  const groups = groupUsefulByArea(items, useful.areas);
  assert.equal(groups.flatMap((g) => g.items).length, items.length);
  const custom = groupUsefulByArea([...items, { id: "mine" }], useful.areas).at(-1);
  assert.deepEqual([custom.label, custom.items.map((x) => x.id)], ["Other", ["mine"]]);
});

test("first visit offers three starters and a short look at each area", () => {
  const { top, list } = render(createDefaultState());
  assert.equal(getUsefulStarters(items).length, 3);
  assert.ok(list.includes(`id="useful-starters"`) && !list.includes(`id="useful-carry"`));
  assert.ok(!list.includes("useful-bar"), "nothing ticked, so no progress bars");
  assert.equal(ids(top, "data-useful-area").length, Object.keys(useful.areas).length + 1);
  const home = list.slice(list.indexOf('id="useful-group-home"'), list.indexOf('id="useful-group-money"'));
  assert.deepEqual(ids(home), useful.areas.home.slice(0, 4));
  assert.ok(home.includes(`Show all ${useful.areas.home.length}`));
});

test("a chosen area shows all of it and nothing else", () => {
  const { list } = render(createDefaultState(), "", { area: "money" });
  assert.deepEqual(ids(list), useful.areas.money);
  assert.ok(!list.includes("useful-starters"));
});

test("carry on lists started skills, latest first, with the next step", () => {
  const state = createDefaultState();
  setUsefulTick(state, "sewing", steps("sewing")[0], true);
  setUsefulTick(state, "driving", steps("driving")[0], true);
  setUsefulTick(state, "sewing", steps("sewing")[1], true);
  assert.deepEqual(getStartedUseful(items, state).map((x) => x.id), ["sewing", "driving"]);
  // Ticking from "Carry on" leaves the cards where they are.
  setUsefulTick(state, "driving", steps("driving")[1], true, { bump: false });
  assert.deepEqual(getStartedUseful(items, state).map((x) => x.id), ["sewing", "driving"]);
  assert.equal(getNextUsefulStep(byId.get("sewing"), state).id, steps("sewing")[2]);

  const { list } = render(state);
  assert.ok(!list.includes("useful-starters"));
  assert.ok(list.includes(`data-carry-tick="sewing" data-tick-item="${steps("sewing")[2]}"`));

  // Finished skills leave "Carry on" and are marked done.
  for (const id of steps("sewing")) setUsefulTick(state, "sewing", id, true);
  assert.deepEqual(getStartedUseful(items, state).map((x) => x.id), ["driving"]);
  assert.ok(render(state, "", { area: "home" }).list.includes("✓ Done"));

  // Unticking everything forgets the skill.
  for (const id of steps("driving").slice(0, 2)) setUsefulTick(state, "driving", id, false);
  assert.equal(Object.hasOwn(state.usefulDone, "driving"), false);
});

test("carry on shows three until asked for all", () => {
  const state = createDefaultState();
  for (const id of ["sewing", "driving", "swimming", "camping", "judo"]) setUsefulTick(state, id, steps(id)[0], true);
  assert.equal(ids(render(state).list, "data-carry-tick").length, 3);
  assert.ok(render(state).list.includes("Show all 5"));
  assert.equal(ids(render(state, "", { allStarted: true }).list, "data-carry-tick").length, 5);
});

test("search ranks name matches first and stays inside the chosen area", () => {
  assert.match(searchUsefulItems(items, "car")[0].name, /\bCar\b/);
  const everywhere = render(createDefaultState(), "car").list;
  assert.ok(!everywhere.includes("useful-group-") && !everywhere.includes("useful-starters"));
  const scoped = render(createDefaultState(), "driving", { area: "money" }).list;
  assert.ok(scoped.includes("Search everything") && ids(scoped).length === 0);
  assert.ok(ids(render(createDefaultState(), "budget", { area: "money" }).list).every((id) => useful.areas.money.includes(id)));
  assert.ok(render(createDefaultState(), "zzzz").list.includes("Nothing matches"));
});

test("related skills come from the same area and skip finished ones", () => {
  const state = createDefaultState();
  const [first, second, third] = useful.areas.money;
  for (const id of steps(second)) setUsefulTick(state, second, id, true);
  const { area, related } = getRelatedUseful(byId.get(first), items, useful.areas, state);
  assert.equal(area, usefulAreaLabel("money"));
  assert.equal(related[0].id, third);
  assert.ok(related.length <= 4 && related.every((x) => x.id !== first && x.id !== second && useful.areas.money.includes(x.id)));
});

test("the panel has progress, a next step, an escaped note and related skills", () => {
  const state = createDefaultState();
  setUsefulTick(state, "driving", steps("driving")[0], true);
  state.notes.driving = "Theory <soon>";
  const prevDocument = globalThis.document;
  const els = {};
  globalThis.document = { getElementById: (id) => (els[id] ||= { innerHTML: "" }) };
  try {
    renderUsefulDrawer(byId.get("driving"), state, "", { items, areas: useful.areas });
    const body = els["drawer-body"].innerHTML;
    assert.ok(body.includes(`role="progressbar"`) && body.includes(`aria-valuenow="1"`));
    assert.equal(body.match(/class="useful-next"/g).length, 1);
    assert.ok(body.includes("Theory &lt;soon&gt;</textarea>"));
    assert.ok(body.includes("related-card"));
    assert.ok(!body.includes("All ticked"));
    for (const id of steps("driving")) setUsefulTick(state, "driving", id, true);
    renderUsefulDrawer(byId.get("driving"), state, "", { items, areas: useful.areas });
    assert.ok(els["drawer-body"].innerHTML.includes("All ticked"));
  } finally {
    globalThis.document = prevDocument;
  }
});

test("notes on Useful-only skills and tick order survive backup and undo", () => {
  const state = createDefaultState();
  setUsefulTick(state, "sewing", steps("sewing")[0], true);
  setUsefulTick(state, "driving", steps("driving")[0], true);
  state.notes.driving = "book lessons";
  const restored = sanitizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.notes.driving, "book lessons");
  assert.deepEqual(Object.keys(restored.usefulDone), ["sewing", "driving"]);
  const undo = new UndoStack();
  undo.push("tick", state);
  undo.patch((s) => { s.notes["bills-and-tax"] = "payslip"; });
  const back = undo.pop().state;
  assert.equal(back.notes["bills-and-tax"], "payslip");
  assert.equal(back.notes.driving, "book lessons");
});

test("the chosen area is kept in the URL on the Useful view only", () => {
  const prev = globalThis.window;
  let url = "";
  globalThis.window = {
    location: { protocol: "http:", pathname: "/", search: "" },
    history: { state: null, replaceState: (s, t, next) => { url = next; } },
  };
  try {
    syncFiltersToUrl(createDefaultFilters(), "useful", null, null, "money");
    assert.equal(url, "/?view=useful&area=money");
    globalThis.window.location.search = "?view=useful&area=money";
    assert.equal(readUrlContext().usefulArea, "money");
    syncFiltersToUrl(createDefaultFilters(), "explore", null, null, "money");
    assert.equal(url, "/?view=explore");
  } finally {
    globalThis.window = prev;
  }
});
