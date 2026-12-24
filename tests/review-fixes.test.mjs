import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { createDefaultState } from "../js/state.js";
import { searchEverything } from "../js/views/home.js";
import { getUsefulItems } from "../js/views/useful.js";
import { searchSupport } from "../js/search.js";
import { costLabel, splitSafety } from "../js/utils.js";
import { quizWhy, quizSharedWhy } from "../js/quiz-rank.js";
import { findNearbyVenues } from "../js/location.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const hobbies = read("data/hobbies.json");
const interests = read("data/interests.json");
const usefulDoc = read("data/useful.json");
const usefulItems = getUsefulItems(hobbies, usefulDoc);
const funHobbies = hobbies.filter((h) => !(usefulDoc.only || []).includes(h.id));
const find = (query) => searchEverything({ query, hobbies: funHobbies, usefulItems, interests, state: createDefaultState() });
const rows = (query) => find(query).sections.find((s) => s.id === "hobbies")?.rows || [];
const byId = (id) => hobbies.find((h) => h.id === id);

const every = (query, fits) => {
  const found = rows(query);
  assert.ok(found.length, `${query}: nothing found`);
  for (const row of found) assert.ok(fits(row.item), `${query}: ${row.name}`);
};

test("what a search rules out is never shown", () => {
  every("not outdoors", (h) => h.setting !== "outdoors");
  every("no sport", (h) => h.domain !== "Sport & Fitness");
  every("i hate sport but want to get fit", (h) => h.domain !== "Sport & Fitness" && h.energy !== "low");
  every("no sport or outdoors", (h) => h.domain !== "Sport & Fitness" && h.setting !== "outdoors");
  every("something with my hands that is not messy", (h) => h.mess === "clean");
  every("i dont like running", (h) => !/running/i.test(h.name));
});

test("everyday phrases find something that suits", () => {
  every("i cant sleep", (h) => h.setting !== "on-screen" && h.domain !== "Food & Drink");
  every("i am lonely", (h) => h.social === "group");
  every("something to do with my dad", (h) => h.social !== "solo");
  every("for a 15 year old", (h) => (h.ageLegal?.minAge || 0) <= 15);
  every("i have 20 euro", (h) => h.costBreakdown.startupEurMin <= 20);
  every("sell things i make", (h) => h.yields.includes("give"));
  for (const query of ["gaeilge", "learn irish"]) assert.equal(rows(query)[0]?.id, "language-learning", query);
  assert.equal(rows("irish dance")[0].id, "irish-dance");
  assert.equal(find("not sure what to do").bored, true);
});

test("real words are not corrected, typos still are", () => {
  assert.equal(find("depression").corrected, null);
  assert.equal(find("i hate sport").corrected, null);
  assert.equal(find("gutiar").corrected, "guitar");
});

test("a search that sounds like someone struggling gets help lines", () => {
  assert.match(find("depression").support.text, /116 123/);
  const crisis = find("i want to die");
  assert.match(crisis.support.text, /116 123/);
  assert.deepEqual(crisis.sections, []);
  assert.equal(searchSupport("knitting"), null);
});

test("old app names still find their hobby", () => {
  for (const [query, id] of [["lichess", "lichess"], ["zooniverse", "zooniverse"], ["aeropress", "coffee-pour-over"], ["leetcode", "competitive-programming"]]) {
    assert.equal(rows(query)[0]?.id, id, query);
  }
});

test("a card says what it really costs to start", () => {
  assert.equal(costLabel(byId("analog-film-photo")), "€0–120 + monthly");
  assert.equal(costLabel(byId("woodworking")), "€100–160 + monthly");
  assert.equal(costLabel(byId("lichess")), "Free");
  for (const h of hobbies) {
    const label = costLabel(h);
    if (h.costBreakdown.startupEurMax) assert.ok(label.startsWith(h.costBreakdown.startup), `${h.id}: ${label}`);
  }
});

test("picks that share a reason each say something of their own", () => {
  const quiz = { kinds: [byId("diamond-painting").subdomain], vibe: "chill-unwind", maxCost: "low" };
  const picks = ["diamond-painting", "soap-carving", "glass-painting"].map(byId);
  const shared = quizSharedWhy(picks, quiz);
  assert.ok(shared.size);
  const reasons = picks.map((h) => quizWhy(h, quiz, shared));
  for (const lines of reasons) assert.ok(lines.length <= 3 && lines.some((l) => !shared.has(l)), lines.join(" / "));
});

test("long descriptions stay readable", () => {
  for (const h of hobbies) {
    const { text } = splitSafety(h.summary);
    const longest = Math.max(...text.split(/(?<=[.!?])\s+/).map((s) => s.split(/\s+/).length));
    assert.ok(longest <= 40, `${h.id}: ${longest} words in one sentence`);
  }
});

test("a slow venue server does not hold up the next one", { timeout: 9000 }, async () => {
  const realFetch = globalThis.fetch;
  const asked = [];
  let release;
  globalThis.fetch = (url) => {
    asked.push(url);
    if (asked.length === 1) return new Promise((resolve, reject) => { release = () => reject(new Error("gave up")); });
    return Promise.resolve({ ok: true, json: async () => ({ elements: [{ type: "node", id: 1, lat: 53.35, lon: -6.26, tags: { name: "Pool" } }] }) });
  };
  try {
    const venues = await findNearbyVenues({ osmTags: ["leisure=swimming_pool"] }, { lat: 53.35, lon: -6.26 }, 10);
    assert.equal(venues[0].name, "Pool");
    assert.equal(asked.length, 2);
  } finally {
    release?.();
    globalThis.fetch = realFetch;
  }
});
