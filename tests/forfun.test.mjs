// The For fun page and hobby panel: search forgiveness, the empty state,
// safety callouts, sharing and deep links.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { escapeHtml, splitSafety, renderSummaryHtml, shareLink } from "../js/utils.js";
import { createDefaultState, createDefaultFilters, readUrlContext, syncFiltersToUrl } from "../js/state.js";
import { filterAndSortHobbies, suggestFilterDrops } from "../js/engine.js";
import { prepareSearch } from "../js/search.js";
import { renderDetailDrawer, renderEmptyState, getFilterPills } from "../js/views/catalog.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const hobbies = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hobbies.json"), "utf8"));
const byId = new Map(hobbies.map((h) => [h.id, h]));

const search = (query, extra = {}) =>
  filterAndSortHobbies(hobbies, createDefaultState(), { ...createDefaultFilters(), query, ...extra }).map((r) => r.hobby.id);

test("typos and everyday words still find the hobby", () => {
  const expected = {
    guiter: "ukulele-guitar", skech: "drawing", bake: "home-baking", draw: "drawing", sew: "sewing",
    lego: "lego-building", dnd: "tabletop-role-playing", "d&d": "tabletop-role-playing", cars: "car-maintenance",
    dancing: "salsa-dancing", garden: "gardening", dog: "dog-training-and-agility", fishing: "fishing",
    knittng: "knitting", photograpy: "photography", "learn to sew": "sewing",
  };
  for (const [query, id] of Object.entries(expected)) {
    assert.ok(search(query).slice(0, 8).includes(id), `"${query}" should find ${id}, got ${search(query).slice(0, 8)}`);
  }
  assert.ok(search("something outdoors").length > 20);
  assert.ok(search("star gazing").includes("naked-eye-astronomy"));
});

test("a corrected spelling is reported, a known word is left alone", () => {
  assert.ok(prepareSearch(hobbies, "guiter").corrected.includes("guitar"));
  assert.ok(!prepareSearch(hobbies, "guitar").corrected);
  assert.equal(search("xqzvbn").length, 0);
});

test("an empty result offers the filter to drop before clearing the search", () => {
  const filters = { ...createDefaultFilters(), query: "skydiving", cost: "free" };
  assert.equal(search("skydiving", { cost: "free" }).length, 0);
  const drops = suggestFilterDrops(hobbies, createDefaultState(), filters, createDefaultFilters());
  assert.deepEqual(drops.map((d) => d.key), ["cost", "query"]);
  assert.ok(drops.every((d) => d.count > 0));
  const keys = new Set(getFilterPills(filters, hobbies).map((p) => p.key));
  for (const d of drops) assert.ok(keys.has(d.key), `no chip for ${d.key}`);

  const el = { innerHTML: "" };
  renderEmptyState(el, { filters, allHobbies: hobbies, drops });
  assert.ok(el.innerHTML.indexOf('data-drop-filter="cost"') < el.innerHTML.indexOf('data-drop-filter="query"'));
  assert.ok(el.innerHTML.includes('data-drop-filter="all"'));
  assert.ok(el.innerHTML.includes("data-try-search="));
});

test("the empty state escapes what was typed", () => {
  const el = { innerHTML: "" };
  renderEmptyState(el, { filters: { ...createDefaultFilters(), query: '<img src=x onerror="a">' }, drops: [] });
  assert.ok(!el.innerHTML.includes("<img"));
});

test("a safety sentence becomes its own calm note and nothing is lost", () => {
  const split = splitSafety("Fly small drones. SAFETY: NEVER charge a damaged battery.");
  assert.equal(split.text, "Fly small drones.");
  assert.equal(split.title, "Stay safe");
  assert.equal(split.note, "Never charge a damaged battery.");
  assert.equal(splitSafety("Plain summary.").note, "");

  const words = (s) => s.toLowerCase().match(/[a-z0-9]+/g) || [];
  for (const h of hobbies) {
    const { text, note } = splitSafety(h.summary);
    if (/SAFETY:/.test(h.summary)) {
      assert.ok(note, `${h.id} should have a safety note`);
      assert.ok(!/SAFETY:/.test(text), `${h.id} still shouts in the summary`);
    }
    const kept = new Set(words(`${text} ${note}`));
    const lost = words(h.summary).filter((w) => !kept.has(w) && !/safety|reminder|note|first|critical/.test(w));
    // Only the words of the label itself may go.
    assert.ok(lost.length <= 6, `${h.id} lost words: ${lost}`);
  }
  assert.ok(!renderSummaryHtml("<b>Hi</b>. Safety: <i>x</i>.", "s").includes("<b>"));
});

test("the hobby panel leads with safety, the first ten minutes and Share", () => {
  const els = {};
  const prevDocument = globalThis.document;
  globalThis.document = { getElementById: (id) => (els[id] ||= { innerHTML: "" }) };
  const hobby = byId.get("fpv-drones");
  try {
    renderDetailDrawer(hobby, hobbies, createDefaultState());
  } finally {
    globalThis.document = prevDocument;
  }
  const header = els["drawer-header-content"].innerHTML;
  const body = els["drawer-body"].innerHTML;
  assert.ok(header.includes('data-share="hobby"'));
  assert.ok(body.includes("safety-note"));
  assert.ok(body.indexOf("safety-note") < body.indexOf("start-card"));
  assert.ok(body.indexOf("start-card") < body.indexOf("Guides and links"));
  for (const step of hobby.firstTenMinutes) assert.ok(body.includes(escapeHtml(step)));
});

test("Share uses the share sheet, then the clipboard", async () => {
  const sent = [];
  const data = { title: "Chess · Otium", text: "Play", url: "https://example.test/?hobby=chess" };
  assert.equal(await shareLink(data, { share: async (d) => sent.push(d) }), "shared");
  assert.equal(sent[0].url, data.url);
  const abort = async () => { throw Object.assign(new Error("no"), { name: "AbortError" }); };
  assert.equal(await shareLink(data, { share: abort }), "cancelled");
  let copied = "";
  const clipboard = { writeText: async (t) => { copied = t; } };
  assert.equal(await shareLink(data, { share: async () => { throw new Error("blocked"); }, clipboard }), "copied");
  assert.equal(copied, data.url);
  assert.equal(await shareLink(data, {}, null), "failed");
});

test("a shared topic link reopens the topic", () => {
  const prevWindow = globalThis.window;
  let written = "";
  globalThis.window = {
    location: { protocol: "https:", pathname: "/", search: "?view=interests&interest=animals-wildlife", hash: "" },
    history: { state: null, replaceState: (_s, _t, url) => { written = url; }, pushState: (_s, _t, url) => { written = url; } },
  };
  try {
    assert.equal(readUrlContext().interestId, "animals-wildlife");
    syncFiltersToUrl(createDefaultFilters(), "interests", null, null, "", "animals-wildlife");
    assert.equal(written, "/?view=interests&interest=animals-wildlife");
  } finally {
    globalThis.window = prevWindow;
  }
});
