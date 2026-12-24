// The fifth review of 24 Dec 2026: searches that went wrong on the live site.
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

test("real words are not corrected into other words", () => {
  for (const query of ["no wifi", "sleepover ideas", "something for grandma", "youtube ideas"]) {
    assert.ok(!search(query).corrected, `${query}: ${search(query).corrected}`);
  }
});

test("getting out, sore joints and small brothers narrow the results", () => {
  for (const query of ["i want to get out of the house", "get out more"]) {
    each(query, (h) => h.setting === "outdoors" || h.location?.required);
  }
  each("sunny day", (h) => h.setting === "outdoors");
  each("bad knees", (h) => h.energy === "low");
  each("with my little brother", (h) => h.learningCurve === "easy" && !h.ageLegal?.minAge);
  each("long train journey", (h) => h.onTheGo);
  each("car journey with kids", (h) => h.onTheGo);
  each("no talking", (h) => h.social !== "group");
  each("in my bedroom", (h) => h.space === "small" && h.setting !== "outdoors");
  each("after dinner", (h) => !["half-day", "full-day"].includes(h.session) || /night|star/i.test(h.name));
});

test("occasions and aims find fitting hobbies", () => {
  assert.ok(ids("something for my girlfriend i can make").length);
  each("i want to make something for my girlfriend", (h) => h.yields?.includes("give"));
  assert.ok(ids("party games").includes("board-games"));
  assert.ok(ids("something impressive").includes("juggling"));
  assert.ok(ids("something unusual").includes("beachcombing"));
  assert.ok(ids("join a band").includes("community-choir"));
  assert.ok(ids("brain training").includes("crosswords"));
  assert.ok(ids("hand eye coordination").includes("table-tennis"));
  assert.ok(ids("sleepover").includes("board-games"));
  assert.equal(ids("write a book")[0], "fiction-writing");
  assert.equal(ids("learn japanese")[0], "language-learning");
  assert.ok(ids("youtube channel").includes("making-videos"));
  assert.equal(ids("camping trip")[0], "camping");
});

test("leaving home lists the skills to know", () => {
  for (const query of ["moving out", "moving out of home soon"]) {
    const [section] = search(query).sections;
    assert.equal(section.id, "skills");
    assert.ok(section.rows.some((r) => r.id === "personal-budgeting"), query);
  }
});

test("vague asks get ideas, not word matches", () => {
  for (const query of ["something new", "new hobby", "i need a hobby", "on a sunday morning", "on my day off", "no idea"]) {
    assert.ok(search(query).bored, query);
  }
});

test("disability and health words say what is not recorded", () => {
  for (const query of ["wheelchair", "blind", "im deaf", "autistic", "pregnant", "one handed"]) {
    const found = search(query);
    assert.match(found.support?.text || "", /does not record/, query);
    assert.equal(found.sections.length, 0, query);
  }
  assert.ok(ids("blind contour drawing").includes("drawing"));
});

test("every hobby a search names exists", () => {
  const source = fs.readFileSync(new URL("../js/search.js", import.meta.url), "utf8");
  for (const [, list] of source.matchAll(/oneOf\(([^)]*)\)/g)) {
    for (const [, id] of list.matchAll(/"([a-z0-9-]+)"/g)) assert.ok(byId.has(id), id);
  }
});

test("Pick for Me leans towards things a newcomer can start", async () => {
  const { pickContextHobby, pickWeight } = await import("../js/engine.js");
  assert.ok(pickWeight(byId.get("home-cooking")) > pickWeight(byId.get("fragrance-collecting")) * 4);
  const random = Math.random;
  try {
    // Every hobby stays reachable: the ends of the range pick the ends of the pool.
    const pool = ["fragrance-collecting", "home-cooking"].map((id) => byId.get(id));
    for (const [value, id] of [[0, "fragrance-collecting"], [0.999999, "home-cooking"]]) {
      Math.random = () => value;
      assert.equal(pickContextHobby(pool, {}, {}, { maxTime: "any" }).hobby.id, id);
    }
  } finally {
    Math.random = random;
  }
});

test("the quiz match badge has its own line, so kind names are not cut off", async () => {
  const { renderCardHtml } = await import("../js/views/catalog.js");
  const state = { shortlisted: [], active: [], tried: [], compare: [], ratings: {} };
  const html = renderCardHtml({ hobby: byId.get("home-cooking"), quizMatch: { score: 90, reasons: [] } }, state);
  assert.match(html, /<div class="card-match"><span class="badge badge-match"/);
  assert.ok(html.indexOf("badge-match") > html.indexOf("card-tagline"));
});
