// The third review of 24 Dec 2026: ordinary words and phrases that went wrong.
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

test("ordinary words are not turned into other words", () => {
  const words = ["boring", "present", "retired", "hope", "elderly", "seniors", "excited", "holiday", "drinking",
    "driving", "windy", "allergic", "couple", "keen", "pregnant", "unemployed", "breakup", "victory"];
  for (const word of words) assert.ok(!search(`something ${word}`)?.corrected, word);
  assert.equal(search("gutar").corrected, "guitar");
});

test("a present is something to make and give", () => {
  for (const query of ["present for my mum", "present for my dad", "gifts to make for a friend"]) {
    each(query, (h) => h.yields?.includes("give"));
  }
});

test("living in a small space is taken into account", () => {
  for (const query of ["quiet hobby for a small flat", "something for a tiny apartment", "i have no space"]) {
    each(query, (h) => h.space === "small" && h.setting !== "outdoors");
  }
  assert.ok(ids("gardening without a garden").includes("herb-windowsill-gardening"));
  assert.ok(!ids("gardening without a garden").includes("caving"));
});

test("seasons, age, being ill and being away find fitting hobbies", () => {
  each("something for the summer", (h) => h.setting === "outdoors");
  assert.ok(ids("christmas").includes("card-making"));
  each("i am retired", (h) => h.learningCurve !== "steep" && h.energy !== "high");
  each("stuck inside sick", (h) => h.energy === "low" && h.setting !== "outdoors");
  each("on holiday", (h) => h.onTheGo);
  each("new in town", (h) => h.social === "group");
  each("something to do with my 8 year old", (h) => h.learningCurve === "easy" && !h.ageLegal?.minAge);
});

test("words that only say where or how old do not choose the results", () => {
  assert.equal(ids("football near me")[0], "soccer");
  each("make friends at 60", (h) => h.social === "group");
  assert.equal(ids("how do i change a tyre")[0], "car-maintenance");
  assert.equal(search("football near me").sections[0].id, "hobbies");
  each("broke student", (h) => h.cost === "free");
  each("couple", (h) => h.social !== "solo");
});

test("looking for work finds the CVs and interviews skill", () => {
  for (const query of ["part time job", "summer job", "how to find a job"]) {
    const found = search(query);
    assert.equal(found.sections[0].rows[0].id, "job-applications", query);
    assert.ok(!found.partial, query);
  }
});

test("a free day or plain boredom gets ideas", () => {
  for (const query of ["weekend ideas", "what can i do on a sunday", "something to do this weekend"]) {
    assert.equal(search(query).time, "long", query);
  }
  for (const query of ["boring", "so boring", "everything is boring"]) assert.equal(search(query).bored, true, query);
});

test("wanting to learn something offers doing it before reading about it", () => {
  assert.equal(search("learn a language").sections[0].id, "hobbies");
});
