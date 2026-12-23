import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { createDefaultState } from "../js/state.js";
import {
  searchEverything, describeHomeSearch, readHomeAsk, renderHomeView, homeHobbyPool, chooseHomeIdeas,
} from "../js/views/home.js";
import { getUsefulItems } from "../js/views/useful.js";
import { interestPickKind } from "../js/views/interests.js";

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const hobbies = read("hobbies");
const interests = read("interests");
const useful = read("useful");
const usefulItems = getUsefulItems(hobbies, useful);
const funHobbies = hobbies.filter((h) => !useful.only.includes(h.id));
const look = (query, state = createDefaultState()) => searchEverything({
  query, hobbies: funHobbies, usefulItems, interests, state, day: "2026-12-23",
});
const byId = new Map(hobbies.map((h) => [h.id, h]));

test("something for the bus gets podcasts to open and things to do on the way", () => {
  for (const query of ["something to listen to on the bus", "on the bus", "podcasts for the bus", "bored on the bus"]) {
    const found = look(query);
    assert.equal(found.ready.length, 3, query);
    assert.ok(found.ready.every((r) => r.pick.format === "podcast" && !r.pick.hub), query);
    assert.equal(new Set(found.ready.map((r) => r.interest.id)).size, 3, "one per topic");
    assert.equal(found.sections.length, 1);
    assert.ok(found.sections[0].rows.every((r) => byId.get(r.id).onTheGo), query);
    assert.equal(found.sections[0].all.preset, "onTheGo");
    assert.equal(describeHomeSearch(found), "3 things to listen to");
  }
});

test("something to watch or read offers picks of that kind above the topics", () => {
  for (const [query, kind] of [["something to watch tonight", "watch"], ["find me something to read", "read"]]) {
    const found = look(query);
    assert.ok(found.ready.length, query);
    assert.ok(found.ready.every((r) => interestPickKind(r.pick) === kind), query);
    assert.deepEqual(found.sections.map((s) => s.id), ["topics"], query);
  }
});

test("hidden and finished picks are not offered again", () => {
  const first = look("something to watch").ready;
  const state = createDefaultState();
  state.interests.dismissed = [first[0].interest.id];
  state.interests.finished = [first[1].url];
  const next = look("something to watch", state).ready;
  assert.ok(!next.some((r) => r.interest.id === first[0].interest.id || r.url === first[1].url));
});

test("saying how long you are bored for picks ideas of that length", () => {
  for (const [query, time] of [
    ["I'm bored for the next hour", "hour"], ["i have an hour", "hour"], ["half an hour to kill", "hour"],
    ["ive got 10 minutes", "short"], ["bored all afternoon", "long"], ["bored", "any"],
  ]) {
    const found = look(query);
    assert.equal(found.bored, true, query);
    assert.equal(found.time, time, query);
  }
  const box = { innerHTML: "" };
  renderHomeView(box, {
    state: createDefaultState(), hobbies, usefulItems, interests, query: "bored for an hour", found: look("bored for an hour"),
    ideas: { hobby: byId.get("lichess"), skill: null, pick: null },
  });
  assert.match(box.innerHTML, /An hour to fill/);
  assert.match(box.innerHTML, /data-open-hobby="lichess"/);
  assert.match(box.innerHTML, /data-home-go="explore"/, "the three doors are still there");
});

test("wanting to get good at something offers hobbies that never run out", () => {
  for (const query of ["what could I get really good at", "something to master", "get good at something"]) {
    const found = look(query);
    const [section] = found.sections;
    assert.ok(section.rows.length >= 3, query);
    for (const row of section.rows) {
      const h = byId.get(row.id);
      assert.equal(h.skillCeiling, "infinite", row.id);
      assert.ok(["free", "low"].includes(h.cost), `${row.id} is cheap to begin`);
      assert.ok(!h.needsCar && !h.location?.required && !h.ageLegal, row.id);
    }
    assert.equal(section.all.preset, "infinite");
  }
  // Naming the thing searches for it.
  assert.ok(look("get good at chess").sections[0].rows.some((r) => r.id === "lichess"));
});

test("ordinary searches are not mistaken for sentences", () => {
  for (const query of ["music", "watch", "bus", "listen", "board games", "afternoon tea", "bird watching", "reading"]) {
    assert.equal(readHomeAsk(query), null, query);
  }
});

test("everyday words for money and mending find the right thing", () => {
  const free = look("something with no money").sections.find((s) => s.id === "hobbies");
  assert.ok(free.rows.length && free.rows.every((r) => byId.get(r.id).cost === "free"));
  assert.equal(look("fix my bike").sections[0].rows[0].id, "bicycle-maintenance");
});

test("with no time chosen, the idea fits an ordinary evening", () => {
  const state = createDefaultState();
  const pool = homeHobbyPool(hobbies, state, "any");
  assert.ok(pool.every((h) => h.session === "flexible" || h.session === "short"));
  // Over two months, nothing that needs a town, a club or people to organise comes up.
  const ideas = Array.from({ length: 60 }, (_, i) => chooseHomeIdeas({
    hobbies: funHobbies, usefulItems, interests, state, day: `2027-02-${i}`,
  }).hobby.id);
  for (const id of ["thrift-value-hunting", "volunteering", "hosting-dinner-parties", "book-clubs", "street-art-hunting"]) {
    assert.ok(!ideas.includes(id), id);
  }
});
