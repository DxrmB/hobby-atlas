import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (file) => JSON.parse(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
const useful = read("data/useful.json");
const hobbies = read("data/hobbies.json");

const ticks = [
  ...Object.values(useful.checklists).flat(),
  ...useful.entries.flatMap((e) => e.checklist || []),
];

test("advice on keeping leftovers for days also gives the shorter limit for rice", () => {
  const keeping = ticks.filter((t) => /leftovers/i.test(t.text) && /\bdays\b/i.test(t.text));
  assert.ok(keeping.length >= 2);
  for (const t of keeping) assert.match(t.text, /rice: .*(one hour).*(one day|a day)/i, t.id);
});

test("no step or note suggests starting fluid or a stove in an open tent", () => {
  for (const h of hobbies.filter((x) => x.dailyLife)) {
    const words = [h.summary, ...h.firstTenMinutes].join(" ");
    assert.doesNotMatch(words, /spray a .*starter fluid/i, h.id);
    assert.doesNotMatch(words, /inside a closed tent/i, h.id);
  }
});
