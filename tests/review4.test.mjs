// The fourth review of 24 Dec 2026: searches that went wrong on the live site.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { searchEverything } from "../js/views/home.js";
import { getUsefulItems } from "../js/views/useful.js";

const load = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const catalog = load("hobbies");
const all = Array.isArray(catalog) ? catalog : catalog.hobbies;
const useful = load("useful");
const only = new Set(useful.only || []);
const hobbies = all.filter((h) => !only.has(h.id));
const usefulItems = getUsefulItems(all, useful);
const interests = load("interests");
const byId = new Map(all.map((h) => [h.id, h]));
const search = (query) => searchEverything({ query, hobbies, usefulItems, interests, state: {}, day: "2026-12-24" });
const rows = (query) => search(query).sections.find((s) => s.id === "hobbies")?.rows.map((r) => byId.get(r.id)) || [];
const ids = (query) => rows(query).map((h) => h.id);
const each = (query, check) => {
  const found = rows(query);
  assert.ok(found.length, query);
  for (const h of found) assert.ok(check(h), `${query}: ${h.id}`);
};

test("real words are searched as typed", () => {
  for (const query of ["football with my mates", "my dad who likes history", "car wont start", "leaking tap", "dungeons and dragons"]) {
    assert.ok(!search(query).corrected, `${query}: ${search(query).corrected}`);
  }
  assert.equal(ids("football with my mates")[0], "soccer");
  assert.equal(search("photograpy").corrected, "photography");
  assert.equal(search("gardning").corrected, "gardening");
});

test("weather, mood and screens narrow the results", () => {
  each("for kids on a wet weekend", (h) => h.setting === "indoors" && h.learningCurve === "easy" && h.id !== "filter-coffee");
  each("wet day", (h) => h.setting === "indoors");
  each("i'm stressed and tired", (h) => h.energy === "low" && h.mentalLoad === "low" && h.id !== "filter-coffee");
  each("knackered after work", (h) => h.energy === "low");
  each("screen free", (h) => h.setting !== "on-screen");
  each("something for the weekend", (h) => ["half-day", "full-day"].includes(h.session));
  each("angry", (h) => h.energy !== "low");
  assert.ok(ids("halloween").includes("face-painting"));
});

test("places and everyday problems find the right thing", () => {
  for (const query of ["outside near the sea", "by the sea", "at the beach"]) {
    each(query, (h) => h.setting !== "indoors" && h.id !== "sushi-making");
  }
  assert.equal(ids("how to tie a tie")[0], "personal-style");
  assert.equal(ids("leaking tap")[0], "household-diy-fixes");
  assert.equal(ids("my car wont start")[0], "car-maintenance");
  assert.equal(ids("bike wont start")[0], "bicycle-maintenance");
  assert.equal(ids("cooking for one")[0], "home-cooking");
  assert.equal(ids("dungeons and dragons")[0], "tabletop-role-playing");
  assert.equal(ids("french")[0], "language-learning");
  assert.ok(ids("self defence").includes("krav-maga"));
});

test("who it is for does not choose by accident", () => {
  assert.ok(!ids("hobbies for men").includes("clothing-mending"));
  each("something creative but i cant draw", (h) => !/draw|paint/i.test(h.name));
  assert.ok(search("i have anxiety").support);
});
