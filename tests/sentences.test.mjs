import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { createDefaultState } from "../js/state.js";
import { searchEverything } from "../js/views/home.js";
import { getUsefulItems } from "../js/views/useful.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const hobbies = read("data/hobbies.json");
const interests = read("data/interests.json");
const usefulDoc = read("data/useful.json");
const usefulItems = getUsefulItems(hobbies, usefulDoc);
const funHobbies = hobbies.filter((h) => !(usefulDoc.only || []).includes(h.id));
const find = (query) => searchEverything({ query, hobbies: funHobbies, usefulItems, interests, state: createDefaultState() });
const rows = (query, id = "hobbies") => find(query).sections.find((s) => s.id === id)?.rows || [];

test("a sentence is read for what it asks, not word by word", () => {
  for (const [query, fits] of [
    ["i want to get fit", (h) => ["Sport & Fitness", "Dance & Circus", "Outdoors & Nature"].includes(h.domain) && h.energy !== "low"],
    ["outside with friends", (h) => h.setting === "outdoors" && h.social === "group"],
    ["something creative that is cheap", (h) => ["free", "low"].includes(h.cost)],
    ["something free to do outside", (h) => h.setting === "outdoors" && h.cost === "free"],
  ]) {
    const found = rows(query);
    assert.ok(found.length, `${query}: nothing found`);
    for (const row of found) assert.ok(fits(row.item), `${query}: ${row.name}`);
  }
});

test("the words left over still count, and matter more than a wish nothing fits", () => {
  assert.match(rows("cheap guitar")[0].name, /Guitar/);
  assert.equal(rows("dance fitness")[0].name, "Dance Fitness");
});

test("Irish team sports and exam stress are found", () => {
  for (const [query, id] of [["hurling", "hurling"], ["camogie", "camogie"], ["gaelic football", "gaelic-football"], ["soccer", "soccer"]]) {
    assert.equal(rows(query)[0]?.id, id, query);
  }
  assert.equal(find("exam stress").sections[0].rows[0].id, "exam-stress");
});
