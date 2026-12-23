import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { createDefaultState, watchOtherTabs, UndoStack } from "../js/state.js";
import { prepareSearch } from "../js/engine.js";
import { QUIZ_STEPS, encodeQuizShare, decodeQuizShare, pruneQuiz } from "../js/views/quiz.js";
import { DOMAIN_META, SUBDOMAINS } from "../js/utils.js";

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const KEY = "hobby_atlas_state_v2";

function fakeStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

test("a shared quiz link still opens with every area, kind and fine-tuning answer picked", () => {
  const domains = Object.keys(DOMAIN_META);
  const picked = {
    vibe: "sharp-logic",
    domains,
    kinds: domains.flatMap((d) => SUBDOMAINS[d] || []),
    settings: ["indoors", "outdoors", "on-screen", "hybrid"],
    maxCost: "moderate",
    social: "any",
    session: "flexible",
    space: "small",
    noise: "quiet",
    maxSetup: "quick",
    venue: "venue",
    commitment: "ongoing",
    challenge: "easy",
  };
  assert.ok(QUIZ_STEPS.every((s) => !s.when || s.field in picked || !s.when(picked)), "every question on show is answered");
  const shared = decodeQuizShare(encodeQuizShare("fun", pruneQuiz(picked)));
  assert.equal(shared?.answers.kinds.length, picked.kinds.length);
});

test("two swapped letters are read as the word meant, not one with a letter changed", () => {
  const hobbies = read("hobbies");
  assert.equal(prepareSearch(hobbies, "paino").corrected, "piano");
  assert.equal(prepareSearch(hobbies, "gutiar").corrected, "guitar");
});

test("another tab's save is passed on; other storage keys are not", () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = fakeStorage({ [KEY]: JSON.stringify({ shortlisted: ["lichess"] }) });
  try {
    let listener;
    const seen = [];
    watchOtherTabs((s) => seen.push(s), { addEventListener: (type, fn) => { if (type === "storage") listener = fn; } });
    listener({ key: "something-else" });
    assert.equal(seen.length, 0);
    listener({ key: KEY });
    assert.deepEqual(seen[0].shortlisted, ["lichess"]);
    const undo = new UndoStack();
    undo.push("x", createDefaultState());
    undo.clear();
    assert.equal(undo.size, 0);
  } finally {
    globalThis.localStorage = previous;
  }
});

// Just enough of a page for js/main.js to start on and be clicked.
function fakePage(search) {
  const element = () => {
    const handlers = {};
    return {
      handlers, dataset: {}, style: {}, innerHTML: "", textContent: "", value: "",
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
      querySelector: () => null, querySelectorAll: () => [], closest: () => null, contains: () => false,
      setAttribute() {}, removeAttribute() {}, getAttribute: () => null, hasAttribute: () => false,
      appendChild() {}, append() {}, focus() {}, select() {}, showModal() {}, close() {}, click() {},
    };
  };
  const found = new Map();
  const get = (name) => found.get(name) || found.set(name, element()).get(name);
  const body = element();
  const windowHandlers = {};
  return {
    get,
    windowHandlers,
    document: {
      body, activeElement: body, documentElement: element(), createElement: element,
      getElementById: get,
      querySelector: (selector) => (/\[open\]|\.open\b/.test(selector) ? null : get(selector)),
      querySelectorAll: () => [],
      addEventListener() {},
    },
    window: {
      location: { protocol: "http:", search, pathname: "/", href: `http://x/${search}`, origin: "http://x" },
      history: { state: null, pushState() {}, replaceState() {}, back() {} },
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      addEventListener(type, fn) { (windowHandlers[type] ||= []).push(fn); },
      scrollTo() {},
      __HOBBY_DATA__: read("hobbies"),
      __USEFUL_DATA__: read("useful"),
      __INTERESTS_DATA__: read("interests"),
      __OWN_ITEMS__: read("own_items"),
      __SHOPPING_DATA__: read("shopping"),
      __PAIRS_DATA__: read("pairs"),
    },
  };
}

test("in the app: undoing an import brings the quiz results back, and another tab's saves are kept", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = fakePage("?view=quiz");
  const previous = { window: globalThis.window, document: globalThis.document, localStorage: globalThis.localStorage };
  Object.assign(globalThis, { window: page.window, document: page.document });
  globalThis.localStorage = fakeStorage({ [KEY]: JSON.stringify({ quiz: { vibe: "chill-unwind" } }) });
  try {
    await import("../js/main.js");
    await new Promise((resolve) => setImmediate(resolve));
    const results = () => page.get("quiz-root").innerHTML;
    const click = (id) => page.get(id).handlers.click.forEach((fn) => fn({ target: page.get(id), stopPropagation() {} }));
    const saved = () => JSON.parse(localStorage.getItem(KEY));
    assert.match(results(), /Something relaxing/);

    page.get("io-textarea").value = JSON.stringify({ quiz: { vibe: "active-body" } });
    click("import-apply-btn");
    assert.match(results(), /Moving around/);
    click("toast-undo");
    assert.match(results(), /Something relaxing/);
    assert.equal(saved().quiz.vibe, "chill-unwind");

    // The other tab shortlists something; this tab then saves its own change.
    localStorage.setItem(KEY, JSON.stringify({ ...saved(), shortlisted: ["lichess"], quiz: { vibe: "active-body" } }));
    page.windowHandlers.storage.forEach((fn) => fn({ key: KEY }));
    assert.match(results(), /Moving around/);
    click("theme-toggle");
    assert.deepEqual(saved().shortlisted, ["lichess"]);
  } finally {
    Object.assign(globalThis, previous);
  }
});
