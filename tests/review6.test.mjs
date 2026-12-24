import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareSearch } from "../js/search.js";
import { searchEverything } from "../js/views/home.js";
import { getUsefulItems } from "../js/views/useful.js";

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));
const hobbyData = read("hobbies");
const hobbies = Array.isArray(hobbyData) ? hobbyData : hobbyData.hobbies;
const interests = read("interests");
const usefulItems = getUsefulItems(hobbies, read("useful"));

const home = (query) => searchEverything({ query, hobbies, usefulItems, interests, state: {}, day: "2026-12-24" });
const section = (found, id) => found.sections.find((s) => s.id === id);
const matches = (query) => {
  const search = prepareSearch(hobbies, query);
  return hobbies.filter((h) => search.score(h) > 0);
};

test("real words and Irish places are not corrected into other words", () => {
  for (const query of ["my toddler naps what can i do", "things to do in donegal", "hobbies in letterkenny"]) {
    assert.equal(home(query).corrected, null, query);
  }
});

test("a child's age is read and horror topics stay away", () => {
  const found = home("my kid is 6 what can we do together");
  assert.equal(section(found, "topics"), undefined);
  const ids = matches("my kid is 6 what can we do together");
  assert.ok(ids.length > 5);
  assert.ok(ids.every((h) => h.learningCurve === "easy" && !h.ageLegal?.minAge && h.social !== "solo"));
});

test("busy hands in front of the telly means crafts done with the hands", () => {
  const ids = matches("something for my hands while watching tv").map((h) => h.id);
  assert.ok(ids.includes("knitting") && ids.includes("cross-stitch"), ids.join());
  assert.ok(!ids.includes("butterfly-watching"));
});

test("a broken leg is about sitting still, not about money", () => {
  const found = matches("i broke my leg");
  assert.ok(found.length > 5);
  assert.ok(found.every((h) => h.space === "small" && h.energy === "low"));
  assert.ok(!found.some((h) => h.id === "magnet-fishing"));
  assert.ok(matches("i'm broke").every((h) => h.cost === "free"));
});

test("a Friday night alone offers more than one thing", () => {
  const found = matches("something for when i'm on my own on a friday night");
  assert.ok(found.length > 20, String(found.length));
  assert.ok(found.every((h) => h.social === "solo"));
});

test("a grandad and grandson get things to do together", () => {
  const found = matches("grandad and grandson");
  assert.ok(found.length > 5);
  assert.ok(found.every((h) => h.social !== "solo"));
});

test("moving out and money worries list the skills that help", () => {
  assert.equal(section(home("what should i learn before moving out"), "skills").label, "Worth knowing before you move");
  for (const query of ["stressed about money", "money worries", "i'm in debt"]) {
    assert.equal(section(home(query), "skills").rows[0].id, "personal-budgeting", query);
  }
});

test("quiet for the neighbours never offers a loud instrument", () => {
  const found = matches("play an instrument without annoying the neighbours");
  assert.ok(found.length > 3);
  assert.ok(found.every((h) => h.noise !== "loud"), found.map((h) => h.id).join());
});

test("off the screen means no video games and no screens", () => {
  const gaming = matches("a hobby like gaming but not on a screen").map((h) => h.id);
  assert.ok(gaming.includes("board-games"));
  assert.ok(!gaming.includes("vr-gaming") && !gaming.includes("arcade-gaming"));
  const scroll = matches("stop scrolling");
  assert.ok(scroll.length > 20);
  assert.ok(scroll.every((h) => h.setting !== "on-screen"));
});

test("everyday situations find fitting things", () => {
  assert.ok(matches("study break ideas").every((h) => h.setting !== "on-screen" && h.session !== "half-day"));
  assert.ok(matches("i sit at a desk all day").every((h) => h.energy !== "low"));
  assert.ok(matches("activities for a youth group").length > 5);
  assert.ok(matches("fix my phone screen").some((h) => h.id === "electronics-repair"));
  assert.equal(matches("learn to swim as an adult")[0] && prepareSearch(hobbies, "learn to swim as an adult").partial, undefined);
  assert.ok(matches("learn to swim as an adult").some((h) => h.id === "swimming"));
  for (const query of ["play an instrument", "instrument"]) {
    const found = prepareSearch(hobbies, query);
    for (const id of ["ukulele-guitar", "piano-keyboard", "violin"]) assert.ok(found.score(hobbies.find((h) => h.id === id)) > 5, query);
  }
  const making = prepareSearch(hobbies, "instrument making");
  const score = (id) => making.score(hobbies.find((h) => h.id === id));
  assert.ok(score("instrument-making") > score("violin"));
});

test("Home Cooking picks a dinner first and says how to stay safe", () => {
  const steps = hobbies.find((h) => h.id === "home-cooking").firstTenMinutes;
  assert.match(steps[0], /Pick one easy dinner/);
  assert.match(steps[1], /raw meat/);
  assert.match(steps[1], /never put water on a pan that catches fire/);
});

test("the results page says another quiz can be started", () => {
  const source = readFileSync(new URL("../js/views/quiz.js", import.meta.url), "utf8");
  assert.match(source, /data-quiz-retake="1">Start another quiz</);
});

test("a county on its own, a broken phone and great age are understood", () => {
  assert.ok(matches("galway").length > 50);
  assert.ok(matches("my phone broke").some((h) => h.id === "electronics-repair"));
  assert.ok(matches("someone who is 80").every((h) => h.energy !== "high" && h.learningCurve !== "steep"));
  assert.ok(matches("things to do with my 4 year old").every((h) => h.social !== "solo" && h.learningCurve === "easy"));
});
