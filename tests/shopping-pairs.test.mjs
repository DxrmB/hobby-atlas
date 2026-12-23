import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8"));
const shopping = read("shopping.json");
const pairs = read("pairs.json");

const labelsFor = (hobbyId) => shopping.hobbies[hobbyId].map((e) => shopping.items[e.item]).join(" | ").toLowerCase();

test("shopping lists keep the safety items their hobby cannot start without", () => {
  const needed = {
    "chainsaw-carving": [/chaps|trousers/, /helmet.*ear/, /chainsaw safety boots/, /chainsaw gloves/],
    "boat-building": [/gloves/, /safety glasses/, /a2\/p3/],
    "knife-making": [/safety glasses/, /a2\/p3/],
    "concrete-casting": [/safety glasses/, /gloves/, /dust mask/],
    "cnc-routing": [/safety glasses/, /dust mask/],
    "stone-carving": [/safety glasses/, /ffp3/],
    "enamelling": [/safety glasses/],
  };
  for (const [hobbyId, patterns] of Object.entries(needed)) {
    for (const pattern of patterns) assert.match(labelsFor(hobbyId), pattern, hobbyId);
  }
});

test("shopping lists include what you need to use the main purchase", () => {
  assert.match(labelsFor("vinyl-records"), /speakers/);
  assert.match(labelsFor("card-making"), /stamps/);
});

test("shopping labels and pairing ideas avoid US-only or trade shorthand", () => {
  const jargon = /\b(thrift(ed)?|skillet|lumber|alligator|cardstock|p100|n95)\b/i;
  for (const label of Object.values(shopping.items)) assert.doesNotMatch(label, jargon);
  for (const list of Object.values(pairs)) {
    for (const { idea } of list) assert.doesNotMatch(idea, jargon);
  }
});

test("pairing partners are hobbies a hobby page can show", () => {
  // Useful-only hobbies are left out of the For fun lookup, so a card for one never renders.
  const only = new Set(read("useful.json").only);
  for (const [hobbyId, list] of Object.entries(pairs)) {
    assert.ok(!only.has(hobbyId), hobbyId);
    for (const { id } of list) assert.ok(!only.has(id), `${hobbyId} -> ${id}`);
  }
});
