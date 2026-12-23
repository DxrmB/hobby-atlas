import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { createDefaultState, createDefaultFilters, sanitizeState, UndoStack, readUrlContext, syncFiltersToUrl } from "../js/state.js";
import { filterAndSortHobbies } from "../js/engine.js";
import { rankForQuiz, quizMisses, quizWhy, pickWildcard, pickQuizTopic, pickQuizSkill, isRestricted, vibeFit, QUIZ_PICKS } from "../js/quiz-rank.js";
import {
  QUIZ_STEPS, MINI_QUIZZES, pruneQuiz, rankHobbies, rankInterests, renderQuizView,
  cleanMiniAnswers, encodeQuizShare, decodeQuizShare,
} from "../js/views/quiz.js";
import { getUsefulItems } from "../js/views/useful.js";

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const all = read("hobbies");
const useful = read("useful");
const interests = read("interests").interests;
const hobbies = all.filter((h) => !useful.only.includes(h.id));
const ids = (entries) => entries.map((e) => e.hobby.id);

// A repeatable spread of answer sets, the way people might really fill the quiz in.
function answerSets(count) {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  return Array.from({ length: count }, () => {
    const draft = {};
    for (const step of QUIZ_STEPS) {
      if (rnd() < (step.extra ? 0.85 : 0.3)) continue;
      const options = typeof step.options === "function" ? step.options(draft) : step.options;
      if (!options.length) continue;
      const value = options[Math.floor(rnd() * options.length)].val;
      draft[step.field] = step.type === "multi" ? [value] : value;
    }
    return pruneQuiz(draft);
  });
}

test("picks never go against an answer, and anything that does is labelled a near miss", () => {
  for (const quiz of answerSets(300)) {
    const { picks, near, fitCount, ranked } = rankForQuiz(hobbies, quiz);
    assert.equal(ranked.length, hobbies.length, "nothing is hidden from the full ranking");
    assert.equal(picks.length, Math.min(QUIZ_PICKS, fitCount), JSON.stringify(quiz));
    for (const entry of picks) assert.deepEqual(quizMisses(entry.hobby, quiz), [], `${entry.hobby.id} ${JSON.stringify(quiz)}`);
    for (const entry of near) assert.ok(quizMisses(entry.hobby, quiz).length > 0);
    assert.ok(picks.length + near.length <= QUIZ_PICKS);
    assert.deepEqual(ids(ranked.slice(0, picks.length + near.length)), ids([...picks, ...near]));
  }
});

test("a cautious newcomer is not handed anything restricted, steep, dear or repetitive", () => {
  for (const vibe of ["any", "chill-unwind", "tactile-hands", "active-body", "sharp-logic"]) {
    for (const maxCost of ["free", "low", "moderate", undefined]) {
      const quiz = pruneQuiz({ vibe, maxCost, social: "solo", noise: "quiet", space: "small" });
      const { picks } = rankForQuiz(hobbies, quiz);
      const label = `${vibe}/${maxCost}`;
      assert.equal(picks.length, QUIZ_PICKS, label);
      for (const { hobby } of picks) {
        assert.ok(!isRestricted(hobby) && hobby.learningCurve !== "steep" && hobby.cost !== "high", `${hobby.id} for ${label}`);
      }
      const subs = picks.map((e) => e.hobby.subdomain).filter(Boolean);
      assert.equal(new Set(subs).size, subs.length, `two of one kind for ${label}: ${subs}`);
    }
  }
});

test("the same answers give the same list; different answers give different ones", () => {
  const quiz = { vibe: "chill-unwind", maxCost: "low" };
  assert.deepEqual(ids(rankForQuiz(hobbies, quiz).ranked), ids(rankForQuiz([...hobbies].reverse(), { maxCost: "low", vibe: "chill-unwind" }).ranked));
  const seen = new Set(answerSets(300).flatMap((q) => ids(rankForQuiz(hobbies, q).picks)));
  assert.ok(seen.size > 200, `only ${seen.size} hobbies ever picked`);
  const byName = [...hobbies].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 6).map((h) => h.id);
  assert.notDeepEqual(ids(rankForQuiz(hobbies, { vibe: "any" }).picks), byName, "ties are not settled by the alphabet");
});

test("Surprise me alone gives easy, well-known picks and no 0% badges in the catalog", () => {
  const { picks } = rankForQuiz(hobbies, { vibe: "any" });
  assert.ok(picks[0].hobby.popularity >= 2);
  assert.ok(picks.every((e) => e.hobby.learningCurve === "easy" && e.hobby.cost !== "high"));
  const state = { ...createDefaultState(), quiz: { vibe: "any" } };
  assert.ok(filterAndSortHobbies(hobbies, state, createDefaultFilters()).every((x) => x.quizMatch === null));
});

test("dismissed hobbies stay out, and an impossible set of answers still shows near misses", () => {
  const quiz = { domains: ["Sport & Fitness"], kinds: ["Target Sports"], maxCost: "free" };
  const result = rankForQuiz(hobbies, quiz);
  assert.equal(result.fitCount, 0);
  assert.equal(result.near.length, QUIZ_PICKS);
  assert.equal(result.near[0].hobby.subdomain, "Target Sports", "a few euro over beats the wrong subject");
  assert.ok(!ids(rankForQuiz(hobbies, quiz, { dismissed: [result.near[0].hobby.id] }).ranked).includes(result.near[0].hobby.id));
});

test("why-lines are short, plain and follow the answers", () => {
  const reading = hobbies.find((h) => h.id === "daily-reading");
  assert.deepEqual(quizWhy(reading, { vibe: "chill-unwind", maxCost: "free", social: "solo" }), ["A quiet way to unwind", "Free to start", "Fine on your own"]);
  for (const quiz of answerSets(100)) {
    for (const { hobby } of rankForQuiz(hobbies, quiz).picks) {
      const why = quizWhy(hobby, quiz);
      assert.ok(why.length >= 1 && why.length <= 3, `${hobby.id}: ${why}`);
      assert.ok(why.every((line) => line.length < 60 && !/undefined|NaN/.test(line)));
    }
  }
  assert.equal(vibeFit(reading, "any"), null);
});

test("the wildcard is easy, from another area, and keeps the practical limits", () => {
  for (const quiz of answerSets(200)) {
    const result = rankForQuiz(hobbies, quiz);
    const picks = [...result.picks, ...result.near];
    const usual = picks.map((e) => e.hobby.domain).concat(quiz.domains || []);
    const wildcard = pickWildcard(result.ranked.slice(picks.length), quiz, usual);
    if (!wildcard) continue;
    assert.ok(!usual.includes(wildcard.domain), wildcard.id);
    assert.ok(wildcard.learningCurve === "easy" && !isRestricted(wildcard));
    assert.deepEqual(quizMisses(wildcard, quiz, { taste: false }), [], `${wildcard.id} ${JSON.stringify(quiz)}`);
  }
});

test("one Useful skill and one Curious topic go with the picks", () => {
  const items = getUsefulItems(all, useful);
  const known = new Map(all.map((h) => [h.id, h]));
  const knitting = known.get("knitting");
  const skill = pickQuizSkill(items, useful.areas, [knitting], { vibe: "tactile-hands", maxCost: "free" }, createDefaultState());
  assert.ok(!skill.item.paid && (!skill.item.hobby || skill.item.hobby.cost === "free"));
  const dismissed = pickQuizSkill(items, useful.areas, [knitting], {}, { dismissed: [skill.item.id] });
  assert.notEqual(dismissed.item.id, skill.item.id);

  const football = known.get("five-a-side-football");
  assert.equal(pickQuizTopic(interests, [football], {}, [], known).topic.id, "football");
  const topic = pickQuizTopic(interests, [knitting], { vibe: "tactile-hands" }, ["football"], known);
  assert.ok(topic.why && topic.topic.id !== "football");
  assert.equal(pickQuizTopic([], [knitting]), null);
});

test("results page: reasons, wildcard, extras and escaping", () => {
  const box = { innerHTML: "" };
  const quiz = { vibe: "chill-unwind", maxCost: "low" };
  const data = { usefulItems: getUsefulItems(all, useful), areas: useful.areas, interests };
  renderQuizView(box, quiz, hobbies, createDefaultState(), { phase: "results" }, data);
  for (const part of ["Why it fits you", "Something different", "Still works for you", "Also for you", "data-open-useful=", "data-open-interest=", "data-quiz-copy-link=\"fun\"", "data-quiz-apply"]) {
    assert.ok(box.innerHTML.includes(part), part);
  }
  assert.ok(!box.innerHTML.includes("% match"));

  const custom = { ...hobbies[0], id: "custom-x", name: "<img src=x>", popularity: 9, subdomain: "<b>" };
  renderQuizView(box, {}, [custom], createDefaultState(), { phase: "results" });
  assert.ok(box.innerHTML.includes("&lt;img") && !box.innerHTML.includes("<img src=x>"));

  renderQuizView(box, {}, hobbies, createDefaultState(), { phase: "step", stepIndex: 0 });
  assert.equal((box.innerHTML.match(/class="quiz-key"/g) || []).length, 5, "each option shows its number key");
});

test("a shared link round-trips every kind of answers", () => {
  for (const quiz of answerSets(200)) {
    if (!Object.keys(quiz).length) continue;
    const back = decodeQuizShare(encodeQuizShare("fun", quiz));
    assert.equal(back.kind, "fun");
    assert.deepEqual(ids(rankHobbies(hobbies, back.answers, {}).picks), ids(rankHobbies(hobbies, quiz, {}).picks));
  }
  const mini = { areas: ["home", "money"], pace: "easy" };
  assert.deepEqual(decodeQuizShare(encodeQuizShare("useful", mini)), { kind: "useful", answers: mini });
  const curious = { themes: ["horror"], tones: ["dark eerie psychological"], depth: "any" };
  assert.deepEqual(decodeQuizShare(encodeQuizShare("curious", curious)), { kind: "curious", answers: curious });
  assert.match(encodeQuizShare("fun", { domains: ["History, Language & Collecting"] }), /^[A-Za-z0-9_-]+$/);
});

test("a tampered link gives nothing or only known answers", () => {
  const code = (value) => Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");
  for (const bad of [null, "", "!!!", "a b", "A".repeat(5000), code("not json"), code("null"), code("[]"), code({ k: "other", a: {} }), code({ k: "fun" }), code({ k: "fun", a: { vibe: "<script>" } }), code({ k: "__proto__", a: {} })]) {
    assert.equal(decodeQuizShare(bad), null, String(bad).slice(0, 30));
  }
  const fun = decodeQuizShare(code({ k: "fun", a: { vibe: "any", domains: ["<b>", "Food & Drink"], settings: ["moon"], maxCost: 5, extra: "x" } }));
  assert.deepEqual(fun.answers, { vibe: "any", domains: ["Food & Drink"] });
  const mini = decodeQuizShare(code({ k: "useful", a: { areas: ["home", "<b>"], pace: "warp", constructor: "x" } }));
  assert.deepEqual(mini.answers, { areas: ["home"] });
  assert.deepEqual(cleanMiniAnswers("useful", null), {});
  assert.deepEqual(cleanMiniAnswers("nope", { areas: ["home"] }), {});
});

test("a shared view never offers to overwrite the saved quiz by accident", () => {
  const box = { innerHTML: "" };
  const state = { ...createDefaultState(), quiz: { vibe: "active-body" } };
  const shared = { kind: "fun", answers: { vibe: "chill-unwind", maxCost: "free" } };
  renderQuizView(box, state.quiz, hobbies, state, { phase: "results", shared });
  assert.ok(box.innerHTML.includes("Shared Matches") && box.innerHTML.includes("Something relaxing"));
  for (const gone of ["data-quiz-apply", "data-quiz-clear", "data-quiz-goto-step"]) assert.ok(!box.innerHTML.includes(gone), gone);
  assert.ok(box.innerHTML.includes("Keep as my answers"));
  renderQuizView(box, state.quiz, hobbies, state, { phase: "results", shared, confirmAdopt: true });
  assert.ok(box.innerHTML.includes("Yes, replace my saved answers"));
});

test("short quiz answers are saved safely: old backups, export/import and undo", () => {
  assert.deepEqual(sanitizeState({ shortlisted: ["lichess"] }).miniQuiz, {});
  const state = createDefaultState();
  const undo = new UndoStack();
  undo.push("before", state);
  const answers = { useful: { areas: ["home"], pace: "easy" }, curious: { themes: ["science"] } };
  state.miniQuiz = structuredClone(answers);
  undo.patch((snap) => { snap.miniQuiz = structuredClone(answers); });
  assert.deepEqual(sanitizeState(JSON.parse(JSON.stringify(state))).miniQuiz, answers);
  assert.deepEqual(undo.pop().state.miniQuiz, answers);
  const hostile = sanitizeState(JSON.parse('{"miniQuiz":{"useful":{"__proto__":"x","areas":[1,"home"],"pace":{}},"curious":7,"other":{}}}')).miniQuiz;
  assert.deepEqual(hostile, { useful: { areas: ["home"] } });

  const box = { innerHTML: "" };
  renderQuizView(box, {}, [], state, { phase: "mood" });
  assert.equal((box.innerHTML.match(/See your last picks/g) || []).length, 2);
});

test("Useful and Curious results say why", () => {
  const box = { innerHTML: "" };
  const data = { usefulItems: getUsefulItems(all, useful), areas: useful.areas, interests };
  const done = (kind) => ({ phase: "mini", kind, stepIndex: MINI_QUIZZES[kind].steps.length });
  renderQuizView(box, {}, [], createDefaultState(), { ...done("useful"), answers: { areas: ["food"], cost: "free" } }, data);
  assert.ok(box.innerHTML.includes("Food &amp; cooking · Free"));
  renderQuizView(box, {}, [], createDefaultState(), { ...done("curious"), answers: { themes: ["horror"], format: "listen" } }, data);
  assert.ok(box.innerHTML.includes("Horror · Has podcasts"));
});

test("Curious ties are not settled by the alphabet, and linked topics are spread out", () => {
  const names = (answers) => rankInterests(interests, {}, answers).map((it) => it.id);
  assert.deepEqual(names({ themes: ["history"] }), names({ themes: ["history"] }));
  const seen = new Set();
  for (const tones of [[], ["light"], ["analytical"]]) {
    for (const format of ["read", "listen", "watch"]) {
      for (const depth of ["easy", "deep"]) names({ tones, format, depth }).forEach((id) => seen.add(id));
    }
  }
  assert.ok(seen.size > 30, `only ${seen.size} topics`);
  const top = rankInterests(interests, {}, {});
  assert.ok(top.every((a) => top.every((b) => !a.relatedInterests?.includes(b.id))), top.map((t) => t.id).join());
});

test("the URL carries shared answers only on the quiz view", () => {
  const before = globalThis.window;
  let url = "";
  globalThis.window = { location: { protocol: "https:", pathname: "/", search: "?view=quiz&answers=abc" }, history: { replaceState: (_s, _t, next) => { url = next; } } };
  try {
    assert.equal(readUrlContext().answers, "abc");
    syncFiltersToUrl(createDefaultFilters(), "quiz", null, null, "", null, "abc");
    assert.equal(url, "/?view=quiz&answers=abc");
    syncFiltersToUrl(createDefaultFilters(), "explore", null, null, "", null, "abc");
    assert.equal(url, "/?view=explore");
  } finally { globalThis.window = before; }
});

test("a custom hobby without home details is not labelled noisy or messy", () => {
  const custom = { id: "custom-y", name: "Mine", domain: "Making, Fixing & Craft", cost: "free", setting: "indoors", social: "solo", setup: "quick", session: "flexible", energy: "low", mentalLoad: "low", learningCurve: "easy", tags: [] };
  assert.deepEqual(quizMisses(custom, { space: "small", noise: "quiet", mess: "clean" }), []);
});

test("Moving around does not call a tasting menu or a gig a workout", () => {
  for (const id of ["tasting-menus", "gig-going", "sand-sculpting"]) {
    const hobby = hobbies.find((h) => h.id === id);
    assert.ok(vibeFit(hobby, "active-body") < 0.65, id);
    assert.ok(!quizWhy(hobby, { vibe: "active-body" }).includes("A proper workout"), id);
  }
  assert.equal(vibeFit(hobbies.find((h) => h.id === "running-c25k"), "active-body"), 1);
});
