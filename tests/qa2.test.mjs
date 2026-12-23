import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { focusKey, restoreFocusKey } from "../js/utils.js";
import { createDefaultState, createDefaultFilters, applyUrlToFilters } from "../js/state.js";
import { renderBenchView } from "../js/views/bench.js";
import { renderDetailDrawer } from "../js/views/catalog.js";
import { renderQuizView } from "../js/views/quiz.js";

const read = (file) => JSON.parse(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
const hobbies = read("data/hobbies.json");

test("a redrawn text box keeps the cursor where it was", () => {
  const typed = { id: "useful-search", getAttribute: () => null, selectionStart: 3, selectionEnd: 3, selectionDirection: "none" };
  const calls = [];
  const redrawn = { focus: () => calls.push("focus"), setSelectionRange: (...range) => calls.push(range) };
  assert.equal(restoreFocusKey(focusKey(typed), { querySelector: () => redrawn }), true);
  assert.deepEqual(calls, ["focus", [3, 3, "none"]]);

  // Buttons and number boxes have no cursor to put back.
  const button = { id: "theme-btn", getAttribute: () => null, selectionStart: null };
  assert.equal("caret" in focusKey(button), false);
});

test("My Bench is never a bare header when all there is is a low rating", () => {
  const page = (stars) => {
    const box = { innerHTML: "" };
    renderBenchView(box, hobbies, { ...createDefaultState(), ratings: { sewing: stars } });
    return box.innerHTML;
  };
  for (const stars of [1, 2, 3]) assert.ok(page(stars).includes("Nothing saved yet"), `${stars} stars`);
  assert.ok(page(5).includes("You might also like") && !page(5).includes("Nothing saved yet"));
});

test("a link cannot set a filter to a value the app does not offer", () => {
  const open = (search) => {
    const before = globalThis.window;
    globalThis.window = { location: { search } };
    try {
      return applyUrlToFilters(createDefaultFilters());
    } finally {
      globalThis.window = before;
    }
  };
  const keys = ["setting", "cost", "social", "commitment", "energy", "status", "sort"];
  for (const value of ["bogus", "constructor", "toString", "__proto__"]) {
    assert.deepEqual(open(`?${keys.map((key) => `${key}=${value}`).join("&")}`), createDefaultFilters(), value);
  }
  const good = { setting: "hybrid", cost: "low-or-free", social: "group", commitment: "zero", energy: "high", status: "dismissed", sort: "alpha" };
  assert.deepEqual(open(`?${new URLSearchParams(good)}`), { ...createDefaultFilters(), ...good });

  // Every choice in the drop-downs still works from a link.
  const page = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const ids = { setting: "filter-setting", cost: "filter-cost", social: "filter-social", commitment: "filter-commitment", energy: "filter-energy", status: "filter-status", sort: "sort-select" };
  for (const [key, id] of Object.entries(ids)) {
    const [, options] = new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`).exec(page);
    const values = [...options.matchAll(/value="([^"]+)"/g)].map((m) => m[1]).filter((value) => value !== "all");
    assert.ok(values.length, id);
    for (const value of values) assert.equal(open(`?${key}=${value}`)[key], value, `${key}=${value}`);
  }
});

test("\"More details\" on a hobby page stays open when the page is redrawn", () => {
  const body = { innerHTML: "", dataset: {}, querySelector: () => ({ open: opened }) };
  const parts = { "drawer-header-content": {}, "drawer-body": body, "drawer-footer": {} };
  let opened = false;
  const before = globalThis.document;
  globalThis.document = { getElementById: (id) => parts[id] };
  const draw = (id) => {
    renderDetailDrawer(hobbies.find((h) => h.id === id), hobbies, createDefaultState());
    return body.innerHTML.includes('<details class="more-facts" open>');
  };
  try {
    assert.equal(draw("sewing"), false);
    opened = true;
    assert.equal(draw("sewing"), true);
    // A different hobby starts closed.
    assert.equal(draw("lichess"), false);
  } finally {
    globalThis.document = before;
  }
});

test("My Bench offers Pick for Me only when it has a saved hobby to pick from", () => {
  const useful = read("data/useful.json");
  const usefulOnly = new Set(useful.only);
  const page = (saved, dismissed = []) => {
    const box = { innerHTML: "" };
    const state = { ...createDefaultState(), shortlisted: saved, dismissed };
    renderBenchView(box, hobbies, state, "all", null, null, usefulOnly);
    return box.innerHTML.includes('data-open-picker="bench"');
  };
  assert.equal(page([useful.only[0]]), false);
  assert.equal(page([useful.only[0], "sewing"]), true);
  assert.equal(page(["sewing"], ["sewing"]), false, "a hidden hobby is never picked");
});

test("quiz results do not suggest a topic that was saved in an older version", () => {
  const data = { interests: read("data/interests.json").interests };
  const suggested = (interests) => {
    const box = { innerHTML: "" };
    const state = { ...createDefaultState(), interests };
    renderQuizView(box, { vibe: "chill-unwind" }, hobbies, state, { phase: "results" }, data);
    return /data-open-interest="([^"]+)"/.exec(box.innerHTML)?.[1];
  };
  const first = suggested({});
  assert.ok(first);
  assert.notEqual(suggested({ curious: [first] }), first);
});

// Runs last: it loads js/main.js on a page that is just deep enough for it to start.
test("an open Hidden list follows a restore made in another tab", async () => {
  const element = () => {
    const inside = new Map();
    const names = new Set();
    return {
      dataset: {}, style: { setProperty() {} }, innerHTML: "", textContent: "", value: "",
      classList: { add() {}, remove() {}, contains: (n) => names.has(n), toggle() {} },
      addEventListener() {}, setAttribute() {}, removeAttribute() {}, appendChild() {}, append() {}, focus() {},
      getAttribute: () => null, hasAttribute: () => false, closest: () => null, contains: () => false, querySelectorAll: () => [],
      querySelector: (selector) => inside.get(selector) || inside.set(selector, element()).get(selector),
    };
  };
  const found = new Map();
  const get = (id) => found.get(id) || found.set(id, element()).get(id);
  const body = element();
  const listeners = {};
  let saved = { dismissed: ["sewing", "lichess"] };
  globalThis.localStorage = { getItem: () => JSON.stringify(saved), setItem() {}, removeItem() {} };
  globalThis.document = {
    body, activeElement: body, documentElement: element(), createElement: element, getElementById: get,
    querySelector: (selector) => (/\[open\]|\.open\b/.test(selector) ? null : get(selector)),
    querySelectorAll: () => [], addEventListener() {},
  };
  globalThis.window = {
    location: { protocol: "http:", search: "", pathname: "/", href: "http://x/", origin: "http://x" },
    history: { state: null, pushState() {}, replaceState() {} }, scrollY: 0, scrollTo() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    __HOBBY_DATA__: hobbies,
    __USEFUL_DATA__: read("data/useful.json"),
    __INTERESTS_DATA__: read("data/interests.json"),
    __OWN_ITEMS__: read("data/own_items.json"),
    __SHOPPING_DATA__: read("data/shopping.json"),
    __PAIRS_DATA__: read("data/pairs.json"),
  };
  await import("../js/main.js");
  await new Promise((resolve) => setImmediate(() => setImmediate(resolve)));

  get("dismissed-modal").open = true;
  saved = { dismissed: ["lichess"] };
  listeners.storage.forEach((fn) => fn({ key: "hobby_atlas_state_v2" }));
  const list = get("dismissed-list").innerHTML;
  assert.ok(list.includes('data-restore-id="lichess"'));
  assert.ok(!list.includes('data-restore-id="sewing"'));
});
