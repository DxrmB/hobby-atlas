import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8"));
const hobbies = new Map(read("hobbies.json").map((h) => [h.id, h]));
const shopping = read("shopping.json");
const price = (id, item) => shopping.hobbies[id].find((e) => e.item === item)?.eur;

test("a price quoted in a cost note matches the shopping list", () => {
  const quoted = [
    ["paramotoring", /€(\d+) a day/, "paramotor-training-package"],
    ["machine-embroidery", /about €(\d+) new/, "entry-4x4-embroidery-machine"],
    ["e-bike-building", /motor kit starts around €(\d+)/, "e-bike-motor-kit"],
    ["handpan", /start around €(\d+) new/, "steel-handpan-with-case"],
  ];
  for (const [id, pattern, item] of quoted) {
    const match = hobbies.get(id).costBreakdown.note.match(pattern);
    assert.ok(match, `${id}: note quotes no price`);
    assert.equal(Number(match[1]), price(id, item), id);
  }
});

test("starter text prices for handpan and wet plate sit inside the startup range", () => {
  for (const id of ["handpan", "wet-plate-photography"]) {
    const { costBreakdown: cost, gearTiers } = hobbies.get(id);
    const [, low, high] = gearTiers.starter[0].match(/\((?:~|about )€(\d+)(?:–(\d+))?/);
    assert.ok(Number(low) >= cost.startupEurMin && Number(high ?? low) <= cost.startupEurMax,
      `${id}: ${low}–${high ?? low} against ${cost.startup}`);
  }
});

test("scrambling and via ferrata shop for the same shoes at the same price", () => {
  assert.ok(price("scrambling", "trail-shoes") > 0);
  assert.equal(price("scrambling", "trail-shoes"), price("via-ferrata", "trail-shoes"));
});
