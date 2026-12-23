import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { splitSafety } from "../js/utils.js";

const raw = JSON.parse(fs.readFileSync(new URL("../data/hobbies.json", import.meta.url), "utf8"));
const hobbies = Array.isArray(raw) ? raw : raw.hobbies;
const byId = new Map(hobbies.map((h) => [h.id, h]));

test("every sport and dance hobby tagged safety has a Stay safe box", () => {
  const missing = hobbies
    .filter((h) => h.tags?.includes("safety") && ["Sport & Fitness", "Dance & Circus"].includes(h.domain))
    .filter((h) => !splitSafety(h.summary).note)
    .map((h) => h.id);
  assert.deepEqual(missing, []);
});

test("airsoft claims no statutory minimum age (the under-16 sale ban is not commenced)", () => {
  const { ageLegal } = byId.get("airsoft");
  assert.ok(!("minAge" in ageLegal));
  assert.doesNotMatch(ageLegal.note, /under 16/);
});
