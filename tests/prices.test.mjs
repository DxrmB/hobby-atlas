import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8"));
const hobbies = new Map(read("hobbies.json").map((h) => [h.id, h]));
const shopping = read("shopping.json");

test("the same respirator has the same price in every shopping list", () => {
  const prices = Object.values(shopping.hobbies)
    .flat()
    .filter((e) => e.item === "half-mask-respirator-with-organic-vapour-p100-cartridges")
    .map((e) => e.eur);
  assert.ok(prices.length > 1);
  assert.equal(new Set(prices).size, 1, prices.join(", "));
});

test("a hobby that needs a purchase does not say it is free to start", () => {
  const orienteering = hobbies.get("orient-map-compass");
  assert.ok(orienteering.costBreakdown.startupEurMin > 0);
  assert.notEqual(orienteering.cost, "free");
});

test("whole-kit prices in starter gear text sit inside the startup range", () => {
  // Only hobbies whose text quotes a price for the whole kit; others quote single items.
  const quoted = [
    "airbrushing", "banjo", "bodhran", "cajon", "djing", "flute", "game-hunting", "graffiti-art",
    "instant-photography", "instrument-making", "knife-making", "lap-steel-guitar", "live-looping",
    "mandolin", "modular-synths", "reptile-keeping", "violin",
  ];
  const number = (s) => Number(s.replaceAll(",", ""));
  for (const id of quoted) {
    const { costBreakdown: cost, gearTiers } = hobbies.get(id);
    const match = gearTiers.starter[0].match(/\((?:~|about )?€([\d,]+)(?:–([\d,]+))?/);
    assert.ok(match, `${id}: no price in starter text`);
    const low = number(match[1]);
    const high = match[2] ? number(match[2]) : low;
    // "~" figures are rounded, so allow 5% either side.
    assert.ok(low >= cost.startupEurMin * 0.95 && high <= cost.startupEurMax * 1.05,
      `${id}: text says €${low}–${high}, startup is ${cost.startup}`);
  }
});
