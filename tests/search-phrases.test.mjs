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
