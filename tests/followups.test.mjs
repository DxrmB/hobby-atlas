import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { createDefaultState, sanitizeState, isBackup, UndoStack } from "../js/state.js";
import { getUsefulItems, setUsefulTick, renderUsefulDrawer, renderUsefulView } from "../js/views/useful.js";
import { renderBenchView } from "../js/views/bench.js";
import { getHomeCarryOn, homeSkillPool, renderHomeView } from "../js/views/home.js";

const read = (file) => JSON.parse(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
const hobbies = read("data/hobbies.json");
const useful = read("data/useful.json");
const usefulItems = getUsefulItems(hobbies, useful);
const usefulOnly = new Set(useful.only);
const skill = (id) => usefulItems.find((x) => x.id === id);
// A skill of its own, one that is hidden from For fun, and one that is also a hobby.
const ENTRY = useful.entries[0].id;
const ONLY = useful.only[0];
const BOTH = usefulItems.find((x) => x.hobby && !usefulOnly.has(x.id) && x.checklist.length).id;

const bench = (state) => {
  const box = { innerHTML: "" };
  renderBenchView(box, hobbies, state, "all", null, null, usefulOnly, { usefulItems });
  return box.innerHTML;
};

function drawer(item, state) {
  const parts = {};
  const before = globalThis.document;
  globalThis.document = { getElementById: (id) => (parts[id] ||= { innerHTML: "" }) };
  try {
    renderUsefulDrawer(item, state);
  } finally {
    globalThis.document = before;
  }
  return parts["drawer-footer"].innerHTML;
}

test("a skill page has the same Save button as hobbies and topics", () => {
  const state = createDefaultState();
  for (const id of [ENTRY, ONLY, BOTH]) {
    assert.match(drawer(skill(id), state), /data-drawer-action="star">☆ Save</, id);
  }
  state.shortlisted = [ENTRY];
  assert.match(drawer(skill(ENTRY), state), /data-drawer-action="star">★ Saved</);
});

test("saved skills show on My Bench and in Home's Carry on", () => {
  const state = createDefaultState();
  state.shortlisted = [ENTRY, ONLY];
  const out = bench(state);
  assert.ok(!out.includes("Nothing saved yet"));
  assert.match(out, /Saved skills \(2\)/);
  assert.ok(!out.includes("Saved hobbies"), "a Useful-only skill is not listed as a hobby");
  for (const id of [ENTRY, ONLY]) assert.ok(out.includes(`data-open-useful="${id}"`), id);

  const carry = getHomeCarryOn({ hobbies, usefulItems, state });
  assert.deepEqual(carry.hobbies.map((x) => x.hobby.id), [ENTRY, ONLY]);
  const home = { innerHTML: "" };
  renderHomeView(home, { state, hobbies, usefulItems });
  assert.ok(home.innerHTML.includes("Carry on") && home.innerHTML.includes(`data-open-useful="${ENTRY}"`));
  assert.ok(!homeSkillPool(usefulItems, state).some((x) => x.id === ENTRY), "not offered again as a new idea");

  // A skill that is also a For fun hobby is one saved thing, under hobbies.
  state.shortlisted = [BOTH];
  assert.match(bench(state), /Saved hobbies \(1\)/);
  assert.ok(!bench(state).includes("Saved skills"));
});

test("a saved skill keeps its progress through backup and undo", () => {
  const state = createDefaultState();
  state.shortlisted = [ENTRY];
  setUsefulTick(state, ENTRY, skill(ENTRY).checklist[0].id, true);
  const restored = sanitizeState(JSON.parse(JSON.stringify(state)));
  assert.ok(isBackup(state));
  assert.deepEqual(restored.shortlisted, [ENTRY]);
  assert.match(bench(restored), new RegExp(`1 of ${skill(ENTRY).checklist.length}`));

  const undo = new UndoStack();
  undo.push("Saved", state);
  assert.deepEqual(undo.pop().state.shortlisted, [ENTRY]);
});

test("My Bench lists each thing once, with checklist progress on its row", () => {
  const state = createDefaultState();
  const item = skill(BOTH);
  state.active = [BOTH];
  state.shortlisted = [BOTH, "photography"];
  state.tried = [BOTH, "photography", "lichess"];
  setUsefulTick(state, BOTH, item.checklist[0].id, true);
  setUsefulTick(state, "sewing", skill("sewing").checklist[0].id, true);

  const out = bench(state);
  const rows = (id) => out.split("class=\"hairline-row").filter((row) => row.includes(`data-open-hobby="${id}"`) || row.includes(`data-open-useful="${id}"`));
  for (const id of [BOTH, "photography", "lichess", "sewing"]) assert.equal(rows(id).length, 1, id);
  const [both] = rows(BOTH);
  assert.ok(both.includes(`1 of ${item.checklist.length} ticked`) && both.includes(`data-open-useful="${BOTH}"`), "progress and the way into the checklist");
  assert.ok(both.includes("★ Saved") && both.includes("✓ Tried"), "says which other lists it is in");
  assert.match(out, /Saved hobbies \(1\)/);
  assert.match(out, /Tried \(1\)/);
  assert.match(out, /Checklists you’ve started \(1\)/);
});

test("Share my list stays when every saved hobby is one you are doing", () => {
  const state = createDefaultState();
  state.active = ["photography"];
  state.shortlisted = ["photography"];
  const out = bench(state);
  assert.ok(!out.includes("Saved hobbies"));
  assert.ok(out.includes("data-share-list"));
});

test("the undated tick and the dated note are labelled so they cannot be mixed up", async () => {
  const { renderDetailDrawer } = await import("../js/views/catalog.js");
  const page = (state) => {
    const parts = {};
    const before = globalThis.document;
    globalThis.document = { getElementById: (id) => (parts[id] ||= { innerHTML: "" }) };
    try {
      renderDetailDrawer(hobbies.find((h) => h.id === "lichess"), hobbies, state);
    } finally {
      globalThis.document = before;
    }
    return parts["drawer-body"].innerHTML + parts["drawer-footer"].innerHTML;
  };
  const state = createDefaultState();
  const fresh = page(state);
  assert.ok(fresh.includes("I’ve tried it before") && fresh.includes("+ I did it today"));
  assert.ok(!fresh.includes("Mark Tried") && !fresh.includes("I did this"));
  assert.ok(fresh.includes("Nothing noted yet."));

  // Data saved under the old names reads the same.
  state.tried = ["lichess"];
  assert.ok(page(state).includes("✓ Tried before") && page(state).includes("No dates noted."));
  state.sessions = [{ id: "s1", hobbyId: "lichess", date: "2026-12-20", minutes: 20, rating: 4, note: "" }];
  state.ratings = { lichess: 4 };
  const saved = sanitizeState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual([saved.tried, saved.ratings, saved.sessions.length], [["lichess"], { lichess: 4 }, 1]);
  assert.match(bench(saved), />I did it today</);
});

test("boxes you type or pick in have edges of 3:1 or more in both themes", () => {
  const css = (name) => fs.readFileSync(new URL(`../styles/${name}.css`, import.meta.url), "utf8");
  const tokens = css("tokens");
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const themes = { light: tokens.slice(0, tokens.indexOf('[data-theme="dark"]')), dark: tokens.slice(tokens.indexOf('[data-theme="dark"]')) };
  for (const [theme, block] of Object.entries(themes)) {
    const value = (name) => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(block)[1];
    for (const surface of ["bg", "bg-elevated", "surface", "surface-2", "surface-hover"]) {
      const ratio = contrast(value("border-input"), value(surface));
      assert.ok(ratio >= 3, `${theme} --${surface}: ${ratio.toFixed(2)}`);
    }
  }
  // No text box or list may go back to one of the faint borders.
  const field = /(^|[\s,>+~])(input|select|textarea)\b|\.cmd-input/;
  let checked = 0;
  for (const name of ["components", "layout"]) {
    for (const [, selector, body] of css(name).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!field.test(selector.trim())) continue;
      checked += 1;
      assert.doesNotMatch(body, /border[^;:]*:[^;]*var\(--(border|border-strong|accent-border)\)/, selector.trim());
    }
  }
  assert.ok(checked > 5);
});

test("the quiz strip on For fun comes after the page title", () => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const [title, strip, kinds] = ["<h1>For fun</h1>", 'id="quiz-banner"', 'id="domain-strip"'].map((s) => html.indexOf(s));
  assert.ok(title > 0 && strip > title && kinds > strip);
});

test("single-key shortcuts can be switched off, and the choice survives a backup", () => {
  assert.equal(createDefaultState().singleKeys, true);
  assert.equal(sanitizeState({}).singleKeys, true);
  assert.equal(sanitizeState({ singleKeys: false }).singleKeys, false);
});

test("saved skills carry a star in the Useful list", () => {
  const state = createDefaultState();
  const draw = () => {
    const list = { innerHTML: "" };
    renderUsefulView({ innerHTML: "", querySelector: () => list }, usefulItems, state, skill(ENTRY).name);
    return list.innerHTML;
  };
  assert.ok(!draw().includes("useful-tile-saved"));
  state.shortlisted = [ENTRY];
  assert.ok(draw().includes("useful-tile-saved") && draw().includes(", saved</span>"));
});
