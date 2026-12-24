import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { searchEverything } from "../js/views/home.js";
import { getUsefulItems } from "../js/views/useful.js";

const load = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const catalog = load("hobbies");
const hobbies = Array.isArray(catalog) ? catalog : catalog.hobbies;
const useful = load("useful");
const only = new Set(useful.only || []);
const usefulItems = getUsefulItems(hobbies, useful);
const interests = load("interests");
const search = (query) => searchEverything({
  query, hobbies: hobbies.filter((h) => !only.has(h.id)), usefulItems, interests, state: {}, day: "2026-12-24",
});
const rows = (query, section = "hobbies") => search(query).sections.find((s) => s.id === section)?.rows.map((r) => r.id) || [];

test("ordinary phrases find the obvious hobby first", () => {
  assert.equal(rows("cooking for beginners")[0], "home-cooking");
  assert.equal(rows("learn to cook dinner")[0], "home-cooking");
  assert.ok(rows("drawing dogs").includes("drawing"));
  assert.ok(rows("drawing horses").includes("drawing"));
  assert.ok(rows("i want to earn money").length > 1);
  assert.ok(rows("sew my own clothes").includes("sewing"));
});

test("filler words do not narrow a wish to one odd hobby", () => {
  for (const query of ["something for a 13 year old girl", "quiet thing for night time", "cheap creative thing for a teenager"]) {
    assert.ok(search(query).sections[0].id === "hobbies" && search(query).sections[0].total > 50, query);
  }
});

test("aims that no hobby is named after still get answers", () => {
  for (const query of ["i am shy", "best hobby for adhd", "adrenaline", "less time on my phone", "first date ideas", "i want to be stronger", "run a marathon", "meditation"]) {
    assert.ok(rows(query).length, query);
    assert.equal(search(query).corrected, null, query);
  }
});

test("a partial match says so, and nonsense still finds nothing", () => {
  assert.equal(search("drawing dogs").partial, true);
  assert.ok(!search("home cooking").partial);
  assert.equal(search("zzqx blorp").sections.length, 0);
});

test("the weekly idea holds for the week, stays after it is done, then moves on", async () => {
  const { chooseWeeklyTry, weekStart, weeklyReminderFile } = await import("../js/views/home.js");
  assert.equal(weekStart("2026-12-24"), "2026-12-21");
  assert.equal(weekStart("2026-12-27"), "2026-12-21");
  assert.equal(weekStart("2026-12-28"), "2026-12-28");
  const first = chooseWeeklyTry({ hobbies, state: {}, day: "2026-12-22" });
  const done = { tried: [first.hobby.id], sessions: [{ hobbyId: first.hobby.id, date: "2026-12-23" }] };
  const later = chooseWeeklyTry({ hobbies, state: done, day: "2026-12-26" });
  assert.equal(later.hobby.id, first.hobby.id);
  assert.equal(later.done, true);
  assert.notEqual(chooseWeeklyTry({ hobbies, state: done, day: "2027-01-05" }).hobby.id, first.hobby.id);
  assert.match(weeklyReminderFile("2026-12-24", "https://example.org/"), /DTSTART:20261228T180000\r\n/);
});

test("a newcomer's starters are easy, cheap, safe and need no venue", async () => {
  const { pickStarters } = await import("../js/views/catalog.js");
  const { filterAndSortHobbies } = await import("../js/engine.js");
  const { createDefaultState, createDefaultFilters } = await import("../js/state.js");
  const items = filterAndSortHobbies(hobbies, createDefaultState(), createDefaultFilters(), interests);
  const starters = pickStarters(items).map((item) => item.hobby || item);
  assert.equal(starters.length, 12);
  assert.ok(starters.every((h) => h.learningCurve === "easy" && !h.location?.required && ["free", "low"].includes(h.cost)));
});
