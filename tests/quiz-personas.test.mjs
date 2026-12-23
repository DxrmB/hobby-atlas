// Believable people and what the quizzes hand them. Each test pins one thing
// that went wrong for someone.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { rankForQuiz, quizMisses, quizWhy, vibeFit } from "../js/quiz-rank.js";
import { pruneQuiz, rankUseful } from "../js/views/quiz.js";
import { getUsefulItems } from "../js/views/useful.js";

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const all = read("hobbies");
const useful = read("useful");
const hobbies = all.filter((h) => !useful.only.includes(h.id));
const byId = (id) => hobbies.find((h) => h.id === id);
const shown = (result) => [...result.picks, ...result.near].map((e) => e.hobby);
const run = (answers) => rankForQuiz(hobbies, pruneQuiz(answers));

test("asking for something at home does not offer pubs, halls or churches", () => {
  const eoin = { vibe: "chill-unwind", domains: ["Music & Performance"], settings: ["indoors"], maxCost: "moderate", social: "solo", session: "short", space: "small", noise: "quiet" };
  for (const answers of [eoin, { vibe: "any", settings: ["indoors"], social: "group" }, { vibe: "sharp-logic", settings: ["indoors", "on-screen"], social: "group", maxCost: "free" }]) {
    for (const h of run(answers).picks.map((e) => e.hobby)) {
      assert.ok(!(h.setting === "indoors" && (h.space === "big" || h.location?.required)), `${h.id} for ${JSON.stringify(answers)}`);
    }
  }
  const quizNight = byId("pub-quizzes-trivia");
  assert.ok(quizMisses(quizNight, { settings: ["indoors"] }).length);
  assert.ok(quizMisses(byId("organ"), { venue: "home" }).length, "an organ is in a church");
  // Someone who also picked Outside, or wants to go somewhere, is happy to leave home.
  assert.deepEqual(quizMisses(quizNight, { settings: ["indoors", "outdoors"] }), []);
  assert.deepEqual(quizMisses(quizNight, { settings: ["indoors"], venue: "venue" }), []);
  assert.ok(!quizWhy(quizNight, { settings: ["indoors", "outdoors"] }).includes("At home, no screen needed"));
});

test("someone who wants company gets things done together first, and honest reasons", () => {
  const conor = { vibe: "any", maxCost: "low", social: "group", session: "block" };
  const picks = run(conor).picks.map((e) => e.hobby);
  assert.ok(picks.filter((h) => h.social === "group").length >= 4, picks.map((h) => h.id).join());
  assert.ok(!picks.some((h) => h.id === "coding-side-projects" || h.id === "monkeytype"));
  const either = byId("strength-training");
  assert.ok(!quizWhy(either, { social: "group" }).includes("Done with other people"));
  assert.ok(quizWhy(either, { social: "group" }).includes("Can be done with others"));
});

test("Moving around, gently, is walking, tai chi or bowls", () => {
  const nora = { vibe: "active-body", settings: ["indoors", "outdoors"], maxCost: "low", social: "group", session: "block", intensity: "low" };
  const picks = run(nora).picks.map((e) => e.hobby);
  assert.equal(picks[0].id, "daily-walking");
  assert.ok(picks.filter((h) => h.energy === "low").length >= 5, picks.map((h) => h.id).join());
  assert.ok(!picks.some((h) => h.id === "sound-baths" || h.id === "paddleboarding"));
  assert.ok(vibeFit(byId("tai-chi"), "active-body", "low") > vibeFit(byId("paddleboarding"), "active-body", "low"));
  assert.ok(quizWhy(byId("lawn-bowls"), nora).includes("Gentle movement"));
  assert.deepEqual(quizMisses(byId("tai-chi"), { settings: ["indoors", "outdoors"] }), [], "a mix of the two is fine");
  assert.ok(quizMisses(byId("tai-chi"), { settings: ["outdoors"] }).length);
});

test("the Useful quiz never ends empty just because an area has nothing free", () => {
  const items = getUsefulItems(all, useful);
  for (const area of Object.keys(useful.areas)) {
    assert.ok(rankUseful(items, useful.areas, {}, { areas: [area], cost: "free" }).length, area);
  }
});

test("asking for company does not push out walking or trampolining", () => {
  assert.ok(shown(run({ vibe: "any", settings: ["outdoors"], maxCost: "free", social: "group", session: "block" })).some((h) => h.id === "daily-walking"));
  assert.ok(shown(run({ vibe: "active-body", maxCost: "low", social: "group", session: "short", intensity: "medium" })).some((h) => h.id === "trampolining"));
});
