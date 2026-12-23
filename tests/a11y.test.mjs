import test, { mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { escapeHtml, showToast, triggerToastUndo } from "../js/utils.js";
import { createDefaultState, createDefaultFilters } from "../js/state.js";
import { filterAndSortHobbies } from "../js/engine.js";
import { renderCardHtml, renderListHtml, renderCompareModalBody } from "../js/views/catalog.js";
import { renderQuizView } from "../js/views/quiz.js";
import { renderUsefulView, getUsefulItems } from "../js/views/useful.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const hobbies = JSON.parse(read("data/hobbies.json"));
const useful = JSON.parse(read("data/useful.json"));

function contrast(a, b) {
  const lum = (c) => c
    .map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

test("text colours meet WCAG AA on every plain background and their own tint, in both themes", () => {
  const css = read("styles/tokens.css");
  const themes = { light: css.slice(css.indexOf(":root {"), css.indexOf('[data-theme="dark"]')), dark: css.slice(css.indexOf('[data-theme="dark"]'), css.indexOf("*, *::before")) };
  for (const [theme, block] of Object.entries(themes)) {
    const hex = Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], rgb(m[2])]));
    const backgrounds = ["bg", "surface", "surface-2"];
    const text = ["text", "text-secondary", "muted", "accent", "ok", "warn", "danger", ...Object.keys(hex).filter((k) => k.startsWith("dom-"))];
    for (const name of text) {
      for (const bg of backgrounds) {
        const ratio = contrast(hex[name], hex[bg]);
        assert.ok(ratio >= 4.5, `${theme}: --${name} on --${bg} is ${ratio.toFixed(2)}`);
      }
    }
    // Badges put the colour on a tint of itself.
    for (const name of ["ok", "warn", "danger"]) {
      const [, r, g, b, a] = block.match(new RegExp(`--${name}-soft:\\s*rgba\\((\\d+), (\\d+), (\\d+), ([\\d.]+)\\)`));
      for (const bg of ["bg", "surface"]) {
        const tint = [r, g, b].map((v, i) => Number(v) * Number(a) + hex[bg][i] * (1 - Number(a)));
        const ratio = contrast(hex[name], tint);
        assert.ok(ratio >= 4.5, `${theme}: --${name} badge on --${bg} is ${ratio.toFixed(2)}`);
      }
    }
  }
});

test("text size follows the reader's browser setting", () => {
  const css = read("styles/tokens.css");
  assert.match(css, /html \{ font-size: 93\.75%; \}/);
  assert.doesNotMatch(css, /font-size:\s*15px/);
});

test("page shell has a skip link, named regions and live regions that are always present", () => {
  const html = read("index.html");
  assert.match(html, /<a id="skip-link" class="skip-link" href="#app-main">/);
  assert.match(html, /<main id="app-main" class="app-main" tabindex="-1">/);
  assert.match(html, /id="compare-tray"[^>]*role="region"/);
  assert.match(html, /id="toast-announce" class="sr-only" role="status"/);
  // A live region that starts out hidden is not announced when its text first appears.
  assert.match(html, /<p id="search-note" class="search-note" role="status">/);
});

test("repeated card, list and compare buttons say which hobby they act on", () => {
  const state = createDefaultState();
  const items = filterAndSortHobbies(hobbies, state, createDefaultFilters()).slice(0, 2);
  const box = { innerHTML: "" };
  renderCompareModalBody(box, items.map((x) => x.hobby), state);
  for (const { hobby } of items) {
    const name = escapeHtml(hobby.name);
    for (const html of [renderCardHtml({ hobby }, state), renderListHtml([{ hobby }], state)]) {
      for (const label of [`Compare ${name}`, `Shortlist ${name}`, `Mark ${name} tried`, `Dismiss ${name}`]) {
        assert.ok(html.includes(`aria-label="${label}"`), label);
      }
    }
    assert.ok(box.innerHTML.includes(`aria-label="Open ${name}"`));
    assert.ok(box.innerHTML.includes(`aria-label="Shortlist ${name}"`));
  }
  assert.ok(box.innerHTML.includes('<th scope="row">'));
});

test("every quiz screen has a page heading and result buttons name their hobby", () => {
  const box = { innerHTML: "" };
  const state = createDefaultState();
  for (const ui of [{ phase: "mood" }, { phase: "step", stepIndex: 0 }, { phase: "mini", kind: "useful", stepIndex: 0, answers: {} }]) {
    renderQuizView(box, {}, hobbies, state, ui, { usefulItems: [], areas: useful.areas });
    assert.ok(box.innerHTML.includes('<h1 class="sr-only">Match Quiz</h1>'), ui.phase);
  }
  renderQuizView(box, { maxCost: "free" }, hobbies, state, { phase: "results" }, {});
  assert.match(box.innerHTML, /<h1 class="quiz-results-title">/);
  assert.ok(box.innerHTML.includes('<h2 class="sr-only">Your matches</h2>'));
  assert.match(box.innerHTML, /aria-label="Not for me: [^"]+"/);
  assert.match(box.innerHTML, /aria-label="Shortlist [^"]+"/);
});

test("Useful search says how many skills it found", () => {
  const nodes = { "#useful-list": { innerHTML: "" }, "[data-useful-count]": { textContent: "" } };
  const box = { innerHTML: "", querySelector: (sel) => nodes[sel] || null };
  const items = getUsefulItems(hobbies, useful);
  renderUsefulView(box, items, createDefaultState(), "cook", { areas: useful.areas });
  assert.match(nodes["[data-useful-count]"].textContent, /^\d+ skills? found$/);
  renderUsefulView(box, items, createDefaultState(), "", { areas: useful.areas });
  assert.equal(nodes["[data-useful-count]"].textContent, "");
});

test("toast is announced, waits while Undo has focus, and keeps the message the undo shows", () => {
  const node = () => {
    const classes = new Set(["hidden"]);
    return {
      textContent: "", held: false,
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c) },
      matches() { return this.held; },
    };
  };
  const els = { toast: node(), "toast-msg": node(), "toast-undo": node(), "toast-announce": node() };
  const prevDocument = globalThis.document;
  globalThis.document = { getElementById: (id) => els[id], querySelector: () => null, body: { appendChild() {} } };
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    showToast("Dismissed Chess", () => showToast("Undid: Dismissed Chess"));
    mock.timers.tick(100);
    assert.equal(els["toast-announce"].textContent, "Dismissed Chess. Press Control Z to undo.");
    els.toast.held = true;
    mock.timers.tick(30000);
    assert.equal(els.toast.classList.contains("hidden"), false, "stays while the pointer or focus is on it");
    triggerToastUndo();
    assert.equal(els.toast.classList.contains("hidden"), false, "the Undid message is not hidden at once");
    assert.equal(els["toast-msg"].textContent, "Undid: Dismissed Chess");
    els.toast.held = false;
    mock.timers.tick(5000);
    assert.equal(els.toast.classList.contains("hidden"), true);
  } finally {
    mock.timers.reset();
    globalThis.document = prevDocument;
  }
});
