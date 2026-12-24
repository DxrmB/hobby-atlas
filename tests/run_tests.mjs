import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

import {
  DOMAIN_META, SETUP_LABELS, SESSION_LABELS, LEARNING_CURVE_LABELS,
  WEATHER_LABELS, ACCESS_LABELS, formatAgeLegalBadge,
  escapeHtml, safeUrl, SUBDOMAINS, trapTarget, restoreFocusKey,
} from "../js/utils.js";
import { buildShoppingList, getTopRecommendations } from "../js/engine.js";
import {
  getUsefulItems, getUsefulProgress, searchUsefulItems, renderUsefulView, renderUsefulDrawer,
} from "../js/views/useful.js";
import { ICONS, getHobbyIconName, renderIcon, renderHobbyIconTile } from "../js/icons.js";
import {
  createDefaultState, createDefaultFilters, sanitizeState, UndoStack, isBackup, MAX_RECENT_PICKS,
  sanitizeBudget, applyUrlToFilters, syncFiltersToUrl,
} from "../js/state.js";
import {
  scoreHobbyForQuiz, computeSimilarityMap, computeAffinityMap, filterAndSortHobbies,
  getHobbyCostBreakdown, getHobbyGearTiers, getHobbyMomentum, pickContextHobby,
  SIMILARITY_MIN_SCORE, SIMILARITY_MAX_RESULTS, matchesSettingFilter, canStartWithOwned,
} from "../js/engine.js";
import { searchRelevance } from "../js/search.js";
import {
  renderDetailDrawer,
  EXPLORE_PAGE_SIZE, renderDomainStrip, renderActiveFilterPills,
  renderCardHtml, renderListHtml, renderSubdomainStrip, renderCatalog, renderNearbyResultsHtml, renderCompareModalBody,
} from "../js/views/catalog.js";
import { renderBenchView } from "../js/views/bench.js";
import { QUIZ_STEPS, CORE_STEPS, nextQuizStep, prevQuizStep, pruneQuiz, MINI_QUIZZES, rankUseful, rankInterests, TEASER_MIN_ANSWERS, getQuizDraft, countAnsweredQuizSteps, renderQuizView } from "../js/views/quiz.js";
import {
  createInterestFilters, getInterestStatus, filterInterests,
  renderInterestRowHtml, renderInterestCardHtml, renderInterestsView, countKnown,
} from "../js/views/interests.js";
import {
  findNearbyVenues,
  isValidLocation, isShopLocation, haversineKm, formatDistance, formatRadius, buildOverpassQuery, overpassEndpoints,
  buildMapLinks, matchesLocationFilter,
} from "../js/location.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const hobbies = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hobbies.json"), "utf8"));
const interests = JSON.parse(fs.readFileSync(path.join(ROOT, "data/interests.json"), "utf8"));
// The app itself: js/main.js and the modules it was split into.
const APP_SOURCES = ["js/main.js", ...fs.readdirSync(path.join(ROOT, "js/app")).filter((f) => f.endsWith(".js")).map((f) => `js/app/${f}`)];
const readAppSource = () => APP_SOURCES.map((rel) => fs.readFileSync(path.join(ROOT, rel), "utf8")).join("\n");

test("catalog has unique ids, expected scale, and bucketed timing/curve schema", () => {
  assert.ok(hobbies.length >= 200, `expected >= 200 hobbies, got ${hobbies.length}`);
  const ids = new Set();
  const validSetup = new Set(["quick", "prep", "heavy"]);
  const validSession = new Set(["flexible", "short", "block", "half-day", "full-day"]);
  const validCurve = new Set(["easy", "moderate", "steep"]);
  for (const h of hobbies) {
    assert.ok(h.id && !ids.has(h.id), `duplicate or missing id: ${h.id}`);
    ids.add(h.id);
    assert.ok(validSetup.has(h.setup), `invalid setup ${h.setup} on ${h.id}`);
    assert.ok(validSession.has(h.session), `invalid session ${h.session} on ${h.id}`);
    assert.ok(validCurve.has(h.learningCurve), `invalid learningCurve ${h.learningCurve} on ${h.id}`);
    assert.equal("setupMinutes" in h, false, `legacy setupMinutes on ${h.id}`);
    assert.equal("sessionMinutes" in h, false, `legacy sessionMinutes on ${h.id}`);
  }
});

test("utils escapeHtml, safeUrl, and labels", () => {
  assert.equal(escapeHtml(`<img src="x" onerror='alert(1)'> &`), "&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp;");
  assert.equal(safeUrl("https://example.com/a?b=1"), "https://example.com/a?b=1");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,test"), "");
  assert.ok(SETUP_LABELS.quick && SETUP_LABELS.prep && SETUP_LABELS.heavy);
  assert.ok(SESSION_LABELS.flexible && SESSION_LABELS.short && SESSION_LABELS.block && SESSION_LABELS["half-day"] && SESSION_LABELS["full-day"]);
  assert.ok(LEARNING_CURVE_LABELS.easy && LEARNING_CURVE_LABELS.moderate && LEARNING_CURVE_LABELS.steep);
});

test("engine filtering and similarity ranking", () => {
  const state = createDefaultState();

  const flexibleOnly = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), session: "flexible" });
  assert.ok(flexibleOnly.some((x) => x.hobby.id === "lichess"), "flexible filter should include Chess");
  assert.ok(!flexibleOnly.some((x) => x.hobby.id === "bouldering"), "flexible filter should exclude block hobbies");
  assert.ok(!flexibleOnly.some((x) => x.hobby.id === "metal-detecting"), "flexible filter should exclude half-day hobbies");

  const similar = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), similarTo: "nandgame" });
  assert.equal(similar[0].hobby.id, "nandgame");
  assert.ok(similar.length > 5);
  assert.ok(computeSimilarityMap(hobbies[0], hobbies).size > 5);

  const quiz = getQuizDraft(state);
  const scored = scoreHobbyForQuiz(hobbies[0], quiz);
  assert.ok(scored.score >= 0 && scored.score <= 100);

});

test("state defaults, sanitization, and undo stack", () => {
  const def = createDefaultState();
  assert.equal(def.theme, "light");
  assert.equal(def.timerSound, true);
  assert.deepEqual(def.compare, []);
  assert.deepEqual(def.savedPresets, []);

  const san = sanitizeState({
    theme: "dark",
    viewLayout: "compact",
    timerSound: false,
    compare: ["a", "b", "c", "d", "e", "b"],
    savedPresets: [{ id: "p1", label: "Quick", patch: { cost: "free" } }, { bad: true }],
    custom: [{ id: "custom-1", name: "Old Custom", setupMinutes: 15, sessionMinutes: [60, 120] }],
    quiz: { maxSetup: 10, maxCost: "low" },
  });
  assert.equal(san.theme, "dark");
  assert.equal(san.viewLayout, "list");
  assert.equal(sanitizeState({ viewLayout: "table" }).viewLayout, "list");
  assert.equal(sanitizeState({ viewLayout: "unknown" }).viewLayout, "grid");
  assert.equal(san.timerSound, false);
  assert.deepEqual(san.compare, ["a", "b", "c", "d"]);
  assert.equal(san.savedPresets.length, 1);
  assert.equal(san.custom[0].setup, "prep");
  assert.equal(san.custom[0].session, "block");
  assert.equal(san.custom[0].learningCurve, "easy");
  assert.equal("setupMinutes" in san.custom[0], false);
  assert.equal("sessionMinutes" in san.custom[0], false);
  assert.equal(san.quiz.maxSetup, "prep");

  const undo = new UndoStack();
  undo.push("one", def);
  const popped = undo.pop();
  assert.equal(popped.label, "one");
  assert.equal(undo.pop(), null);
});

test("hobby drawer shows all per-hobby data", () => {
  const els = {};
  const prevDocument = globalThis.document;
  globalThis.document = { getElementById: (id) => (els[id] ||= { innerHTML: "" }) };
  const hobby = hobbies.find((h) => h.id === "nandgame");
  renderDetailDrawer(hobby, hobbies, createDefaultState());
  globalThis.document = prevDocument;
  const html = els["drawer-body"].innerHTML;
  const { gearTiers: g, costBreakdown: c } = hobby;
  for (const text of [...g.starter, ...g.skipOrBorrow, ...g.upgrade, c.monthly, c.note, hobby.typicalWeek, hobby.firstMilestone, ...hobby.nextSteps, ...hobby.firstTenMinutes]) {
    assert.ok(html.includes(escapeHtml(text)), `drawer should show: ${text}`);
  }
});

test("hobby drawer groups guide links by level", () => {
  const els = {};
  const prevDocument = globalThis.document;
  globalThis.document = { getElementById: (id) => (els[id] ||= { innerHTML: "" }) };
  const base = hobbies.find((h) => h.id === "nandgame");
  const draw = (resources) => {
    renderDetailDrawer({ ...base, resources }, hobbies, createDefaultState());
    return els["drawer-body"].innerHTML;
  };
  const link = (label, level) => ({ label, url: `https://example.com/${label}`, level });
  const levelled = draw([link("adv", "advanced"), link("extra"), link("site", "tool"), link("go", "further"), link("first", "start")]);
  const flat = draw([link("plain")]);
  globalThis.document = prevDocument;
  const order = ["Start here", ">first ", "Go further", ">go ", "Advanced", ">adv ", "Tools & sites", ">site ", "Also", ">extra "].map((t) => levelled.indexOf(t));
  assert.ok(order.every((pos, i) => pos > (order[i - 1] ?? -1)), `unexpected order: ${order}`);
  assert.ok(flat.includes(">plain "));
  assert.ok(!flat.includes("Start here"));
  assert.ok(!flat.includes("Tools & sites"));
});

test("views render cleanly and escape untrusted content", () => {
  const state = {
    ...createDefaultState(),
    shortlisted: [hobbies[0].id, hobbies[1].id],
    active: [hobbies[3].id],
    tried: [hobbies[2].id],
    compare: [hobbies[0].id, hobbies[1].id],
    savedPresets: [{ id: "sp-1", label: "My <Preset>", patch: { cost: "free" } }],
    stepsDone: { [hobbies[0].id]: [0] },
    ratings: { [hobbies[0].id]: 5 },
    sessions: [{ id: "s1", hobbyId: hobbies[0].id, date: "2026-12-18", minutes: 25, rating: 5, note: "<script>xss</script>" }],
  };

  const domBox = { innerHTML: "" };
  renderDomainStrip(domBox, hobbies, state, "all");
  for (const meta of Object.values(DOMAIN_META)) {
    assert.ok(domBox.innerHTML.includes(escapeHtml(meta.short)));
  }

  const pillsBox = { innerHTML: "" };
  renderActiveFilterPills(pillsBox, { ...createDefaultFilters(), location: "anywhere", similarTo: "nandgame" }, hobbies);
  assert.ok(pillsBox.innerHTML.includes("Do anywhere"));
  assert.ok(pillsBox.innerHTML.includes("Similar to: NandGame"));
  assert.ok(!pillsBox.innerHTML.includes("save-filter-view-btn"));

  const items = filterAndSortHobbies(hobbies, state, createDefaultFilters());
  const firstHobbyItem = items.find((x) => x.hobby.id === hobbies[0].id);
  assert.ok(firstHobbyItem);
  const card = renderCardHtml(firstHobbyItem, state);
  assert.ok(card.includes('data-action="compare"'));
  assert.ok(card.includes('aria-pressed="true"'));
  assert.ok(card.includes("hobby-icon-tile"), "card should render inline SVG hobby icon tile");
  assert.ok(!card.includes("card-cover"), "card should not render removed cover placeholder");
  assert.ok(!card.includes("cover-glyph"), "card should not render removed cover glyph");

  const list = renderListHtml(items.slice(0, 3), state);
  assert.ok(list.includes("hobby-list"));
  assert.ok(list.includes("hobby-list-row"));
  const listed = escapeHtml(items[0].hobby.name);
  assert.ok(list.includes(`aria-label="Compare ${listed}"`));
  assert.ok(list.includes(`aria-label="Save ${listed}"`));
  assert.ok(list.includes(`aria-label="Mark ${listed} tried"`));
  assert.ok(list.includes(`aria-label="Hide ${listed}"`));
  assert.ok(!list.includes("badge-match"), "list should hide Quiz Match % when no quiz profile exists");

  const quizState = { ...state, quiz: { maxCost: "free", settings: ["on-screen", "indoors"], social: "solo" } };
  const quizItems = filterAndSortHobbies(hobbies, quizState, createDefaultFilters());
  const boulderingItem = quizItems.find((x) => x.hobby.id === "bouldering");
  const chessItem = quizItems.find((x) => x.hobby.id === "lichess");
  const listWithNotable = renderListHtml([boulderingItem, chessItem], quizState);
  assert.ok(listWithNotable.includes("Heavy setup"));
  assert.ok(listWithNotable.includes("1–3h"));
  assert.ok(listWithNotable.includes("Physical"));
  assert.ok(listWithNotable.includes("High focus"));
  assert.ok(!listWithNotable.includes("Quick (<10m)"));
  assert.ok(!listWithNotable.includes("Flexible"));
  assert.ok(!listWithNotable.includes("Stop any time"));
  assert.ok(listWithNotable.includes("badge-match"), "list should show Quiz Match % when quiz profile exists");

  const cmpBox = { innerHTML: "" };
  renderCompareModalBody(cmpBox, hobbies.slice(0, 3), state);
  assert.ok(cmpBox.innerHTML.includes("compare-best"));

  const benchBox = { innerHTML: "" };
  renderBenchView(benchBox, hobbies, state, "all");
  assert.ok(benchBox.innerHTML.includes("Doing now ("));
  assert.ok(benchBox.innerHTML.includes("You might also like"));
  assert.ok(benchBox.innerHTML.includes("data-edit-session"));
  assert.ok(!benchBox.innerHTML.includes("Projects &amp; Milestones"), "streamlined Bench omits Projects CRUD");
  assert.ok(!benchBox.innerHTML.includes("Gear Inventory &amp; Budget"), "streamlined Bench omits Gear Inventory CRUD");
  assert.ok(!benchBox.innerHTML.includes("Streak-Free Mode"), "streamlined Bench omits streak-free toggle");
  assert.ok(!benchBox.innerHTML.includes("<script>xss</script>"));
  assert.ok(benchBox.innerHTML.includes("&lt;script&gt;xss&lt;/script&gt;"));

  const quizBox = { innerHTML: "" };
  renderQuizView(quizBox, getQuizDraft(state), hobbies, state);
  assert.ok(!quizBox.innerHTML.includes("data-quiz-compare-top"), "unanswered step 1 hides teaser Compare Top 3 box");
  assert.ok(!quizBox.innerHTML.includes('aria-pressed="true"'), "step 1 has no pre-selected answer");
  assert.ok(quizBox.innerHTML.includes("quiz-stage"), "default quiz without saved profile should show guided step stage");
  assert.ok(quizBox.innerHTML.includes("in the mood for"), "a new quiz opens on the mood question");
  assert.deepEqual([...quizBox.innerHTML.matchAll(/data-quiz-mood="(\w+)"/g)].map((m) => m[1]), ["fun", "useful", "curious"]);

  const answeredDraft = { maxCost: "free", social: "solo", settings: ["indoors"] };
  renderQuizView(quizBox, answeredDraft, hobbies, state, { phase: "step", stepIndex: 2 });
  assert.ok(quizBox.innerHTML.includes("data-quiz-compare-top"), "teaser appears once enough steps are answered");

  const quizWithProfile = { ...state, quiz: answeredDraft };
  renderQuizView(quizBox, getQuizDraft(quizWithProfile), hobbies, quizWithProfile);
  assert.ok(quizBox.innerHTML.includes("quiz-results"), "quiz with saved profile should show results showcase");
  assert.ok(quizBox.innerHTML.includes("data-quiz-dismiss"));
  assert.ok(quizBox.innerHTML.includes("data-quiz-compare-top"));
  assert.ok(quizBox.innerHTML.includes("hobby-icon-tile"));
});

test("HobbyStack-inspired features: rejections, cost/gear tiers, momentum, saved legacy data, and context picker", () => {
  const byId = new Map(hobbies.map((h) => [h.id, h]));

  // All non-free hobbies carry enriched cost/gear/momentum metadata
  const nonFree = hobbies.filter((h) => h.cost !== "free");
  assert.ok(nonFree.length >= 40);
  for (const h of nonFree) {
    assert.ok(h.costBreakdown?.startup && h.costBreakdown?.monthly, `missing costBreakdown on ${h.id}`);
    assert.ok(Array.isArray(h.gearTiers?.skipOrBorrow) && h.gearTiers.skipOrBorrow.length > 0, `missing skipOrBorrow on ${h.id}`);
    assert.ok(Array.isArray(h.gearTiers?.starter) && h.gearTiers.starter.length > 0, `missing starter on ${h.id}`);
    assert.ok(typeof h.typicalWeek === "string" && h.typicalWeek.length > 0, `missing typicalWeek on ${h.id}`);
    assert.ok(typeof h.firstMilestone === "string" && h.firstMilestone.length > 0, `missing firstMilestone on ${h.id}`);
    assert.ok(Array.isArray(h.nextSteps) && h.nextSteps.length >= 2, `missing nextSteps on ${h.id}`);
  }

  // Fallback helpers work cleanly for minimal/custom entries
  const minimal = { id: "min-test", name: "Test", domain: "Puzzles & Games", cost: "free", setup: "quick", session: "flexible", learningCurve: "easy", commitment: "zero", energy: "low", mentalLoad: "low", setting: "indoors", social: "solo", skillCeiling: "casual", gearTiers: { starter: ["Paper & pen"] } };
  assert.equal(getHobbyCostBreakdown(minimal).startup, "€0");
  assert.ok(getHobbyGearTiers(minimal).skipOrBorrow.length === 0);
  assert.deepEqual(getHobbyGearTiers(minimal).starter, ["Paper & pen"]);
  const noGear = { ...minimal };
  delete noGear.gearTiers;
  assert.ok(getHobbyGearTiers(noGear).skipOrBorrow.length > 0);
  assert.deepEqual(getHobbyGearTiers(noGear).starter, ["None"]);
  assert.ok(getHobbyMomentum(minimal).nextSteps.length >= 2);

  // State sanitization supports new fields cleanly and stays backwards-compatible
  const san = sanitizeState({
    active: ["nandgame", "nandgame"],
    paused: ["speedcubing"],
    cozyMode: true,
    hobbyBudget: 120,
    nextStepsDone: { nandgame: [0] },
    quizRejections: { speedcubing: { reason: "cost", cost: "low" }, bad: { reason: "invalid" } },
    projects: [{ id: "p1", hobbyId: "nandgame", title: "Build ALU", status: "active", milestone: "Adders" }, { bad: true }],
    sessionUnits: { "project-euler": "problems" },
    gearInventory: [{ id: "g1", hobbyId: "coffee-pour-over", name: "V60 dripper", status: "owned", price: 8, url: "https://example.com", priority: "high" }],
  });
  assert.deepEqual(san.active, ["nandgame"]);
  assert.deepEqual(san.paused, []);
  assert.ok(san.shortlisted.includes("speedcubing"), "paused hobbies move to the shortlist");
  assert.equal(san.cozyMode, true);
  assert.equal(san.hobbyBudget, 120);
  assert.deepEqual(san.quizRejections.speedcubing.reason, "cost");
  assert.equal(san.quizRejections.bad, undefined);
  assert.equal(san.projects.length, 1);
  assert.equal(san.sessionUnits["project-euler"], "problems");
  assert.equal(san.gearInventory.length, 1);

  // Quiz rejection re-ranking penalizes matching cost/setup/setting
  const quiz = { maxCost: "high", settings: ["on-screen", "indoors", "outdoors", "hybrid"], maxSetup: "any", commitment: "any", vibe: "any", social: "any", domains: [] };
  const paidHobby = byId.get("speedcubing");
  const baseScore = scoreHobbyForQuiz(paidHobby, quiz).score;
  const penalizedScore = scoreHobbyForQuiz(paidHobby, quiz, { other: { reason: "cost", cost: "low" } }).score;
  assert.ok(penalizedScore < baseScore, `expected cost rejection to lower score (${penalizedScore} < ${baseScore})`);

  // Quiz UI shows inline reason picker and feedback strip
  const qBox = { innerHTML: "" };
  const qState = { ...san, quiz };
  renderQuizView(qBox, quiz, hobbies, qState, { phase: "results" });
  const shownId = qBox.innerHTML.match(/data-quiz-dismiss="([^"]+)"/)[1];
  renderQuizView(qBox, quiz, hobbies, qState, { phase: "results", rejectingId: shownId });
  assert.ok(qBox.innerHTML.includes("quiz-feedback-strip"));
  assert.ok(qBox.innerHTML.includes("data-quiz-reject-reason=\"cost\""));

  // Bench rendering with older saved data
  const benchState = {
    ...san,
    active: ["nandgame", "speedcubing"],
    sessions: [{ id: "s1", hobbyId: "nandgame", date: "2026-12-18", minutes: 30, quantity: 3, unit: "levels", rating: 5, note: "ALU done" }],
  };
  const bBox = { innerHTML: "" };
  renderBenchView(bBox, hobbies, benchState, "all");
  assert.ok(bBox.innerHTML.includes("Doing now ("));
  assert.ok(bBox.innerHTML.includes("12-Week Activity"));
  // Its one saved hobby is also being done, so it is listed once, marked as saved.
  assert.ok(!bBox.innerHTML.includes("Saved hobbies ("));
  assert.equal(bBox.innerHTML.match(/class="hairline-row[^"]*" data-open-hobby="speedcubing"/g).length, 1);
  assert.ok(bBox.innerHTML.includes("★ Saved") && bBox.innerHTML.includes("data-share-list"));

  // Compare modal shows venue & startup cost rows
  const cmpBox = { innerHTML: "" };
  renderCompareModalBody(cmpBox, [byId.get("nandgame"), byId.get("bouldering")], benchState);
  assert.ok(cmpBox.innerHTML.includes("Startup Cost"));
  assert.ok(cmpBox.innerHTML.includes("Venue"));
  assert.ok(cmpBox.innerHTML.includes("Required ("));

  // Context-aware picker prefers active/shortlisted stack when available
  const pick = pickContextHobby(hobbies, benchState, createDefaultFilters(), { maxTime: 60, preferStack: true });
  assert.equal(pick.source, "stack");
  assert.ok(benchState.active.includes(pick.hobby.id));
});

test("every hobby maps to a valid inline SVG icon", () => {
  for (const h of hobbies) {
    assert.ok(h.icon && Object.hasOwn(ICONS, h.icon), `missing or unknown icon '${h.icon}' on ${h.id}`);
    assert.equal(getHobbyIconName(h), h.icon);
  }
  const tile = renderHobbyIconTile({ domain: "Outdoors & Nature", icon: "compass" }, "icon-tile-sm");
  assert.ok(tile.includes("hobby-icon-tile") && tile.includes("icon-tile-sm") && tile.includes("<svg"));
  assert.ok(renderIcon("nonexistent-fallback").includes("<svg"));
});

test("every static getElementById in JS exists in index.html and standalone HTML is valid", () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const dynamicIds = new Set(["drawer-note-input", "bench-session-filter", "int-search", "useful-search", "int-note-input", "nearby-results", "nearby-supplies-results"]);
  for (const rel of [...APP_SOURCES, "js/views/catalog.js", "js/utils.js"]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    for (const m of src.matchAll(/getElementById\("([^"]+)"\)/g)) {
      if (dynamicIds.has(m[1])) continue;
      assert.ok(indexHtml.includes(`id="${m[1]}"`), `${rel} references missing #${m[1]} in index.html`);
    }
  }

  // Confirm removed bloat UI stays removed
  assert.ok(!indexHtml.includes('id="directory-root"'), "hidden directory panel should be removed");
  assert.ok(!indexHtml.includes('id="mini-timer"'), "floating mini timer should be removed");
  assert.ok(!indexHtml.includes('id="project-modal"'), "project CRUD modal should be removed");
  assert.ok(!indexHtml.includes('id="gear-modal"'), "gear CRUD modal should be removed");
  assert.ok(!indexHtml.includes('id="budget-modal"'), "budget modal should be removed");
  assert.ok(!indexHtml.includes('id="save-preset-modal"'), "save-preset modal should be removed");
  assert.ok(indexHtml.includes('id="location-modal"'), "location modal should exist");

  const standalone = fs.readFileSync(path.join(ROOT, "hobby-atlas-standalone.html"), "utf8");
  assert.ok(standalone.includes("window.__HOBBY_DATA__"));
  assert.ok(standalone.includes("window.__INTERESTS_DATA__"));
  assert.ok(!standalone.includes("window.__DIRECTORY_DATA__"));
  assert.ok(standalone.includes("Terracotta Design System Tokens"));
  assert.ok(standalone.includes("compare-tray"));
  assert.ok(standalone.includes("interests-root"));
  assert.ok(standalone.includes("location-modal"));

  const out = execFileSync("python3", ["scripts/validate_catalog.py"], { cwd: ROOT, encoding: "utf8" });
  assert.match(out, new RegExp(`OK: ${hobbies.length} hobbies and ${interests.interests.length} interests validated`));
});

test("interests dataset includes must-haves, valid cross-links, filtering, and rendering", () => {
  const hobbyIds = new Set(hobbies.map((h) => h.id));
  const themeIds = new Set(interests.themes.map((t) => t.id));
  const intIds = new Set(interests.interests.map((it) => it.id));

  assert.equal(interests.themes.length, 7);
  assert.ok(interests.interests.length >= 32, `expected >= 32 interests, got ${interests.interests.length}`);
  assert.ok(intIds.has("navajo-folklore"), "missing Navajo folklore entry");
  assert.ok(intIds.has("cryptids"), "missing Cryptids entry");
  assert.ok(intIds.has("horror-umbrella"), "missing Horror umbrella entry");

  const horrorItems = interests.interests.filter((it) => it.theme === "horror");
  assert.ok(horrorItems.length >= 5, "Horror umbrella theme should hold multiple sub-interests");

  for (const it of interests.interests) {
    assert.ok(themeIds.has(it.theme), `invalid theme ${it.theme} on ${it.id}`);
    assert.ok(Array.isArray(it.rabbitHoles) && it.rabbitHoles.length >= 2, `missing rabbitHoles on ${it.id}`);
    for (const r of it.relatedInterests || []) assert.ok(intIds.has(r), `broken relatedInterest ${r} on ${it.id}`);
    for (const h of it.relatedHobbies || []) assert.ok(hobbyIds.has(h), `broken relatedHobby ${h} on ${it.id}`);
  }

  const defState = createDefaultState();
  assert.deepEqual(defState.interests, { following: [], curious: [], dismissed: [], notes: {}, savedLinks: [], ratings: {}, custom: [], opened: [], finished: [], offered: [] });

  const san = sanitizeState({
    interests: {
      following: ["cryptids", "cryptids", 42],
      curious: ["navajo-folklore"],
      dismissed: [],
      notes: { cryptids: "<script>bad</script>" },
    },
  });
  assert.deepEqual(san.interests.following, ["cryptids"]);
  assert.equal(getInterestStatus("cryptids", san), "following");
  assert.equal(getInterestStatus("navajo-folklore", san), "curious");
  assert.equal(getInterestStatus("horror-umbrella", san), "none");

  const f = createInterestFilters();
  const horrorFiltered = filterInterests(interests, { ...f, theme: "horror" }, san);
  assert.equal(horrorFiltered[0].id, "horror-umbrella");
  assert.equal(horrorFiltered.length, horrorItems.length);

  const navajoFiltered = filterInterests(interests, { ...f, query: "navajo" }, san);
  assert.ok(navajoFiltered.some((it) => it.id === "navajo-folklore"));

  const followingOnly = filterInterests(interests, { ...f, status: "following" }, san);
  // A topic saved with the older "Curious" button still counts as saved.
  assert.deepEqual(followingOnly.map((it) => it.id), ["cryptids", "navajo-folklore"]);

  const themeMap = new Map(interests.themes.map((t) => [t.id, t]));
  const card = renderInterestCardHtml(followingOnly[0], themeMap, san);
  assert.ok(card.includes("is-following"));
  assert.ok(card.includes("aria-pressed=\"true\""));

  const nodes = {
    "[data-int-summary]": { textContent: "" },
    "[data-int-grid]": { innerHTML: "" },
    "[data-int-empty]": { classList: { toggle() {} } },
  };
  const intBox = { innerHTML: "", querySelector: (sel) => nodes[sel] || null };
  renderInterestsView(intBox, interests, f, san);
  assert.ok(intBox.innerHTML.includes("Horror"));
  assert.ok(intBox.innerHTML.includes("data-int-status-tab"));
  assert.ok(intBox.innerHTML.includes("data-int-layout"));
  assert.ok(nodes["[data-int-grid]"].innerHTML.includes("Navajo Folklore"));
  assert.ok(!intBox.innerHTML.includes("topics ·"));
  assert.ok(nodes["[data-int-grid]"].innerHTML.includes("hairline-group-head"));
  assert.ok(!nodes["[data-int-grid]"].innerHTML.includes("hairline-group-count"));
  assert.ok(nodes["[data-int-summary]"].textContent.includes("2 saved topics"));

  renderInterestsView(intBox, interests, { ...f, layout: "grid" }, san);
  assert.ok(nodes["[data-int-grid]"].innerHTML.includes("int-card"));
});

test("explore pagination, interest-boosted recommendations, saved queue, and zero wiki-only hobbies", () => {
  const wikiOnly = hobbies.filter((h) => h.resources?.length && h.resources.every((r) => String(r.url || "").includes("wikipedia.org")));
  assert.equal(wikiOnly.length, 0, `expected 0 Wikipedia-only hobbies, found: ${wikiOnly.map((h) => h.id).join(", ")}`);

  const state = createDefaultState();
  const allItems = filterAndSortHobbies(hobbies, state, createDefaultFilters());
  const gridEl = { innerHTML: "", className: "" };
  const emptyEl = { classList: { add() {}, remove() {} } };
  const moreEl = { innerHTML: "", hidden: true, classList: { add() { this.hidden = true; }, remove() { this.hidden = false; } } };
  renderCatalog(gridEl, emptyEl, allItems, state, hobbies, EXPLORE_PAGE_SIZE, moreEl);
  assert.ok(moreEl.innerHTML.includes("data-explore-more"), "more wrap should render Show more button");
  assert.ok(moreEl.innerHTML.includes("data-explore-all"), "more wrap should render Show all button");
  assert.equal((gridEl.innerHTML.match(/data-hobby-id="/g) || []).length, EXPLORE_PAGE_SIZE);

  const dismissedState = createDefaultState();
  dismissedState.dismissed = [hobbies[0].id];
  const dismissedOnly = filterAndSortHobbies(hobbies, dismissedState, { ...createDefaultFilters(), status: "dismissed" });
  assert.equal(dismissedOnly.length, 1);
  assert.equal(dismissedOnly[0].hobby.id, hobbies[0].id);

  const intTarget = interests.interests.find((it) => (it.relatedHobbies || []).length > 0);
  assert.ok(intTarget);
  const intState = createDefaultState();
  intState.interests.following = [intTarget.id];
  const affinity = computeAffinityMap(hobbies, intState, interests);
  const boostedId = intTarget.relatedHobbies[0];
  assert.ok(affinity.has(boostedId), "followed interest should boost related hobby");
  assert.ok(affinity.get(boostedId).reason.includes(intTarget.name));

  const legacySanitized = sanitizeState({
    interests: { following: [intTarget.id], curious: [], dismissed: [], notes: {} },
  });
  assert.deepEqual(legacySanitized.interests.savedLinks, []);

  const pick = intTarget.starterPicks.find((p) => /^https?:\/\//i.test(p.url));
  const withQueue = sanitizeState({
    interests: {
      following: [intTarget.id],
      savedLinks: [
        { id: "l1", interestId: intTarget.id, title: pick.title, url: pick.url, format: pick.format, done: false },
        { id: "l1-dup", interestId: intTarget.id, title: pick.title, url: pick.url, format: pick.format, done: false },
        { id: "bad", interestId: intTarget.id, title: "Bad", url: "javascript:alert(1)", format: "article" },
      ],
    },
  });
  assert.equal(withQueue.interests.savedLinks.length, 1);

  const qNodes = {
    "[data-int-summary]": { textContent: "" },
    "[data-int-grid]": { innerHTML: "", className: "" },
    "[data-int-empty]": { classList: { toggle() {} }, textContent: "" },
  };
  const qBox = { innerHTML: "", querySelector: (sel) => qNodes[sel] || null };
  renderInterestsView(qBox, interests, { ...createInterestFilters(), status: "queue" }, withQueue);
  assert.ok(qNodes["[data-int-grid]"].innerHTML.includes("data-int-link-done"));
  assert.ok(qNodes["[data-int-grid]"].innerHTML.includes("data-int-queue-mark-all"));
  assert.ok(qNodes["[data-int-summary]"].textContent.includes("1 to check out"));

  // Symmetrized relatedInterests & fixed dead/disambig URLs
  const intById = new Map(interests.interests.map((it) => [it.id, it]));
  for (const it of interests.interests) {
    for (const rel of it.relatedInterests || []) {
      assert.ok((intById.get(rel)?.relatedInterests || []).includes(it.id), `asymmetric relatedInterest ${it.id} -> ${rel}`);
    }
  }
  const jHorror = intById.get("j-horror-asian-ghost-lore");
  assert.ok(jHorror.starterPicks.some((p) => p.url.includes("Ring_(1998_film)")));
  const volHobby = hobbies.find((h) => h.id === "volunteering");
  assert.ok(!volHobby.resources.some((r) => r.url.endsWith("/en/volunteer")));
  const falHobby = hobbies.find((h) => h.id === "falconry");
  assert.ok(falHobby.resources.some((r) => r.url.includes("iaf.org")));

  // Old ratings and custom topics stay saved but no longer show or count
  const oldState = sanitizeState({
    interests: {
      following: ["custom-int-1"],
      ratings: { [intTarget.id]: 5, "bad-rate": 9 },
      custom: [{ id: "custom-int-1", name: "Brutalist Parks" }, { id: "bad-no-name" }],
    },
  });
  assert.equal(oldState.interests.ratings[intTarget.id], 5);
  assert.equal(oldState.interests.ratings["bad-rate"], undefined);
  assert.equal(oldState.interests.custom.length, 1);
  assert.equal(countKnown(interests, oldState.interests.following), 0);
  assert.equal(computeAffinityMap(hobbies, oldState, interests).has(boostedId), false);

  // pickContextHobby freeOnly + energy + excludeId
  const freeLowPick = pickContextHobby(hobbies, createDefaultState(), createDefaultFilters(), {
    maxTime: "flexible", energy: "low", freeOnly: true, preferStack: false,
  });
  assert.ok(freeLowPick.hobby && freeLowPick.hobby.cost === "free" && freeLowPick.hobby.energy === "low");
});

test("location-based venue finder helpers, filtering, metadata, and sanitization", () => {
  const byId = new Map(hobbies.map((h) => [h.id, h]));
  const bouldering = byId.get("bouldering");
  const climbing = byId.get("rock-climbing");
  const chess = byId.get("lichess");

  assert.equal(bouldering.location?.required, true);
  assert.ok(bouldering.location?.osmTags.includes("sport=climbing"));
  assert.equal(climbing.location?.required, true);
  assert.ok(bouldering.resources.some((r) => r.url === "https://www.worldclimbing.com/"));
  assert.equal(chess.location, undefined);

  const withLoc = hobbies.filter((h) => h.location);
  assert.ok(withLoc.length >= 100, `expected >= 100 location-tagged hobbies, got ${withLoc.length}`);

  assert.equal(isValidLocation({ label: "Dublin", lat: 53.35, lon: -6.26 }), true);
  assert.equal(isValidLocation({ label: "Bad", lat: 999, lon: 0 }), false);
  assert.equal(isValidLocation(null), false);

  const d = haversineKm(53.3498, -6.2603, 53.3498, -6.2450);
  assert.ok(d > 0.5 && d < 2, `unexpected distance ${d}`);
  assert.equal(formatDistance(0.42), "400 m");
  assert.equal(formatDistance(3.46), "3.5 km");
  assert.equal(formatDistance(18.7), "19 km");
  assert.equal(formatDistance(3.2, "mi"), "2.0 mi");
  assert.equal(formatDistance(16.1, "mi"), "10 mi");
  assert.equal(formatDistance(0.05, "mi"), "50 yd");
  assert.equal(formatRadius(25, "mi"), "16 mi");
  assert.equal(formatRadius(10), "10 km");
  assert.equal(sanitizeState({ nearbyRadiusKm: 50, distanceUnit: "mi" }).nearbyRadiusKm, 50);
  assert.equal(sanitizeState({ nearbyRadiusKm: 7, distanceUnit: "x" }).nearbyRadiusKm, 25);
  assert.equal(sanitizeState({}).distanceUnit, "km");

  const ovq = buildOverpassQuery(["sport=climbing", "bad;tag=drop table"], 53.35, -6.26, 25000);
  assert.ok(ovq.includes('["sport"~"(^|;)climbing(;|$)"]'));
  assert.ok(!ovq.includes("drop table"));

  const links = buildMapLinks(bouldering.location, { label: "Dublin", lat: 53.35, lon: -6.26 });
  assert.ok(links.googleMaps.startsWith("https://www.google.com/maps/search/"));
  assert.ok(links.googleMaps.includes("Dublin"));
  assert.ok(links.openStreetMap.includes("#map=12/53.3500/-6.2600"));

  assert.equal(matchesLocationFilter(bouldering, "venue"), true);
  assert.equal(matchesLocationFilter(bouldering, "anywhere"), false);
  assert.equal(matchesLocationFilter(chess, "anywhere"), true);
  assert.equal(matchesLocationFilter(chess, "venue"), false);

  const sanLoc = sanitizeState({ location: { label: "Dublin, Ireland", lat: 53.3498, lon: -6.2603 } });
  assert.equal(sanLoc.location.label, "Dublin, Ireland");
  assert.equal(sanitizeState({ location: { lat: 200, lon: 0 } }).location, null);

  const state = createDefaultState();
  const venueOnly = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), location: "venue" });
  assert.ok(venueOnly.some((x) => x.hobby.id === "bouldering"));
  assert.ok(!venueOnly.some((x) => x.hobby.id === "lichess"));

  const anywhereOnly = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), location: "anywhere" });
  assert.ok(anywhereOnly.some((x) => x.hobby.id === "lichess"));
  assert.ok(!anywhereOnly.some((x) => x.hobby.id === "bouldering"));

  const nearbyHtml = renderNearbyResultsHtml({
    status: "done",
    venues: [{ id: "n-1", name: "Wall <Test>", address: "Main St", distanceKm: 2.3, website: "javascript:alert(1)", osmUrl: "https://www.openstreetmap.org/node/1", mapsUrl: "https://www.google.com/maps/search/?api=1&query=wall" }],
  });
  assert.ok(nearbyHtml.includes("Wall &lt;Test&gt;"));
  assert.ok(!nearbyHtml.includes("javascript:alert(1)"));
  assert.ok(nearbyHtml.includes("2.3 km"));

  // B2: venue vs shop schema, supplies split, required audit, and drawer rendering
  for (const h of withLoc) {
    assert.ok(h.location.kind === "venue" || h.location.kind === "shop", `${h.id} missing valid location.kind`);
    if (h.location.kind === "shop") {
      assert.equal(h.location.required, false, `${h.id} shop cannot have required=true`);
      assert.ok(h.location.osmTags.length > 0 && h.location.osmTags.every((t) => t.startsWith("shop=")), `${h.id} shop must have shop=* tags only`);
      assert.equal(h.location.supplies, undefined, `${h.id} shop cannot have supplies`);
    } else {
      assert.ok(h.location.osmTags.every((t) => !t.startsWith("shop=")), `${h.id} venue cannot mix shop=* tags into osmTags`);
      if (h.location.required) {
        assert.ok(h.location.osmTags.length > 0, `${h.id} required venue needs osmTags`);
      }
      if (h.location.supplies) {
        assert.ok(h.location.supplies.osmTags.length > 0 && h.location.supplies.osmTags.every((t) => t.startsWith("shop=")), `${h.id} supplies must have shop=* tags only`);
      }
    }
  }
  assert.equal(isShopLocation(byId.get("pc-building").location), true);
  assert.equal(isShopLocation(byId.get("bouldering").location), false);
  assert.equal(byId.get("track-days").location.required, true);
  assert.equal(byId.get("capoeira").location.required, true);
  assert.equal(byId.get("sound-baths").location.required, false);
  assert.equal(byId.get("barre").location.required, false);
  assert.equal(byId.get("boardgame-club-meetup").location.kind, "venue");
  assert.ok(byId.get("boardgame-club-meetup").location.supplies?.osmTags.includes("shop=games"));
  assert.ok(byId.get("drums-and-percussion").location.supplies?.osmTags.includes("shop=musical_instrument"));

  const shopEmptyHtml = renderNearbyResultsHtml({ status: "done", kind: "shop", venues: [] }, { nearbyRadiusKm: 25 });
  assert.ok(shopEmptyHtml.includes("No matching shops found"));

  const shopLinks = buildMapLinks(byId.get("drums-and-percussion").location.supplies, { label: "Dublin", lat: 53.35, lon: -6.26 });
  assert.ok(shopLinks.googleMaps.includes("music"));

  const origDoc = globalThis.document;
  const fakeHeader = { innerHTML: "" };
  const fakeBody = { innerHTML: "" };
  const fakeFooter = { innerHTML: "" };
  globalThis.document = {
    getElementById: (id) => (id === "drawer-header-content" ? fakeHeader : id === "drawer-body" ? fakeBody : id === "drawer-footer" ? fakeFooter : null),
  };
  try {
    renderDetailDrawer(byId.get("pc-building"), hobbies, createDefaultState());
    assert.ok(fakeBody.innerHTML.includes("Where to buy supplies"));
    assert.ok(!fakeBody.innerHTML.includes("<h3>Find Nearby</h3>"));
    assert.ok(!fakeBody.innerHTML.includes("Optional venue"));

    renderDetailDrawer(byId.get("drums-and-percussion"), hobbies, createDefaultState());
    assert.ok(fakeBody.innerHTML.includes("<h3>Find Nearby</h3>"));
    assert.ok(fakeBody.innerHTML.includes("<h3>Where to buy supplies</h3>"));
    assert.ok(fakeBody.innerHTML.includes('id="nearby-supplies-results"'));

    renderDetailDrawer(byId.get("bouldering"), hobbies, createDefaultState());
    assert.ok(fakeBody.innerHTML.includes("<h3>Find Nearby</h3>"));
    assert.ok(!fakeBody.innerHTML.includes("Where to buy supplies"));
  } finally {
    globalThis.document = origDoc;
  }
});

test("all CSS custom properties and service worker assets are valid", () => {
  const tokensCss = fs.readFileSync(path.join(ROOT, "styles/tokens.css"), "utf8");
  const defined = new Set([...tokensCss.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  for (const dyn of ["--c", "--x", "--y", "--x2", "--y2"]) defined.add(dyn);

  for (const rel of ["styles/tokens.css", "styles/layout.css", "styles/components.css"]) {
    const css = fs.readFileSync(path.join(ROOT, rel), "utf8");
    for (const m of css.matchAll(/var\((--[a-z0-9-]+)/g)) {
      assert.ok(defined.has(m[1]), `Undefined CSS variable ${m[1]} in ${rel}`);
    }
  }

  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const assets = [...swSrc.matchAll(/"(\.\/[^"]*)"/g)].map((m) => m[1]);
  assert.ok(assets.length >= 14);
  for (const asset of assets) {
    const target = asset === "./" ? "index.html" : asset.slice(2);
    assert.ok(fs.existsSync(path.join(ROOT, target)), `Missing sw.js asset on disk: ${asset}`);
  }

  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(!indexHtml.includes("credits.html"), "index.html should not link to removed credits.html");
});

test("local static HTTP server serves core app assets with HTTP 200", async () => {
  const mime = {
    ".html": "text/html", ".css": "text/css", ".js": "application/javascript",
    ".json": "application/json",
  };
  const server = http.createServer((req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
    const filePath = path.join(ROOT, rel);
    if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath)) {
      res.writeHead(404).end();
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const paths = [
      "/index.html", "/manifest.json", "/sw.js",
      "/styles/tokens.css", "/styles/layout.css", "/styles/components.css",
      "/js/main.js", "/js/icons.js", "/js/location.js", "/js/views/catalog.js", "/js/views/bench.js", "/js/views/interests.js",
      "/data/hobbies.json", "/data/interests.json", "/data/own_items.json",
    ];
    for (const p of paths) {
      const r = await fetch(`http://127.0.0.1:${port}${p}`);
      assert.equal(r.status, 200, `Expected 200 for ${p}`);
      await r.arrayBuffer();
    }
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("search ranks name matches above tag and description matches", async () => {
  const hobbies = JSON.parse(fs.readFileSync(new URL("../data/hobbies.json", import.meta.url), "utf8"));
  const list = Array.isArray(hobbies) ? hobbies : hobbies.hobbies;
  const names = filterAndSortHobbies(list, createDefaultState(), { ...createDefaultFilters(), query: "climb" })
    .map((r) => r.hobby.name);
  assert.ok(names.indexOf("Rock Climbing") < names.indexOf("Parkour"));
});

test("front page and quiz mix domains, and merged hobbies keep saved data", () => {
  const hobbies = JSON.parse(fs.readFileSync(new URL("../data/hobbies.json", import.meta.url), "utf8"));
  const front = filterAndSortHobbies(hobbies, createDefaultState(), createDefaultFilters()).slice(0, 8);
  assert.equal(new Set(front.map((r) => r.hobby.domain)).size, 8);
  const quiz = { maxCost: "high", settings: ["on-screen", "indoors", "outdoors", "hybrid"], maxSetup: "any", commitment: "zero", vibe: "sharp-logic", social: "solo" };
  const perfect = hobbies.filter((h) => scoreHobbyForQuiz(h, quiz).score === 100);
  assert.ok(perfect.length < 20, `${perfect.length} hobbies score 100%`);
  const san = sanitizeState({ shortlisted: ["3d-modelling", "blender-3d"], ratings: { "3d-modelling": 4 } });
  assert.deepEqual(san.shortlisted, ["blender-3d"]);
  assert.equal(san.ratings["blender-3d"], 4);
});

test("daily-life skills: filter, badge, and quiz question rank without hiding", () => {
  const state = createDefaultState();
  const skills = hobbies.filter((h) => h.dailyLife);
  assert.ok(skills.length > 0 && skills.length < hobbies.length / 10, "label should stay rare");

  const only = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), dailyLife: true });
  assert.equal(only.length, skills.length);
  assert.ok(renderCardHtml(only[0], state).includes("badge-daily"));
  assert.ok(renderListHtml(only.slice(0, 1), state).includes("badge-daily"));

  const quiz = { maxCost: "high", settings: ["on-screen", "indoors", "outdoors", "hybrid"], dailyLife: "yes" };
  const skill = hobbies.find((h) => h.id === "home-cooking");
  const other = hobbies.find((h) => h.id === "lichess");
  const any = { ...quiz, dailyLife: "any" };
  assert.ok(scoreHobbyForQuiz(skill, quiz).score >= scoreHobbyForQuiz(skill, any).score);
  assert.ok(scoreHobbyForQuiz(other, quiz).score < scoreHobbyForQuiz(other, any).score);
  assert.equal(scoreHobbyForQuiz(skill, quiz).reasons[0], "Daily-life skill");
  assert.equal(filterAndSortHobbies(hobbies, { ...state, quiz }, createDefaultFilters()).length, hobbies.length);
  assert.equal(getQuizDraft({ quiz: { maxCost: "low" } }).dailyLife, undefined, "old profiles leave omitted dailyLife unanswered");
});

test("A1 match quiz: unanswered start, dealbreakers, new questions, symmetry, rejections, and reason order", () => {
  const byId = new Map(hobbies.map((h) => [h.id, h]));
  const state = createDefaultState();

  // 1. Unanswered start — no hidden DEFAULT_QUIZ merge
  const emptyDraft = getQuizDraft(state);
  assert.deepEqual(emptyDraft, {});
  assert.equal(countAnsweredQuizSteps(emptyDraft), 0);
  assert.deepEqual(scoreHobbyForQuiz(hobbies[0], emptyDraft), { score: 0, reasons: [] });

  // One answer only separates hobbies by how approachable they are, hides teaser, and leads the tie with a well-known hobby
  const noLimitDraft = { maxCost: "high" };
  assert.equal(countAnsweredQuizSteps(noLimitDraft), 1);
  assert.ok(countAnsweredQuizSteps(noLimitDraft) < TEASER_MIN_ANSWERS);
  const scores = new Set(hobbies.map((h) => scoreHobbyForQuiz(h, noLimitDraft).score));
  assert.ok(scores.size <= 6, "No Limit alone should only separate by popularity and how hard the start is");
  const plain = hobbies.filter((h) => !h.popularity && h.learningCurve === "easy");
  assert.equal(new Set(plain.map((h) => scoreHobbyForQuiz(h, noLimitDraft).score)).size, 1, "no hidden answers");
  const qBox = { innerHTML: "" };
  renderQuizView(qBox, noLimitDraft, hobbies, state, { phase: "step", stepIndex: 0 });
  assert.ok(!qBox.innerHTML.includes("quiz-teaser-bar"), "step 1 should hide teaser bar");
  assert.ok(!qBox.innerHTML.includes("Compare Top 3"), "step 1 should hide Compare Top 3");
  renderQuizView(qBox, noLimitDraft, hobbies, state, { phase: "results" });
  const topName = qBox.innerHTML.match(/<h3 class="quiz-result-name">([^<]+)<\/h3>/)[1];
  const topHobby = hobbies.find((h) => escapeHtml(h.name) === topName);
  assert.equal(topHobby?.popularity, 3, `a tie should put a well-known hobby first, got ${topHobby?.name}`);

  // 2. QUIZ_STEPS includes session and venue while keeping maxSetup and commitment
  const fields = QUIZ_STEPS.map((s) => s.field);
  for (const req of ["maxCost", "social", "settings", "venue", "maxSetup", "session", "commitment", "vibe", "domains"]) {
    assert.ok(fields.includes(req), `missing quiz step ${req}`);
  }

  // 3. Dealbreakers: Solo + Free + Indoors puts NO group hobby in top 10 (and keeps them visible at low score)
  const sfiQuiz = { maxCost: "free", social: "solo", settings: ["indoors"] };
  const sfiRanked = hobbies
    .map((h) => ({ hobby: h, ...scoreHobbyForQuiz(h, sfiQuiz) }))
    .sort((a, b) => b.score - a.score);
  assert.equal(sfiRanked.length, hobbies.length, "dealbreakers must not hide hobbies");
  assert.ok(sfiRanked.slice(0, 10).every((r) => r.hobby.social !== "group"), "no group hobby should appear in top 10 for Solo + Free + Indoors");
  const sampleGroup = hobbies.find((h) => h.social === "group" && h.cost === "free" && h.setting === "indoors") || hobbies.find((h) => h.social === "group");
  assert.ok(scoreHobbyForQuiz(sampleGroup, sfiQuiz).score <= 25, `group hobby scored too high: ${scoreHobbyForQuiz(sampleGroup, sfiQuiz).score}`);

  // Budget dealbreaker
  const freeOnly = { maxCost: "free" };
  const highCostHobby = hobbies.find((h) => h.cost === "high");
  assert.ok(scoreHobbyForQuiz(highCostHobby, freeOnly).score === 0);
  const lowCostHobby = hobbies.find((h) => h.cost === "low");
  assert.ok(scoreHobbyForQuiz(lowCostHobby, { maxCost: "free", social: "solo" }).score <= 25);

  // Hybrid hobby must not keep most setting points when Hybrid was not picked
  const hybridHobby = { id: "t-hyb", domain: "Making, Fixing & Craft", cost: "free", setting: "hybrid", social: "solo", setup: "quick", session: "flexible", commitment: "zero", learningCurve: "easy", energy: "low", mentalLoad: "low", tags: [] };
  const indoorHobby = { ...hybridHobby, id: "t-ind", setting: "indoors" };
  assert.ok(scoreHobbyForQuiz(hybridHobby, { settings: ["indoors"] }).score <= 20, "hybrid should not keep most setting points when unpicked");
  assert.equal(scoreHobbyForQuiz(indoorHobby, { settings: ["indoors"] }).score, 100);
  assert.equal(scoreHobbyForQuiz(hybridHobby, { settings: ["indoors", "hybrid"] }).score, 100);

  // 4. Venue & session questions
  const bouldering = byId.get("bouldering");
  const chess = byId.get("lichess");
  assert.ok(scoreHobbyForQuiz(bouldering, { venue: "venue" }).score > scoreHobbyForQuiz(chess, { venue: "venue" }).score);
  assert.ok(scoreHobbyForQuiz(chess, { venue: "home" }).score > scoreHobbyForQuiz(bouldering, { venue: "home" }).score);
  assert.ok(scoreHobbyForQuiz(chess, { session: "flexible" }).score > scoreHobbyForQuiz(bouldering, { session: "flexible" }).score);

  // 5. Tactile vibe list includes wood, textiles, mechanical
  for (const tag of ["wood", "textiles", "mechanical"]) {
    const tagged = { ...indoorHobby, id: `t-${tag}`, setting: "outdoors", tags: [tag] };
    const plain = { ...indoorHobby, id: `t-plain-${tag}`, setting: "outdoors", tags: [] };
    assert.ok(scoreHobbyForQuiz(tagged, { vibe: "tactile-hands" }).score > scoreHobbyForQuiz(plain, { vibe: "tactile-hands" }).score, `tactile-hands should boost #${tag}`);
  }

  // 6. Commitment symmetry + learningCurve bonus flips to steep for ongoing
  const baseH = { id: "t-c", domain: "Puzzles & Games", cost: "free", setting: "indoors", social: "solo", setup: "quick", session: "flexible", learningCurve: "moderate", energy: "low", mentalLoad: "low", tags: [] };
  const cNeutral = { ...baseH, learningCurve: undefined };
  assert.equal(
    scoreHobbyForQuiz({ ...cNeutral, commitment: "light" }, { commitment: "ongoing" }).score,
    scoreHobbyForQuiz({ ...cNeutral, commitment: "ongoing" }, { commitment: "light" }).score,
    "ongoing vs light should be symmetric"
  );
  assert.equal(
    scoreHobbyForQuiz({ ...cNeutral, commitment: "zero" }, { commitment: "light" }).score,
    scoreHobbyForQuiz({ ...cNeutral, commitment: "light" }, { commitment: "zero" }).score,
    "light vs zero should be symmetric"
  );
  assert.equal(
    scoreHobbyForQuiz({ ...cNeutral, commitment: "zero" }, { commitment: "ongoing" }).score,
    scoreHobbyForQuiz({ ...cNeutral, commitment: "ongoing" }, { commitment: "zero" }).score,
    "ongoing vs zero should be symmetric"
  );
  const cZero = { ...baseH, commitment: "zero" };
  const cOngoing = { ...baseH, commitment: "ongoing" };
  assert.ok(
    scoreHobbyForQuiz({ ...cOngoing, learningCurve: "steep" }, { commitment: "ongoing" }).score
    > scoreHobbyForQuiz({ ...cOngoing, learningCurve: "easy" }, { commitment: "ongoing" }).score,
    "ongoing should reward steep learning curve"
  );
  assert.ok(
    scoreHobbyForQuiz({ ...cZero, learningCurve: "easy" }, { commitment: "zero" }).score
    > scoreHobbyForQuiz({ ...cZero, learningCurve: "steep" }, { commitment: "zero" }).score,
    "zero commitment should reward easy learning curve"
  );

  // 7. Daily-life bonus capped (~+12 to +15), never outweighs budget (22)
  const nonSkillFree = { ...baseH, cost: "free", dailyLife: false };
  const skillModerate = { ...baseH, cost: "moderate", dailyLife: true };
  const dailyQuiz = { maxCost: "free", dailyLife: "yes" };
  assert.ok(scoreHobbyForQuiz(nonSkillFree, dailyQuiz).score > scoreHobbyForQuiz(skillModerate, dailyQuiz).score, "dailyLife bonus must not override budget");
  const baseWithNoDaily = scoreHobbyForQuiz({ ...baseH, dailyLife: false }, { maxCost: "free", settings: ["indoors"], dailyLife: "yes" }).score;
  const skillWithDaily = scoreHobbyForQuiz({ ...baseH, dailyLife: true }, { maxCost: "free", settings: ["indoors"], dailyLife: "yes" }).score;
  assert.ok(skillWithDaily - baseWithNoDaily > 0 && skillWithDaily - baseWithNoDaily <= 25);

  // 8. quizRejections: vibe does not bury the whole domain; setup and session are split
  const knitting = byId.get("knitting");
  const woodworking = byId.get("woodworking");
  const crochet = byId.get("crochet-amigurumi");
  const vibeRej = { knitting: { reason: "vibe", domain: knitting.domain, energy: knitting.energy, mentalLoad: knitting.mentalLoad, tags: knitting.tags } };
  const allOn = { maxCost: "high", settings: ["on-screen", "indoors", "outdoors", "hybrid"] };
  assert.equal(scoreHobbyForQuiz(woodworking, allOn, vibeRej).score, scoreHobbyForQuiz(woodworking, allOn).score, "rejecting Knitting must not penalise Woodworking");
  assert.ok(scoreHobbyForQuiz(crochet, allOn, vibeRej).score < scoreHobbyForQuiz(crochet, allOn).score, "rejecting Knitting should penalise Crochet");

  const quickLong = { ...baseH, setup: "quick", session: "half-day" };
  const heavyFlex = { ...baseH, setup: "heavy", session: "flexible" };
  assert.equal(scoreHobbyForQuiz(quickLong, allOn, { x: { reason: "setup", setup: "prep", session: "block" } }).score, scoreHobbyForQuiz(quickLong, allOn).score, "setup rejection must not hit long sessions");
  assert.ok(scoreHobbyForQuiz(heavyFlex, allOn, { x: { reason: "setup", setup: "prep", session: "block" } }).score < scoreHobbyForQuiz(heavyFlex, allOn).score);
  assert.equal(scoreHobbyForQuiz(heavyFlex, allOn, { x: { reason: "session", setup: "prep", session: "block" } }).score, scoreHobbyForQuiz(heavyFlex, allOn).score, "session rejection must not hit heavy setup");
  assert.ok(scoreHobbyForQuiz(quickLong, allOn, { x: { reason: "session", setup: "prep", session: "block" } }).score < scoreHobbyForQuiz(quickLong, allOn).score);

  // Backwards-compatible sanitizeState for legacy quiz & rejections
  const legacySan = sanitizeState({
    quiz: { maxSetup: 30, maxCost: "moderate", dailyLife: "yes", unknown: "x" },
    quizRejections: {
      old: { reason: "vibe", energy: "low", mentalLoad: "low", domain: "Making, Fixing & Craft" },
      sess: { reason: "session", session: "block" },
    },
  });
  assert.equal(legacySan.quiz.maxSetup, "heavy");
  assert.equal(legacySan.quiz.maxCost, "moderate");
  assert.equal(legacySan.quiz.dailyLife, "yes");
  assert.equal(legacySan.quiz.session, undefined);
  assert.equal(legacySan.quiz.venue, undefined);
  assert.equal(legacySan.quizRejections.sess.reason, "session");
  assert.equal(legacySan.quizRejections.old.tags, undefined);

  // 9. Reason chips put distinctive reasons ahead of Free/Indoors/Quick setup
  const reasonHobby = { ...baseH, dailyLife: true, domain: "Making, Fixing & Craft", session: "short", mentalLoad: "high" };
  const reasonQuiz = { maxCost: "free", settings: ["indoors"], maxSetup: "quick", social: "solo", session: "short", vibe: "sharp-logic", domains: ["Making, Fixing & Craft"], dailyLife: "yes" };
  const reasons = scoreHobbyForQuiz(reasonHobby, reasonQuiz).reasons;
  assert.deepEqual(reasons, ["Daily-life skill", "30–60m", "Deep logic"]);
  assert.ok(!reasons.includes("Free") && !reasons.includes("Indoors") && !reasons.includes("Quick setup"));
});

test("undo keeps later edits, imports are checked, offline and standalone are complete", () => {
  const undo = new UndoStack();
  const state = createDefaultState();
  undo.push("Shortlist", state);
  undo.patch((snap) => { snap.notes.monkeytype = "keep me"; });
  assert.equal(undo.pop().state.notes.monkeytype, "keep me");

  const clean = sanitizeState({
    sessions: [{ id: "a", hobbyId: "monkeytype", date: "<b>", minutes: "<img>", rating: "<img>" }],
    ratings: { monkeytype: "<img>", nandgame: 4 },
  });
  assert.deepEqual(clean.sessions[0], { id: "a", hobbyId: "monkeytype", date: "", minutes: 0, rating: 0, note: "" });
  assert.deepEqual(clean.ratings, { nandgame: 4 });

  for (const bad of [null, 5, [], {}, { name: "package", version: "1" }]) assert.equal(isBackup(bad), false);
  assert.equal(isBackup(createDefaultState()), true);
  assert.equal(isBackup({ shortlisted: ["monkeytype"] }), true);

  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  for (const file of fs.readdirSync(path.join(ROOT, "js"), { recursive: true })) {
    if (file.endsWith(".js")) assert.ok(sw.includes(`"./js/${file}"`), `sw.js is missing js/${file}`);
  }

  const bundle = fs.readFileSync(path.join(ROOT, "hobby-atlas-standalone.html"), "utf8");
  for (const key of ["gearTiers", "typicalWeek", "firstMilestone", "nextSteps"]) {
    assert.ok(bundle.includes(`"${key}":`), `standalone bundle dropped ${key}`);
  }
});

test("logging never pre-picks a rating, and the Daily-life chip has no built-in tick", () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(indexHtml.includes('<input id="log-rating" type="hidden" />'));
  assert.equal((indexHtml.match(/data-log-rate=/g) || []).length, 5);
  assert.ok(!indexHtml.includes("✓ Daily-life"));
});

test("cost tiers match numeric costBreakdown bounds and agree across filters, badges, and quiz", () => {
  const deriveCost = (cb) => {
    if (cb.startupEurMin === 0 && cb.startupEurMax === 0 && cb.monthlyEurMin === 0 && cb.monthlyEurMax === 0) return "free";
    const base = Math.max(cb.startupEurMin, cb.monthlyEurMin);
    if (base < 30) return "low";
    if (base < 150) return "moderate";
    return "high";
  };

  for (const h of hobbies) {
    const cb = h.costBreakdown;
    assert.ok(cb && typeof cb === "object", `missing costBreakdown on ${h.id}`);
    for (const key of ["startupEurMin", "startupEurMax", "monthlyEurMin", "monthlyEurMax"]) {
      assert.equal(Number.isInteger(cb[key]) && cb[key] >= 0, true, `invalid ${key} on ${h.id}`);
    }
    assert.ok(cb.startupEurMax >= cb.startupEurMin, `reversed startup range on ${h.id}`);
    assert.ok(cb.monthlyEurMax >= cb.monthlyEurMin, `reversed monthly range on ${h.id}`);
    assert.equal(h.cost, deriveCost(cb), `cost tier mismatch on ${h.id}`);
  }

  const state = createDefaultState();
  const freeItems = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), cost: "free" });
  const expectedFree = hobbies.filter((h) => h.costBreakdown.startupEurMax === 0 && h.costBreakdown.monthlyEurMax === 0);
  assert.equal(freeItems.length, expectedFree.length);
  for (const item of freeItems) {
    assert.equal(item.hobby.cost, "free");
    assert.ok(renderCardHtml(item, state).includes("badge-free"), `free card missing Free badge on ${item.hobby.id}`);
  }

  const paidWithZeroStart = hobbies.find((h) => h.costBreakdown.startupEurMax === 0 && h.costBreakdown.monthlyEurMax > 0);
  assert.ok(paidWithZeroStart, "expected at least one hobby with €0 startup and non-zero monthly cost");
  assert.notEqual(paidWithZeroStart.cost, "free");
  assert.ok(!freeItems.some((x) => x.hobby.id === paidWithZeroStart.id));
  const paidItem = filterAndSortHobbies(hobbies, state, createDefaultFilters()).find((x) => x.hobby.id === paidWithZeroStart.id);
  assert.ok(!renderCardHtml(paidItem, state).includes("badge-free"), `paid hobby should not have Free badge: ${paidWithZeroStart.id}`);
  const freeQuiz = { ...getQuizDraft(state), maxCost: "free" };
  assert.ok(!scoreHobbyForQuiz(paidWithZeroStart, freeQuiz).reasons.includes("Free"));

  const lowOrFree = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), cost: "low-or-free" });
  assert.equal(lowOrFree.length, hobbies.filter((h) => h.cost === "free" || h.cost === "low").length);
  const modOrLess = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), cost: "moderate-or-less" });
  assert.equal(modOrLess.length, hobbies.filter((h) => h.cost !== "high").length);
});

test("A2 similarity map: min score, top-N cap, rarity-weighted tags, and cost/social/session similarity", () => {
  // Catalog-wide cap and minimum score
  const sizes = hobbies.map((h) => computeSimilarityMap(h, hobbies).size).sort((a, b) => a - b);
  assert.ok(sizes[sizes.length - 1] <= SIMILARITY_MAX_RESULTS, `max size ${sizes[sizes.length - 1]} exceeded cap ${SIMILARITY_MAX_RESULTS}`);
  assert.ok(sizes[Math.floor(sizes.length / 2)] <= SIMILARITY_MAX_RESULTS);
  assert.ok(sizes[0] >= 1, `expected every hobby to keep at least 1 similar hobby, got min ${sizes[0]}`);
  const sampleMap = computeSimilarityMap(hobbies.find((h) => h.id === "nandgame"), hobbies);
  for (const entry of sampleMap.values()) {
    assert.ok(entry.sim >= SIMILARITY_MIN_SCORE, `entry below min score: ${entry.sim}`);
  }

  // Unrelated hobby sharing only setting, energy, mentalLoad, cost, social, session is excluded
  const target = {
    id: "t-src", name: "Source", domain: "Puzzles & Games",
    setting: "indoors", energy: "low", mentalLoad: "low",
    cost: "free", social: "solo", session: "flexible", tags: ["rare-gem"], related: [],
  };
  const attrsOnly = {
    ...target, id: "t-attrs", name: "Attrs Only", domain: "Food, Home & Practical", tags: ["other"],
  };
  const rareMatch = {
    ...target, id: "t-rare", name: "Rare Match", domain: "Food, Home & Practical", tags: ["rare-gem", "common-tag"],
  };
  const commonMatch = {
    ...target, id: "t-common", name: "Common Match", domain: "Food, Home & Practical", tags: ["common-tag"],
  };
  const fillers = Array.from({ length: 12 }, (_, i) => ({
    id: `f-${i}`, name: `Filler ${i}`, domain: "Outdoors & Nature",
    setting: "outdoors", energy: "high", mentalLoad: "high",
    cost: "high", social: "group", session: "full-day", tags: ["common-tag"], related: [],
  }));
  const synCatalog = [target, attrsOnly, rareMatch, commonMatch, ...fillers];
  const strictMap = computeSimilarityMap(target, synCatalog);
  assert.equal(strictMap.has("t-attrs"), false, "attribute-only match across domains should be below min score");

  const openMap = computeSimilarityMap(target, synCatalog, { minScore: 0, limit: Infinity });
  const targetWithCommon = { ...target, tags: ["rare-gem", "common-tag"] };
  const rarityMap = computeSimilarityMap(targetWithCommon, [targetWithCommon, rareMatch, commonMatch, ...fillers], { minScore: 0, limit: Infinity });
  assert.ok(rarityMap.get("t-rare").sim > rarityMap.get("t-common").sim, "rare tag should outscore common tag");
  assert.ok(rarityMap.get("t-rare").reason.startsWith("#rare-gem"), "reason should lead with rarest shared tag");
  assert.ok(openMap.get("t-rare").sim > openMap.get("t-attrs").sim);

  // Cost, social, and session similarity each increase score
  const base = {
    id: "dim-t", name: "Base", domain: "Making, Fixing & Craft",
    setting: "indoors", energy: "low", mentalLoad: "low",
    cost: "free", social: "solo", session: "flexible", tags: [], related: [],
  };
  const sameCost = { ...base, id: "same-cost", cost: "free", social: "group", session: "full-day" };
  const diffCost = { ...base, id: "diff-cost", cost: "high", social: "group", session: "full-day" };
  const sameSocial = { ...base, id: "same-soc", cost: "high", social: "solo", session: "full-day" };
  const eitherSocial = { ...base, id: "either-soc", cost: "high", social: "either", session: "full-day" };
  const sameSession = { ...base, id: "same-sess", cost: "high", social: "group", session: "flexible" };
  const dimMap = computeSimilarityMap(base, [base, sameCost, diffCost, sameSocial, eitherSocial, sameSession], { minScore: 0, limit: Infinity });
  assert.ok(dimMap.get("same-cost").sim > dimMap.get("diff-cost").sim, "matching cost should raise similarity");
  assert.ok(dimMap.get("same-soc").sim > dimMap.get("either-soc").sim, "exact social match should beat either");
  assert.ok(dimMap.get("either-soc").sim > dimMap.get("diff-cost").sim, "either social should beat mismatch");
  assert.ok(dimMap.get("same-sess").sim > dimMap.get("diff-cost").sim, "matching session should raise similarity");
});

test("the safety tag never makes two hobbies similar or recommended", () => {
  const mk = (id, domain, tags) => ({
    id, name: id, domain, tags, related: [], setting: "indoors", energy: "low",
    mentalLoad: "low", cost: "free", social: "solo", session: "flexible",
  });
  const catalog = [
    mk("src", "Puzzles & Games", ["safety"]),
    mk("warned", "Food, Home & Practical", ["safety"]),
    mk("plain", "Food, Home & Practical", []),
  ];
  const similar = computeSimilarityMap(catalog[0], catalog, { minScore: 0, limit: Infinity });
  assert.equal(similar.get("warned").sim, similar.get("plain").sim);
  assert.ok(!similar.get("warned").reason.includes("#safety"));
  const affinity = computeAffinityMap(catalog, { shortlisted: ["src"] });
  assert.equal(affinity.has("warned"), false);
});

test("A2 affinity map: seeds only from 4+ stars or unrated active/shortlisted, treats <=2 stars as negative", () => {
  const mk = (id, domain, tags, related = []) => ({
    id, name: id, domain, tags, related,
    setting: "indoors", energy: "low", mentalLoad: "low", cost: "free", social: "solo", session: "flexible",
  });
  const catalog = [
    mk("seed-a", "Puzzles & Games", ["alpha", "shared"]),
    mk("peer-a", "Puzzles & Games", ["alpha", "shared"]),
    mk("peer-a-rel", "Science, Observation & Learning", ["other"], []),
    mk("seed-b", "Making, Fixing & Craft", ["beta", "shared"]),
    mk("peer-b", "Making, Fixing & Craft", ["beta", "shared"]),
    mk("neutral", "Outdoors & Nature", ["gamma"]),
    mk("peer-g", "Outdoors & Nature", ["gamma"]),
  ];
  catalog[0].related = ["peer-a-rel"];

  // Unrated session-only hobby does NOT seed
  const sessOnly = { ...createDefaultState(), sessions: [{ id: "s1", hobbyId: "seed-a", date: "2026-12-20", minutes: 20, rating: 0, note: "" }] };
  assert.equal(computeAffinityMap(catalog, sessOnly).size, 0, "unrated session alone must not seed affinity");

  // 1-star or 2-star overall rating does NOT seed
  const lowRated = { ...createDefaultState(), ratings: { "seed-a": 1 } };
  assert.equal(computeAffinityMap(catalog, lowRated).size, 0, "1-star rating must not seed affinity");

  // 1-star session rating (even without overall rating) does NOT seed
  const lowSess = { ...createDefaultState(), sessions: [{ id: "s2", hobbyId: "seed-a", date: "2026-12-20", minutes: 20, rating: 2, note: "" }] };
  assert.equal(computeAffinityMap(catalog, lowSess).size, 0, "2-star session must not seed affinity");

  // 3-star rating does NOT seed
  const midRated = { ...createDefaultState(), ratings: { "seed-a": 3 } };
  assert.equal(computeAffinityMap(catalog, midRated).size, 0, "3-star rating must not seed affinity");

  // 4-star and 5-star ratings DO seed (5 > 4)
  const r4 = computeAffinityMap(catalog, { ...createDefaultState(), ratings: { "seed-a": 4 } });
  const r5 = computeAffinityMap(catalog, { ...createDefaultState(), ratings: { "seed-a": 5 } });
  assert.ok(r4.has("peer-a") && r5.has("peer-a"));
  assert.ok(r5.get("peer-a").sim > r4.get("peer-a").sim, "5-star seed should weigh more than 4-star");

  // Unrated active/shortlisted DO seed
  const unratedActive = computeAffinityMap(catalog, { ...createDefaultState(), active: ["seed-a"] });
  assert.ok(unratedActive.has("peer-a"), "unrated active hobby should seed affinity");
  const unratedShort = computeAffinityMap(catalog, { ...createDefaultState(), shortlisted: ["seed-b"] });
  assert.ok(unratedShort.has("peer-b"), "unrated shortlisted hobby should seed affinity");

  // <=2 stars acts as negative: drops self even if active, lowers related/tag peers, 1-star hits harder than 2-star
  const baseWithSeedB = computeAffinityMap(catalog, { ...createDefaultState(), ratings: { "seed-b": 5 } });
  const neg2 = computeAffinityMap(catalog, { ...createDefaultState(), active: ["seed-a"], ratings: { "seed-b": 5, "seed-a": 2 } });
  const neg1 = computeAffinityMap(catalog, { ...createDefaultState(), active: ["seed-a"], ratings: { "seed-b": 5, "seed-a": 1 } });
  assert.equal(neg1.has("seed-a"), false, "1-star hobby must not be recommended");
  const scoreOrZero = (map, id) => map.get(id)?.sim ?? 0;
  assert.ok(scoreOrZero(neg2, "peer-a") < scoreOrZero(baseWithSeedB, "peer-a"), "2-star hobby should lower score of matching peer");
  assert.ok(scoreOrZero(neg1, "peer-a") <= scoreOrZero(neg2, "peer-a"), "1-star penalty should be at least as strong as 2-star");
});

test("A3 Pick for Me: bench vs surprise modes, low-rating skip, at-home skip, recent picks, and shared setting helper", () => {
  const mk = (id, overrides = {}) => ({
    id, name: id, tagline: id, domain: "Puzzles & Games",
    cost: "free", setting: "indoors", social: "solo",
    setup: "quick", session: "flexible", learningCurve: "easy",
    commitment: "zero", energy: "low", mentalLoad: "low", tags: [], ...overrides,
  });
  const pool = [
    mk("a"),
    mk("b"),
    mk("c"),
    mk("venue-only", { location: { required: true, osmTags: ["sport=climbing"] } }),
    mk("hybrid-one", { setting: "hybrid" }),
  ];

  // mode: "bench" picks only from bench, returns null when empty
  const benchOnlyState = { ...createDefaultState(), shortlisted: ["a"] };
  assert.equal(pickContextHobby(pool, benchOnlyState, createDefaultFilters(), { mode: "bench" }).hobby.id, "a");
  assert.equal(pickContextHobby(pool, benchOnlyState, createDefaultFilters(), { mode: "bench", setting: "outdoors" }).hobby, null);

  // mode: "surprise" picks only untried non-bench hobbies, returns null when exhausted
  const triedState = { ...createDefaultState(), shortlisted: ["a"], tried: ["b", "c", "hybrid-one"] };
  assert.equal(pickContextHobby(pool, triedState, createDefaultFilters(), { mode: "surprise" }).hobby.id, "venue-only");
  assert.equal(pickContextHobby(pool, triedState, createDefaultFilters(), { mode: "surprise", atHome: true }).hobby, null);

  // Skips hobbies rated <= 2 (both overall and session ratings)
  const lowRatedState = {
    ...createDefaultState(),
    shortlisted: ["a", "b", "c"],
    ratings: { a: 1 },
    sessions: [{ id: "s1", hobbyId: "b", date: "2026-12-20", minutes: 10, rating: 2, note: "" }],
  };
  assert.equal(pickContextHobby(pool, lowRatedState, createDefaultFilters(), { mode: "bench" }).hobby.id, "c");

  // atHome skips location.required hobbies
  const venueState = { ...createDefaultState(), active: ["venue-only"] };
  assert.equal(pickContextHobby(pool, venueState, createDefaultFilters(), { mode: "bench", atHome: true }).hobby, null);
  assert.equal(pickContextHobby(pool, venueState, createDefaultFilters(), { mode: "bench", atHome: false }).hobby.id, "venue-only");

  // Recent picks cycles through pool without A, B, A repeats
  const threeState = { ...createDefaultState(), active: ["a", "b", "c"] };
  const picked = [];
  let recent = [];
  for (let i = 0; i < 4; i++) {
    const res = pickContextHobby(pool, threeState, createDefaultFilters(), { mode: "bench", recentIds: recent });
    assert.ok(res.hobby);
    picked.push(res.hobby.id);
    recent = [res.hobby.id, ...recent.filter((id) => id !== res.hobby.id)].slice(0, MAX_RECENT_PICKS);
  }
  assert.equal(new Set(picked.slice(0, 3)).size, 3, `expected all 3 hobbies before repeat, got ${picked.slice(0, 3).join(", ")}`);
  assert.equal(picked[3], picked[0], `expected least-recent hobby on 4th pick, got ${picked.join(", ")}`);

  // sanitizeState keeps recentPicks optional, deduped, and capped
  assert.deepEqual(sanitizeState({}).recentPicks, []);
  const sanRecent = sanitizeState({ recentPicks: ["a", "a", 42, "", "b", "c", "d", "e", "f", "g", "h", "i", "j"] });
  assert.deepEqual(sanRecent.recentPicks, ["a", "b", "c", "d", "e", "f", "g", "h"]);
  assert.equal(sanRecent.recentPicks.length, MAX_RECENT_PICKS);

  // Shared setting helper keeps picker and Explore identical for hybrid
  const exploreIndoors = filterAndSortHobbies(pool, createDefaultState(), { ...createDefaultFilters(), setting: "indoors" }).map((x) => x.hobby.id);
  assert.equal(exploreIndoors.includes("hybrid-one"), true);
  assert.equal(matchesSettingFilter(pool.find((h) => h.id === "hybrid-one"), "indoors"), true);
  assert.equal(matchesSettingFilter(pool.find((h) => h.id === "hybrid-one"), "outdoors"), true);
  assert.equal(matchesSettingFilter(pool.find((h) => h.id === "hybrid-one"), "on-screen"), false);
  assert.equal(matchesSettingFilter(pool.find((h) => h.id === "hybrid-one"), "hybrid"), true);
  const hybridState = { ...createDefaultState(), active: ["hybrid-one"] };
  assert.equal(pickContextHobby(pool, hybridState, createDefaultFilters(), { mode: "bench", setting: "indoors" }).hobby.id, "hybrid-one");
  assert.equal(pickContextHobby(pool, hybridState, createDefaultFilters(), { mode: "bench", setting: "outdoors" }).hobby.id, "hybrid-one");
  assert.equal(pickContextHobby(pool, hybridState, createDefaultFilters(), { mode: "bench", setting: "on-screen" }).hobby, null);
  assert.equal(pickContextHobby(pool, hybridState, createDefaultFilters(), { mode: "bench", setting: "hybrid" }).hobby.id, "hybrid-one");

  // UI split wording exists in index.html
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(indexHtml.includes("From my saved"));
  assert.ok(indexHtml.includes("Something new"));
  assert.ok(indexHtml.includes('id="picker-at-home"'));
  assert.ok(indexHtml.includes('<option value="hybrid">Indoors or out</option>'));
});

test("A4 Explore search, pills, skillCeiling filter, hybrid setting, and fresh tie-break", () => {
  const state = createDefaultState();

  // Word-start matching: "art" excludes substring-only hits like "start", "part", "smart"
  const artResults = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), query: "art" });
  assert.ok(artResults.length > 0 && artResults.length < 150, `expected word-start "art" hits (<150), got ${artResults.length}`);
  const wordStartArt = /(?:^|[^a-z0-9])art/i;
  for (const { hobby: h } of artResults) {
    const text = [h.name, h.tagline, h.summary, h.domain, h.setting, ...(h.tags || []), ...(h.gearTiers?.starter || [])].join(" ");
    assert.ok(wordStartArt.test(text), `expected word starting with "art" in ${h.id}`);
  }

  // Ranking: name hit > tag hit > tagline hit > summary/gear hit
  const synth = [
    { id: "s-sum", name: "Alpha", tagline: "Beta", summary: "Includes zenith craft", domain: "Making, Fixing & Craft", setting: "indoors", cost: "free", setup: "quick", session: "flexible", learningCurve: "easy", commitment: "zero", energy: "low", mentalLoad: "low", social: "solo", skillCeiling: "casual", tags: [], gearTiers: { starter: ["Tool"] }, resources: [], related: [] },
    { id: "s-line", name: "Gamma", tagline: "Zenith practice", summary: "Calm", domain: "Making, Fixing & Craft", setting: "indoors", cost: "free", setup: "quick", session: "flexible", learningCurve: "easy", commitment: "zero", energy: "low", mentalLoad: "low", social: "solo", skillCeiling: "casual", tags: [], gearTiers: { starter: ["Tool"] }, resources: [], related: [] },
    { id: "s-tag", name: "Delta", tagline: "Calm", summary: "Nice", domain: "Making, Fixing & Craft", setting: "indoors", cost: "free", setup: "quick", session: "flexible", learningCurve: "easy", commitment: "zero", energy: "low", mentalLoad: "low", social: "solo", skillCeiling: "casual", tags: ["zenith"], gearTiers: { starter: ["Tool"] }, resources: [], related: [] },
    { id: "s-name", name: "Modern Zenith", tagline: "Calm", summary: "Nice", domain: "Making, Fixing & Craft", setting: "indoors", cost: "free", setup: "quick", session: "flexible", learningCurve: "easy", commitment: "zero", energy: "low", mentalLoad: "low", social: "solo", skillCeiling: "casual", tags: [], gearTiers: { starter: ["Tool"] }, resources: [], related: [] },
    { id: "s-sub", name: "Bezenith", tagline: "Unrelated", summary: "Not word start", domain: "Making, Fixing & Craft", setting: "indoors", cost: "free", setup: "quick", session: "flexible", learningCurve: "easy", commitment: "zero", energy: "low", mentalLoad: "low", social: "solo", skillCeiling: "casual", tags: [], gearTiers: { starter: ["Tool"] }, resources: [], related: [] },
  ];
  const ranked = filterAndSortHobbies(synth, state, { ...createDefaultFilters(), query: "zenith" }).map((r) => r.hobby.id);
  assert.deepEqual(ranked, ["s-name", "s-tag", "s-line", "s-sum"]);
  assert.ok(searchRelevance(synth[3], "zenith", ["zenith"]) > searchRelevance(synth[2], "zenith", ["zenith"]));
  assert.ok(searchRelevance(synth[2], "zenith", ["zenith"]) > searchRelevance(synth[1], "zenith", ["zenith"]));
  assert.ok(searchRelevance(synth[1], "zenith", ["zenith"]) > searchRelevance(synth[0], "zenith", ["zenith"]));
  assert.equal(searchRelevance(synth[4], "zenith", ["zenith"]), 0);

  // Active-filter pills include dailyLife, status, and skillCeiling
  const pillsBox = { innerHTML: "" };
  renderActiveFilterPills(pillsBox, { ...createDefaultFilters(), dailyLife: true, status: "shortlisted", skillCeiling: "infinite" }, hobbies);
  assert.ok(pillsBox.innerHTML.includes('data-clear-filter="dailyLife"'));
  assert.ok(pillsBox.innerHTML.includes("Daily-life skill"));
  assert.ok(pillsBox.innerHTML.includes('data-clear-filter="status"'));
  assert.ok(pillsBox.innerHTML.includes("Status: Saved"));
  assert.ok(pillsBox.innerHTML.includes('data-clear-filter="skillCeiling"'));
  assert.ok(pillsBox.innerHTML.includes("Endless to learn"));
  // Default status "remaining" does not show a pill
  renderActiveFilterPills(pillsBox, createDefaultFilters(), hobbies);
  assert.ok(!pillsBox.innerHTML.includes('data-clear-filter="status"'));

  // skillCeiling filter works for every bucket
  for (const bucket of ["casual", "deep", "infinite"]) {
    const res = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), skillCeiling: bucket });
    const expected = hobbies.filter((h) => h.skillCeiling === bucket).length;
    assert.equal(res.length, expected);
    assert.ok(res.every((r) => r.hobby.skillCeiling === bucket));
  }

  // Indoors and Outdoors filters include all hybrid hobbies
  const hybridCount = hobbies.filter((h) => h.setting === "hybrid").length;
  const indoorsCount = hobbies.filter((h) => h.setting === "indoors").length;
  const outdoorsCount = hobbies.filter((h) => h.setting === "outdoors").length;
  assert.equal(filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), setting: "indoors" }).length, indoorsCount + hybridCount);
  assert.equal(filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), setting: "outdoors" }).length, outdoorsCount + hybridCount);
  assert.equal(filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), setting: "hybrid" }).length, hybridCount);

  // Fresh Explore tie-break: deterministic, all 8 domains in top 8, and replaces niche catalog-order top entries
  const front1 = filterAndSortHobbies(hobbies, state, createDefaultFilters()).slice(0, 8).map((r) => r.hobby);
  const front2 = filterAndSortHobbies(hobbies, state, createDefaultFilters()).slice(0, 8).map((r) => r.hobby);
  assert.deepEqual(front1.map((h) => h.id), front2.map((h) => h.id));
  assert.equal(new Set(front1.map((h) => h.domain)).size, 8);
  assert.ok(!front1.some((h) => h.id === "nandgame"), "fresh top 8 should not lead with NandGame");
  assert.ok(!front1.some((h) => h.id === "streetcomplete"), "fresh top 8 should not lead with StreetComplete");
  const quizHybrid = QUIZ_STEPS.find((s) => s.field === "settings").options.find((o) => o.val === "hybrid");
  assert.equal(quizHybrid.sub, "Mix of indoor, outdoor, or screen");
});

test("quiz: main questions, optional fine-tuning, and well-known easy hobbies first", () => {
  assert.equal(CORE_STEPS, 8);
  assert.deepEqual(QUIZ_STEPS.slice(0, CORE_STEPS).map((s) => s.field), ["vibe", "domains", "kinds", "settings", "maxCost", "social", "session", "intensity"]);
  const box = { innerHTML: "" };
  const state = createDefaultState();
  renderQuizView(box, {}, hobbies, state, { phase: "step", stepIndex: 0 });
  assert.ok(box.innerHTML.includes("Question 1 of 6"), "kinds and effort wait for an answer that needs them");
  renderQuizView(box, {}, hobbies, state, { phase: "step", stepIndex: CORE_STEPS });
  assert.ok(box.innerHTML.includes("Fine-tune 1 of 7"));
  renderQuizView(box, { vibe: "any" }, hobbies, state, { phase: "results" });
  assert.ok(box.innerHTML.includes("+ Fine-tune") && !box.innerHTML.includes('title="Edit Prep"'));
  const base = hobbies.find((h) => !h.popularity && h.learningCurve === "steep");
  const score = (extra) => scoreHobbyForQuiz({ ...base, ...extra }, { maxCost: "high" }).score;
  assert.ok(score({ popularity: 3 }) > score({}) && score({ learningCurve: "easy" }) > score({}));
});

test("quiz follow-ups depend on earlier answers", () => {
  const at = (field) => QUIZ_STEPS.findIndex((s) => s.field === field);
  assert.equal(nextQuizStep(at("vibe"), {}), at("domains"));
  assert.equal(nextQuizStep(at("domains"), {}), at("settings"), "no areas picked, so no kinds question");
  assert.equal(nextQuizStep(at("domains"), { domains: ["Food & Drink"] }), at("kinds"));
  assert.equal(nextQuizStep(at("session"), {}), null, "questions about home are fine-tuning, not part of the quiz");
  assert.equal(nextQuizStep(at("space"), { settings: ["outdoors"] }), at("maxSetup"), "nothing at home to ask about");
  assert.equal(nextQuizStep(at("session"), { settings: ["outdoors"], vibe: "active-body" }), at("intensity"));
  assert.equal(nextQuizStep(at("noise"), { vibe: "sharp-logic" }), at("maxSetup"));
  assert.equal(prevQuizStep(at("settings"), {}), at("domains"));
  assert.equal(prevQuizStep(0, {}), -1);
  assert.deepEqual(pruneQuiz({ domains: ["Food & Drink"], kinds: ["Music", "Cooking & Baking"], settings: ["outdoors"], noise: "quiet" }),
    { domains: ["Food & Drink"], kinds: ["Cooking & Baking"], settings: ["outdoors"] });

  const box = { innerHTML: "" };
  renderQuizView(box, { vibe: "sharp-logic" }, hobbies, createDefaultState(), { phase: "step", stepIndex: at("domains") });
  assert.ok(box.innerHTML.includes('data-val="Science"') && !box.innerHTML.includes('data-val="Food &amp; Drink"'));

  const top = (quiz) => hobbies.filter((h) => scoreHobbyForQuiz(h, quiz).score === Math.max(...hobbies.map((x) => scoreHobbyForQuiz(x, quiz).score)));
  assert.ok(top({ domains: ["Food & Drink"], kinds: ["Cooking & Baking"] }).every((h) => h.subdomain === "Cooking & Baking"));
  assert.ok(top({ noise: "quiet", mess: "clean", space: "small" }).every((h) => h.noise === "quiet" && h.mess === "clean" && h.space === "small"));
  assert.ok(top({ intensity: "high" }).every((h) => h.energy === "high"));

  const old = sanitizeState({ quiz: { domains: ["Food, Home & Practical"], kinds: ["Music", "nope"], noise: "quiet", mess: "bad" } }).quiz;
  assert.deepEqual(old, { noise: "quiet", kinds: ["Music"], domains: ["Food & Drink", "Home, Garden & Pets"] });
});

test("B6 duplicate gear field removed: data, validator, search, and Compare use gearTiers.starter", () => {
  for (const h of hobbies) {
    assert.equal("gear" in h, false, `unexpected legacy gear field on ${h.id}`);
    assert.ok(Array.isArray(h.gearTiers?.starter) && h.gearTiers.starter.length > 0, `missing gearTiers.starter on ${h.id}`);
  }

  // Search matches gearTiers.starter content
  const target = hobbies.find((h) => (h.gearTiers?.starter || []).some((s) => s.toLowerCase().includes("regex101")));
  assert.ok(target, "expected hobby with regex101 in gearTiers.starter");
  const found = filterAndSortHobbies(hobbies, createDefaultState(), { ...createDefaultFilters(), query: "regex101" });
  assert.ok(found.some((r) => r.hobby.id === target.id), "search should match gearTiers.starter");

  // Compare renders gearTiers.starter
  const cmpBox = { innerHTML: "" };
  const sample = hobbies.slice(0, 2);
  renderCompareModalBody(cmpBox, sample, createDefaultState());
  for (const h of sample) {
    assert.ok(cmpBox.innerHTML.includes(escapeHtml(h.gearTiers.starter.join(", "))), `compare should show gearTiers.starter for ${h.id}`);
  }

  // Service worker cache bumped for B6/A4 changes
  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*"hobby-atlas-v(\d+)"/);
  assert.ok(cacheMatch && Number(cacheMatch[1]) >= 41, `expected sw.js cache >= v41, got ${cacheMatch?.[0]}`);
});

test("B3 tag taxonomy: controlled list, no structured repeats, VIBE_TAGS valid, no singletons", () => {
  const allowedTags = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/allowed_tags.json"), "utf8"));
  const allowedSet = new Set(allowedTags);
  assert.ok(allowedTags.length >= 150 && allowedTags.length <= 250, `expected 150-250 allowed tags, got ${allowedTags.length}`);
  assert.equal(allowedSet.size, allowedTags.length, "allowed_tags.json must have unique entries");

  const banned = new Set(["offline", "indoor", "indoors", "outdoors", "quick", "free", "zero-commitment", "solo", "solo-friendly", "group", "easy", "deep", "casual", "active", "budget"]);
  for (const b of banned) {
    assert.ok(!allowedSet.has(b), `banned structured-field tag #${b} must not be in allowed_tags.json`);
  }

  const hobbies = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hobbies.json"), "utf8"));
  const counts = new Map();
  for (const h of hobbies) {
    assert.ok(Array.isArray(h.tags) && h.tags.length >= 2, `${h.id} must have at least 2 tags`);
    assert.equal(new Set(h.tags).size, h.tags.length, `${h.id} has duplicate tags`);
    for (const t of h.tags) {
      assert.ok(allowedSet.has(t), `${h.id} uses disallowed tag #${t}`);
      counts.set(t, (counts.get(t) || 0) + 1);
    }
  }
  const singletons = [...counts.entries()].filter(([, c]) => c === 1).map(([t]) => t);
  assert.deepEqual(singletons, [], `expected 0 single-use tags, got: ${singletons.join(", ")}`);

  const cocktail = hobbies.find((h) => h.id === "cocktail-making");
  assert.ok(cocktail && !cocktail.tags.includes("balance"), "cocktail-making must not carry #balance");

  // Every tag referenced in VIBE_TAGS must exist in allowed_tags.json
  const engineSrc = fs.readFileSync(path.join(ROOT, "js/engine.js"), "utf8");
  const vibeMatch = engineSrc.match(/const VIBE_TAGS = \{([\s\S]*?)\n\};/);
  assert.ok(vibeMatch, "could not locate VIBE_TAGS in js/engine.js");
  const vibeTags = [...vibeMatch[1].matchAll(/:\s*\[([^\]]*)\]/g)]
    .flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]));
  assert.ok(vibeTags.length >= 20, `expected VIBE_TAGS entries, got ${vibeTags.length}`);
  for (const vt of vibeTags) {
    assert.ok(allowedSet.has(vt), `VIBE_TAGS references unknown tag #${vt}`);
  }
});

test("A5 UI polish: popularity top 8, curve labels, pill hints, naming, quiz banner, drawer header/footer, mobile controls, and cache bump", () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const layoutCss = fs.readFileSync(path.join(ROOT, "styles/layout.css"), "utf8");
  const compCss = fs.readFileSync(path.join(ROOT, "styles/components.css"), "utf8");
  const mainJs = readAppSource();
  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");

  // 1. Curated popularity field: 40-60 hobbies across all domains, integers 1..3
  const popHobbies = hobbies.filter((h) => h.popularity !== undefined);
  assert.ok(popHobbies.length >= 40 && popHobbies.length <= 65, `expected 40-65 popularity hobbies, got ${popHobbies.length}`);
  assert.equal(new Set(popHobbies.map((h) => h.domain)).size, new Set(hobbies.map((h) => h.domain)).size);
  for (const h of popHobbies) {
    assert.ok(Number.isInteger(h.popularity) && h.popularity >= 1 && h.popularity <= 3, `invalid popularity ${h.popularity} on ${h.id}`);
  }
  const top8 = filterAndSortHobbies(hobbies, createDefaultState(), createDefaultFilters()).slice(0, 8).map((r) => r.hobby);
  assert.equal(new Set(top8.map((h) => h.domain)).size, 8, "fresh top 8 should be 8 different domains");
  assert.ok(top8.every((h) => h.popularity === 3), "fresh top 8 should be the tier-3 flagship hobbies");
  // Popularity does not override quiz matching or personal affinity
  const chessHobby = hobbies.find((h) => h.id === "lichess");
  const quizState = { ...createDefaultState(), quiz: { maxCost: "high", domains: ["Outdoors & Nature"], settings: ["outdoors"] } };
  const quizTop = filterAndSortHobbies(hobbies, quizState, { ...createDefaultFilters(), sort: "match" })[0].hobby;
  assert.equal(quizTop.domain, "Outdoors & Nature");
  assert.notEqual(chessHobby.domain, "Outdoors & Nature");

  // 2. Explore header shows subtitle & total dynamically (not sr-only, no hardcoded count)
  assert.ok(indexHtml.includes('id="hero-eyebrow" class="view-bar-meta'));
  assert.ok(!indexHtml.includes('id="hero-eyebrow" class="sr-only"'));
  assert.ok(mainJs.includes('catalog.length'));

  // 3. Quick toggles explain Flexible / Do anywhere
  assert.ok(indexHtml.includes("No venue needed"));
  assert.ok(indexHtml.includes('data-quick-anywhere="1" title="Do anywhere:'));

  // 4. Card and list lines say how easy the start is, in plain words
  const sampleItem = filterAndSortHobbies(hobbies, createDefaultState(), createDefaultFilters())[0];
  const cardHtml = renderCardHtml(sampleItem, createDefaultState());
  const ease = { easy: "Easy to start", moderate: "Takes some practice", steep: "Hard at first" }[sampleItem.hobby.learningCurve];
  assert.ok(cardHtml.includes(ease));
  assert.ok(!cardHtml.includes("Curve:") && !cardHtml.includes("Ceiling:"));
  const listHtml = renderListHtml([sampleItem], createDefaultState());
  assert.ok(listHtml.includes(ease));
  assert.ok(!listHtml.includes("Curve:") && !listHtml.includes("Ceiling:"));

  // 5. Consistent "Pick for Me" button naming & style across Explore, Bench, and Interests
  assert.ok(indexHtml.includes('id="open-picker-btn" class="btn btn-sm btn-primary"'));
  assert.ok(indexHtml.includes(">Pick for Me</button>"));
  const intBox = { innerHTML: "", querySelector: () => null };
  renderInterestsView(intBox, interests, createInterestFilters(), createDefaultState());
  assert.ok(intBox.innerHTML.includes('class="btn btn-sm btn-primary" data-int-random'));
  assert.ok(intBox.innerHTML.includes(">Pick for Me</button>"));
  assert.ok(!intBox.innerHTML.includes(">Surprise me</button>"));

  // 6. Interests phone Filters toggle button & collapsed panel by default
  assert.ok(intBox.innerHTML.includes('data-int-filters-toggle="1"'));
  assert.ok(intBox.innerHTML.includes('aria-expanded="false"'));
  assert.ok(intBox.innerHTML.includes('id="int-filters-panel" class="int-toolbar int-filters-panel"'));
  renderInterestsView(intBox, interests, { ...createInterestFilters(), tone: "dark" }, createDefaultState(), { filtersOpen: true });
  assert.ok(intBox.innerHTML.includes('aria-expanded="true"'));
  assert.ok(intBox.innerHTML.includes("int-filters-panel is-open"));
  assert.ok(intBox.innerHTML.includes("nav-pill tabular\">1</span>"));

  // 7. Match Quiz not promoted twice when no quiz taken
  assert.ok(mainJs.includes('banner.innerHTML = "";'));
  assert.ok(mainJs.includes('banner.classList.add("hidden");'));
  assert.ok(!mainJs.includes("Take Match Quiz →"));

  // 8. Quiz step 1 starts unanswered and hides teaser until TEASER_MIN_ANSWERS (3)
  assert.equal(TEASER_MIN_ANSWERS, 3);
  const qBox = { innerHTML: "" };
  renderQuizView(qBox, {}, hobbies, createDefaultState(), { phase: "step", stepIndex: 0 });
  assert.ok(!qBox.innerHTML.includes("quiz-teaser-bar"), "teaser must be hidden with 0 answers");
  assert.ok(!qBox.innerHTML.includes('aria-pressed="true"'), "step 1 must have no pre-selected option");
  renderQuizView(qBox, { maxCost: "free", social: "solo" }, hobbies, createDefaultState(), { phase: "step", stepIndex: 1 });
  assert.ok(!qBox.innerHTML.includes("quiz-teaser-bar"), "teaser must be hidden with 2 answers");
  renderQuizView(qBox, { maxCost: "free", social: "solo", settings: ["indoors"] }, hobbies, createDefaultState(), { phase: "step", stepIndex: 2 });
  assert.ok(qBox.innerHTML.includes("quiz-teaser-bar"), "teaser should show with 3 answers");

  // 9. Detail drawer: Find Similar in header, compact footer with More menu
  const els = {};
  const prevDoc = globalThis.document;
  globalThis.document = { getElementById: (id) => (els[id] ||= { innerHTML: "" }) };
  renderDetailDrawer(hobbies.find((h) => h.id === "home-cooking"), hobbies, createDefaultState());
  globalThis.document = prevDoc;
  assert.ok(els["drawer-header-content"].innerHTML.includes('data-find-similar="home-cooking"'));
  assert.ok(!els["drawer-body"].innerHTML.includes('data-find-similar='));
  assert.ok(els["drawer-footer"].innerHTML.includes('drawer-footer-primary'));
  assert.ok(els["drawer-footer"].innerHTML.includes('data-drawer-more-toggle="1"'));
  assert.ok(els["drawer-footer"].innerHTML.includes('id="drawer-footer-menu"'));
  for (const act of ["active", "star", "tried", "compare", "dismiss"]) {
    assert.ok(els["drawer-footer"].innerHTML.includes(`data-drawer-action="${act}"`), `missing footer action ${act}`);
  }

  // 10. CSS checks: wrapping drawer link pills, 1-col phone cards, hidden touch search hint, sw cache >= v43
  assert.ok(compCss.includes(".drawer-section .pill-group .btn"));
  assert.ok(compCss.includes("overflow-wrap: anywhere"));
  assert.ok(compCss.includes(".hobby-grid .card-actions { display: none; }"));
  assert.ok(layoutCss.includes("grid-template-columns: 1fr; gap: 12px;"));
  assert.ok(layoutCss.includes("(hover: none), (pointer: coarse)"));
  assert.ok(layoutCss.includes(".search-hint { display: none; }"));
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*"hobby-atlas-v(\d+)"/);
  assert.ok(cacheMatch && Number(cacheMatch[1]) >= 43, `expected sw.js cache >= v43, got ${cacheMatch?.[0]}`);
});

test("B7 resource levels: non-Reddit/Wikipedia links have level, tools sit above Also, and tool does not satisfy guide levels", () => {
  const NOT_A_GUIDE = /^https?:\/\/([a-z0-9-]+\.)*(reddit|wikipedia)\.(com|org)\//i;
  const GUIDE_LEVELS = ["start", "further", "advanced"];
  const VALID_LEVELS = new Set([...GUIDE_LEVELS, "tool"]);

  let toolCount = 0;
  for (const h of hobbies) {
    for (const r of h.resources || []) {
      const url = String(r.url || "");
      const isExtra = NOT_A_GUIDE.test(url);
      if ("level" in r) {
        assert.ok(VALID_LEVELS.has(r.level), `${h.id} has invalid resource level ${r.level}`);
        assert.equal(isExtra, false, `${h.id} Reddit/Wikipedia link cannot have a level: ${url}`);
        if (r.level === "tool") toolCount += 1;
      } else {
        assert.equal(isExtra, true, `${h.id} non-Reddit/Wikipedia link missing level: ${url}`);
      }
    }
    for (const lv of GUIDE_LEVELS) {
      assert.ok(
        (h.resources || []).some((r) => r.level === lv),
        `${h.id} missing required guide level '${lv}' (tool links must not count)`
      );
    }
  }
  assert.ok(toolCount > 0, "expected migrated tool links in data/hobbies.json");

  const els = {};
  const prevDocument = globalThis.document;
  globalThis.document = { getElementById: (id) => (els[id] ||= { innerHTML: "" }) };
  try {
    renderDetailDrawer(hobbies.find((h) => h.id === "nandgame"), hobbies, createDefaultState());
  } finally {
    globalThis.document = prevDocument;
  }
  const body = els["drawer-body"].innerHTML;
  const toolsIdx = body.indexOf("Tools & sites");
  const nandIdx = body.indexOf(">NandGame ");
  const alsoIdx = body.indexOf(">Also<");
  assert.ok(toolsIdx > -1 && nandIdx > toolsIdx, "NandGame tool link should render under Tools & sites");
  assert.ok(alsoIdx === -1 || nandIdx < alsoIdx, "NandGame tool link must not render under Also");

  // Confirm validate_catalog.py rejects unlevelled non-Reddit/Wiki, level on Reddit/Wiki, and tool-only guide coverage
  const pyCheck = `
import json, tempfile, sys
from pathlib import Path
sys.path.insert(0, "scripts")
import validate_catalog as vc

base = json.loads(vc.DATA.read_text(encoding="utf-8"))

def fails(mutator):
    doc = json.loads(json.dumps(base))
    mutator(doc)
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as tf:
        json.dump(doc, tf)
        tmp = Path(tf.name)
    old = vc.DATA
    vc.DATA = tmp
    try:
        vc.main()
    except SystemExit as e:
        return e.code == 1
    finally:
        vc.DATA = old
        tmp.unlink(missing_ok=True)
    return False

assert fails(lambda d: d[0]["resources"].append({"label": "NoLvl", "url": "https://example.com/nolvl"})), "missing level should fail"
assert fails(lambda d: d[0]["resources"].append({"label": "BadWiki", "url": "https://en.wikipedia.org/wiki/Test", "level": "tool"})), "tool on wikipedia should fail"
assert fails(lambda d: d[0]["resources"].append({"label": "BadReddit", "url": "https://www.reddit.com/r/test/", "level": "tool"})), "tool on reddit should fail"
assert fails(lambda d: [r.__setitem__("level", "tool") for r in d[0]["resources"] if r.get("level") == "start"]), "tool replacing start guide should fail"
assert fails(lambda d: d[0]["resources"].append({"label": "BadLvl", "url": "https://example.com/badlvl", "level": "other"})), "invalid level should fail"
print("PY_OK")
`;
  const out = execFileSync("python3", ["-c", pyCheck], { cwd: ROOT, encoding: "utf8" });
  assert.ok(out.includes("PY_OK"));
});

test("B4 ageLegal: required hobbies covered, Ireland wording, badges, drawer note, no hiding or filter", () => {
  const requiredIds = [
    "cocktail-making", "whisky-tasting", "wine-tasting", "food-and-wine-pairing",
    "craft-beer-tasting", "homebrewing", "wine-making", "mead-making", "cider-making",
    "target-shooting", "clay-shooting", "game-hunting", "airsoft",
    "track-days", "motorcycle-touring", "trail-motorcycling", "karting", "skydiving",
    "model-rocketry", "lockpicking-locksport", "stick-insect-keeping",
  ];
  const byId = new Map(hobbies.map((h) => [h.id, h]));
  for (const id of requiredIds) {
    const h = byId.get(id);
    assert.ok(h, `missing B4 hobby ${id}`);
    assert.ok(h.ageLegal && typeof h.ageLegal === "object", `${id} missing ageLegal`);
    assert.ok(typeof h.ageLegal.note === "string" && h.ageLegal.note.includes("Ireland"), `${id} ageLegal.note must mention Ireland`);
    if ("minAge" in h.ageLegal) {
      assert.ok(Number.isInteger(h.ageLegal.minAge) && h.ageLegal.minAge >= 0, `${id} invalid minAge`);
    }
  }
  assert.equal(formatAgeLegalBadge({ minAge: 18, note: "Ireland" }), "18+");
  assert.equal(formatAgeLegalBadge({ note: "Ireland" }), "Legal note");

  const state = createDefaultState();
  const cocktail = byId.get("cocktail-making");
  const locksport = byId.get("lockpicking-locksport");
  assert.match(renderCardHtml({ hobby: cocktail, quizMatch: null, affinity: null }, state), /class="badge badge-legal"[^>]*>18\+</);
  assert.match(renderCardHtml({ hobby: locksport, quizMatch: null, affinity: null }, state), /class="badge badge-legal"[^>]*>Legal note</);
  assert.match(renderListHtml([{ hobby: cocktail, quizMatch: null }], state), /class="list-tag is-legal"[^>]*>18\+</);

  // Drawer renders the legal callout note with escaped text
  const headerEl = { innerHTML: "" };
  const bodyEl = { innerHTML: "" };
  const footerEl = { innerHTML: "" };
  const prevDoc = globalThis.document;
  globalThis.document = {
    getElementById: (id) => (id === "drawer-header-content" ? headerEl : id === "drawer-body" ? bodyEl : id === "drawer-footer" ? footerEl : null),
  };
  try {
    renderDetailDrawer(cocktail, hobbies, state);
    assert.match(bodyEl.innerHTML, /age-legal-note/);
    assert.ok(bodyEl.innerHTML.includes("Ireland"));
    renderDetailDrawer(locksport, hobbies, state);
    assert.match(bodyEl.innerHTML, /Legal note/);
    assert.ok(bodyEl.innerHTML.includes("Criminal Justice (Theft and Fraud Offences) Act 2001"));
  } finally {
    globalThis.document = prevDoc;
  }

  // Nothing is hidden on default filters
  const allDefault = filterAndSortHobbies(hobbies, state, createDefaultFilters());
  for (const id of requiredIds) {
    assert.ok(allDefault.some((it) => it.hobby.id === id), `default Explore must not hide ${id}`);
  }
});

test("B5 weather and needsCar: outdoor/hybrid coverage, filtering, pills, drawer specs, and cache bump", () => {
  const validWeather = new Set(["all-weather", "fair-weather", "seasonal"]);
  const outdoorHybrid = hobbies.filter((h) => h.setting === "outdoors" || h.setting === "hybrid");
  assert.ok(outdoorHybrid.length > 0, "expected outdoor/hybrid hobbies");
  for (const h of outdoorHybrid) {
    assert.ok(validWeather.has(h.weather), `${h.id} missing/invalid weather: ${h.weather}`);
    assert.equal(typeof h.needsCar, "boolean", `${h.id} needs boolean needsCar`);
  }
  const byId = new Map(hobbies.map((h) => [h.id, h]));
  assert.equal(byId.get("animal-rescue").needsCar, true);
  assert.equal(byId.get("skydiving").weather, "fair-weather");
  assert.equal(byId.get("skydiving").needsCar, true);
  assert.equal(byId.get("skiing").weather, "seasonal");
  assert.equal(byId.get("daily-walking").weather, "all-weather");
  assert.equal(byId.get("daily-walking").needsCar, false);

  const state = createDefaultState();
  for (const w of validWeather) {
    const res = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), weather: w });
    assert.ok(res.length > 0, `expected hobbies for weather=${w}`);
    assert.ok(res.every((it) => it.hobby.weather === w), `all results must have weather=${w}`);
  }

  const carYes = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), access: "car" });
  const carNo = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), access: "no-car" });
  assert.ok(carYes.length > 0 && carNo.length > 0);
  assert.ok(carYes.every((it) => it.hobby.needsCar === true));
  assert.ok(carNo.every((it) => it.hobby.needsCar !== true));
  assert.equal(carYes.length + carNo.length, hobbies.length);

  // Active filter pills
  const pillBox = { innerHTML: "" };
  renderActiveFilterPills(pillBox, { ...createDefaultFilters(), weather: "fair-weather", access: "no-car" }, hobbies);
  assert.ok(pillBox.innerHTML.includes(`Weather: ${WEATHER_LABELS["fair-weather"]}`));
  assert.ok(pillBox.innerHTML.includes(ACCESS_LABELS["no-car"]));
  assert.ok(pillBox.innerHTML.includes('data-clear-filter="weather"'));
  assert.ok(pillBox.innerHTML.includes('data-clear-filter="access"'));

  // Drawer renders Weather & Getting there spec boxes for outdoor/hybrid hobbies
  const headerEl = { innerHTML: "" };
  const bodyEl = { innerHTML: "" };
  const footerEl = { innerHTML: "" };
  const prevDoc = globalThis.document;
  globalThis.document = {
    getElementById: (id) => (id === "drawer-header-content" ? headerEl : id === "drawer-body" ? bodyEl : id === "drawer-footer" ? footerEl : null),
  };
  try {
    renderDetailDrawer(byId.get("skydiving"), hobbies, state);
    assert.ok(bodyEl.innerHTML.includes("Weather") && bodyEl.innerHTML.includes("Fair-weather"));
    assert.ok(bodyEl.innerHTML.includes("Getting there") && bodyEl.innerHTML.includes("Car usually needed"));
    renderDetailDrawer(byId.get("cocktail-making"), hobbies, state);
    assert.ok(!bodyEl.innerHTML.includes('<div class="spec-k">Weather</div>'));
    assert.ok(!bodyEl.innerHTML.includes('<div class="spec-k">Getting there</div>'));
  } finally {
    globalThis.document = prevDoc;
  }

  // Service worker cache bumped to >= v44
  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*"hobby-atlas-v(\d+)"/);
  assert.ok(cacheMatch && Number(cacheMatch[1]) >= 44, `expected sw.js cache >= v44, got ${cacheMatch?.[0]}`);
});

test("exact budget: filtering, fee option, URL sync, pills, cost labels, and stored values", () => {
  const state = createDefaultState();
  const run = (patch) => filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), ...patch }).map((it) => it.hobby);
  assert.equal(run({ budget: "", noMonthly: false }).length, hobbies.length);
  for (const budget of ["0", "25", "200"]) {
    const res = run({ budget });
    assert.equal(res.length, hobbies.filter((h) => h.costBreakdown.startupEurMin <= Number(budget)).length);
  }
  const noFees = run({ budget: "50", noMonthly: true });
  assert.ok(noFees.length > 0 && noFees.every((h) => h.costBreakdown.startupEurMin <= 50 && h.costBreakdown.monthlyEurMin === 0));

  for (const [raw, want] of [["50", "50"], [" 12.9 ", "12"], ["0", "0"], ["-5", ""], ["abc", ""], ["", ""], [null, ""], ["Infinity", ""]]) {
    assert.equal(sanitizeBudget(raw), want, `sanitizeBudget(${raw})`);
  }

  const prevWindow = globalThis.window;
  let url = "";
  globalThis.window = {
    location: { protocol: "http:", pathname: "/", search: "?budget=40&nofees=1" },
    history: { state: null, replaceState: (_s, _t, next) => { url = next; } },
  };
  try {
    const filters = applyUrlToFilters(createDefaultFilters());
    assert.equal(filters.budget, "40");
    assert.equal(filters.noMonthly, true);
    syncFiltersToUrl(filters);
    assert.equal(url, "/?budget=40&nofees=1");
    syncFiltersToUrl(createDefaultFilters());
    assert.equal(url, "/?view=explore");
    window.location.search = "?budget=junk";
    assert.equal(applyUrlToFilters(createDefaultFilters()).budget, "");
  } finally {
    globalThis.window = prevWindow;
  }

  const pillBox = { innerHTML: "" };
  renderActiveFilterPills(pillBox, { ...createDefaultFilters(), budget: "0", noMonthly: true }, hobbies);
  assert.ok(pillBox.innerHTML.includes("Have €0 to start") && pillBox.innerHTML.includes('data-clear-filter="budget"'));
  assert.ok(pillBox.innerHTML.includes('data-clear-filter="noMonthly"'));

  const hobby = { ...hobbies[0], cost: "moderate", costBreakdown: { startupEurMin: 30, startupEurMax: 60, monthlyEurMin: 10, monthlyEurMax: 10 } };
  for (const html of [renderCardHtml({ hobby }, state, true), renderListHtml([{ hobby }], state, true)]) {
    assert.ok(html.includes("From €30 to start") && html.includes("€10/mo fee"));
  }
  for (const html of [renderCardHtml({ hobby }, state), renderListHtml([{ hobby }], state)]) {
    assert.ok(!html.includes("to start") && !html.includes("/mo"));
  }

  const stored = sanitizeState({ savedPresets: [{ id: "a", label: "A", patch: { budget: 25, noMonthly: true } }, { id: "b", label: "B", patch: { budget: "-1", cost: "free" } }] });
  assert.deepEqual(stored.savedPresets.map((p) => p.patch), [{ budget: "25", noMonthly: true }, { cost: "free" }]);
});

test("E interests fixes: unique hostnames, hub replacements, swaps, and casing", () => {
  const byId = new Map(interests.interests.map((it) => [it.id, it]));
  const exempt = new Set(["youtube.com", "openlibrary.org", "gutenberg.org"]);
  const isExempt = (host) => exempt.has(host) || [...exempt].some((e) => host.endsWith("." + e));

  for (const it of interests.interests) {
    const seen = new Set();
    for (const p of it.starterPicks) {
      if (/wikipedia\.org|reddit\.com/i.test(p.url)) continue;
      let host = new URL(p.url).hostname.toLowerCase();
      if (host.startsWith("www.")) host = host.slice(4);
      if (isExempt(host)) continue;
      assert.ok(!seen.has(host), `duplicate hostname '${host}' in interest '${it.id}'`);
      seen.add(host);
    }
    assert.ok(it.starterPicks.some((p) => !/wikipedia\.org|reddit\.com/i.test(p.url) && p.hub === true), `${it.id} missing solid hub`);
  }

  // Weak hubs and swapped picks removed
  const allUrls = interests.interests.flatMap((it) => it.starterPicks.map((p) => p.url));
  assert.ok(!allUrls.some((u) => u.includes("aesthetics.fandom.com")), "Fandom hub should be replaced");
  assert.ok(!allUrls.some((u) => u.includes("donegalrailway.com")), "Donegal county museum hub should be replaced");
  assert.ok(!allUrls.some((u) => u.includes("metmuseum.org/toah/")), "Met general timeline should be replaced");
  assert.ok(!allUrls.some((u) => u.includes("hubermanlab.com")), "Huberman Lab should be replaced");
  assert.ok(!allUrls.some((u) => u.includes("OL20366709W")), "Predictably Irrational should be replaced");

  // The Silk Roads kept only in silk-road-medieval-world
  const silkOwners = interests.interests
    .filter((it) => it.starterPicks.some((p) => p.url.includes("OL19666939W")))
    .map((it) => it.id);
  assert.deepEqual(silkOwners, ["silk-road-medieval-world"]);

  // Game theory source present in behavioral-economics
  assert.ok(byId.get("behavioral-economics").starterPicks.some((p) => p.url.includes("plato.stanford.edu/entries/game-theory/")));

  // Small fixes: Folk Horror Reddit title and Kane Pixels URL casing
  const folkReddit = byId.get("folk-horror").starterPicks.find((p) => p.url.includes("reddit.com/r/FolkHorror/"));
  assert.equal(folkReddit?.title, "r/FolkHorror");
  const kaneUrls = interests.interests
    .flatMap((it) => it.starterPicks)
    .filter((p) => p.url.toLowerCase().includes("kanepixels"))
    .map((p) => p.url);
  assert.ok(kaneUrls.length >= 2 && kaneUrls.every((u) => u === "https://www.youtube.com/@KanePixels"));
});

test("audit fixes: sw.js fallbacks, light-theme WCAG contrast, and no nested buttons", async () => {
  // 1. sw.js fetch handler offline + 5xx fallbacks
  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const listeners = {};
  const cacheCalls = [];
  const store = new Map();
  let nextFetch = () => Promise.reject(new Error("offline"));
  const ctx = {
    URL,
    self: {
      location: { origin: "https://example.test" },
      addEventListener: (type, fn) => { listeners[type] = fn; },
      skipWaiting: () => {},
      clients: { claim: () => {} },
    },
    caches: {
      open: async () => ({ put: async () => {} }),
      keys: async () => [],
      delete: async () => true,
      match: async (req, opts) => {
        cacheCalls.push({ req, opts });
        if (typeof req === "string") return store.get(req);
        if (opts?.ignoreSearch) {
          const base = req.url.split("?")[0];
          return store.get(base);
        }
        return store.get(req.url);
      },
    },
    fetch: (req) => nextFetch(req),
  };
  vm.runInNewContext(swSrc, ctx);
  const dispatch = async (req) => {
    let respPromise;
    listeners.fetch({ request: req, respondWith: (p) => { respPromise = p; } });
    return respPromise;
  };

  store.set("./index.html", { tag: "index-html" });
  store.set("https://example.test/data/hobbies.json", { tag: "hobbies-json" });

  // Offline navigation with query params falls back to ./index.html
  assert.equal((await dispatch({ method: "GET", mode: "navigate", url: "https://example.test/?view=bench&hobby=lichess" })).tag, "index-html");

  // Offline navigation falls back to ./ when ./index.html is missing
  store.delete("./index.html");
  store.set("./", { tag: "root-html" });
  assert.equal((await dispatch({ method: "GET", mode: "navigate", url: "https://example.test/?view=quiz" })).tag, "root-html");
  store.set("./index.html", { tag: "index-html" });

  // Offline non-navigate uses ignoreSearch: true
  assert.equal((await dispatch({ method: "GET", mode: "cors", url: "https://example.test/data/hobbies.json?v=1" })).tag, "hobbies-json");
  assert.equal(cacheCalls.at(-1).opts?.ignoreSearch, true);

  // 5xx falls back to cache when cached, or returns original 5xx when uncached
  nextFetch = async () => ({ status: 503, ok: false, type: "basic", tag: "server-503" });
  assert.equal((await dispatch({ method: "GET", mode: "navigate", url: "https://example.test/?view=explore" })).tag, "index-html");
  assert.equal((await dispatch({ method: "GET", mode: "cors", url: "https://example.test/uncached.json" })).status, 503);

  // 404 is NOT replaced with cached fallback
  nextFetch = async () => ({ status: 404, ok: false, type: "basic", tag: "not-found" });
  assert.equal((await dispatch({ method: "GET", mode: "cors", url: "https://example.test/data/hobbies.json" })).status, 404);

  // 2. Light-theme token WCAG contrast >= 4.5:1
  const tokensCss = fs.readFileSync(path.join(ROOT, "styles/tokens.css"), "utf8");
  const rootBlock = tokensCss.match(/:root\s*\{([\s\S]*?)\}/)[1];
  const tok = (name) => rootBlock.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
  const lum = (hex) => {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  };
  const ratio = (a, b) => {
    const [la, lb] = [lum(a), lum(b)];
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  for (const fg of ["--accent", "--ok", "--star"]) {
    for (const bg of ["--bg", "--surface", "--surface-2"]) {
      const r = ratio(tok(fg), tok(bg));
      assert.ok(r >= 4.5, `light ${fg} (${tok(fg)}) on ${bg} (${tok(bg)}) contrast ${r.toFixed(2)} < 4.5`);
    }
  }
  const onAccentRatio = ratio(tok("--on-accent"), tok("--accent"));
  assert.ok(onAccentRatio >= 4.5, `light --on-accent on --accent contrast ${onAccentRatio.toFixed(2)} < 4.5`);

  // 3. No nested <button> inside role="button" containers across Explore, Bench, Interests
  const state = {
    ...createDefaultState(),
    active: [hobbies[0].id],
    shortlisted: [hobbies[1].id],
    tried: [hobbies[2].id],
    interests: { ...createDefaultState().interests, following: [interests.interests[0].id] },
  };
  const items = filterAndSortHobbies(hobbies, state, createDefaultFilters());
  const themeMap = new Map(interests.themes.map((t) => [t.id, t]));
  const benchBox = { innerHTML: "" };
  renderBenchView(benchBox, hobbies, state, "all");
  const fragments = {
    card: renderCardHtml(items[0], state),
    list: renderListHtml(items.slice(0, 2), state),
    bench: benchBox.innerHTML,
    interestRow: renderInterestRowHtml(interests.interests[0], themeMap, state, true),
    interestCard: renderInterestCardHtml(interests.interests[0], themeMap, state),
  };
  for (const [name, html] of Object.entries(fragments)) {
    assert.ok(html.includes('class="card-primary-btn"'), `${name} should use card-primary-btn`);
    if (name !== "bench") {
      assert.ok(!html.includes('role="button"'), `${name} should not use role="button" container`);
    }
  }
  // Bench active-stack row keeps sibling role="button" (no nested button inside it)
  assert.ok(!/<div class="hairline-row bench-row"[^>]*role="button"/.test(fragments.bench), "bench-row should not carry role=button");
});

test("remapMergedIds preserves colliding keys structurally without rewriting unrelated text", () => {
  const mergedNotes1 = sanitizeState({
    notes: { "3d-modelling": "old note", "blender-3d": "new note" },
  });
  const mergedNotes2 = sanitizeState({
    notes: { "blender-3d": "new note", "3d-modelling": "old note" },
  });
  assert.equal(mergedNotes1.notes["blender-3d"], "new note\n\nold note");
  assert.equal(mergedNotes2.notes["blender-3d"], "new note\n\nold note");
  assert.equal(mergedNotes1.notes["3d-modelling"], undefined);

  const dupNotes = sanitizeState({
    notes: { "3d-modelling": "same text", "blender-3d": "same text" },
  });
  assert.equal(dupNotes.notes["blender-3d"], "same text");

  // Unrelated note values equal to a merged hobby ID are not rewritten
  const literalVal = sanitizeState({
    notes: { lichess: "canoeing" },
    sessions: [{ id: "s1", hobbyId: "3d-modelling", date: "2026-12-20", minutes: 20, rating: 4, note: "canoeing" }],
    custom: [{ id: "my-c", name: "canoeing", related: ["3d-modelling", "blender-3d"] }],
    interests: { custom: [{ id: "ci-1", name: "Water", relatedHobbies: ["canoeing", "kayaking-and-canoeing"] }] },
  });
  assert.equal(literalVal.notes.lichess, "canoeing");
  assert.equal(literalVal.sessions[0].hobbyId, "blender-3d");
  assert.equal(literalVal.sessions[0].note, "canoeing");
  assert.equal(literalVal.custom[0].name, "canoeing");
  assert.deepEqual(literalVal.custom[0].related, ["blender-3d"]);
  assert.deepEqual(literalVal.interests.custom[0].relatedHobbies, ["kayaking-and-canoeing"]);

  // Ratings: canonical wins regardless of key order; invalid canonical falls back to valid old
  const r1 = sanitizeState({ ratings: { "3d-modelling": 3, "blender-3d": 5 } });
  const r2 = sanitizeState({ ratings: { "blender-3d": 5, "3d-modelling": 3 } });
  const r3 = sanitizeState({ ratings: { "blender-3d": "bad", "3d-modelling": 4 } });
  assert.equal(r1.ratings["blender-3d"], 5);
  assert.equal(r2.ratings["blender-3d"], 5);
  assert.equal(r3.ratings["blender-3d"], 4);

  // quizRejections: canonical wins; invalid canonical falls back to valid old
  const rej = sanitizeState({
    quizRejections: {
      "3d-modelling": { reason: "cost", cost: "low" },
      "blender-3d": { reason: "setup", setup: "heavy" },
      "canoeing": { reason: "setting", setting: "outdoors" },
      "kayaking-and-canoeing": { reason: "bogus" },
    },
  });
  assert.equal(rej.quizRejections["blender-3d"].reason, "setup");
  assert.equal(rej.quizRejections["kayaking-and-canoeing"].reason, "setting");

  // stepsDone & nextStepsDone union and dedupe
  const steps = sanitizeState({
    stepsDone: { "3d-modelling": [0, 2], "blender-3d": [1, 2] },
    nextStepsDone: { "canoeing": [0], "kayaking-and-canoeing": [1] },
    sessionUnits: { "3d-modelling": "renders", "blender-3d": "scenes" },
    projects: [{ id: "p1", hobbyId: "3d-modelling", title: "Donut" }],
    gearInventory: [{ id: "g1", hobbyId: "canoeing", name: "Paddle" }],
    shortlisted: ["3d-modelling", "blender-3d"],
  });
  assert.deepEqual(steps.stepsDone["blender-3d"].sort(), [0, 1, 2]);
  assert.deepEqual(steps.nextStepsDone["kayaking-and-canoeing"].sort(), [0, 1]);
  assert.equal(steps.sessionUnits["blender-3d"], "scenes");
  assert.equal(steps.projects[0].hobbyId, "blender-3d");
  assert.equal(steps.gearInventory[0].hobbyId, "kayaking-and-canoeing");
  assert.deepEqual(steps.shortlisted, ["blender-3d"]);
});

test("sanitizeState hardens malformed backups, caps sizes, and blocks prototype keys", () => {
  for (const bad of [null, undefined, 42, "str", true, []]) {
    assert.deepEqual(sanitizeState(bad), createDefaultState());
  }

  const huge = "x".repeat(25000);
  const protoNotes = JSON.parse('{"__proto__":{"polluted":true},"constructor":"bad","prototype":"bad","lichess":"ok"}');
  const protoRatings = JSON.parse('{"__proto__":5,"lichess":4,"arr":[5],"bool":true}');
  const protoRejects = JSON.parse('{"__proto__":{"reason":"cost"},"bouldering":{"reason":"cost","cost":"moderate"}}');
  const protoSteps = JSON.parse('{"__proto__":[1],"lichess":[0,1,1,"bad",-1,1001]}');
  const protoUnits = JSON.parse('{"__proto__":"evil","lichess":"games"}');
  const protoPatch = JSON.parse('{"__proto__":{"x":1},"cost":"free","dailyLife":true,"nested":{}}');

  const malformed = sanitizeState({
    shortlisted: [null, 42, {}, "__proto__", "lichess", "a".repeat(500), "lichess"],
    dismissed: Array.from({ length: 3000 }, (_, i) => `h-${i}`),
    ratings: protoRatings,
    notes: { ...protoNotes, badNum: 123, badObj: { a: 1 }, badArr: ["x"], huge },
    stepsDone: protoSteps,
    nextStepsDone: { bad: "not-array", lichess: [2] },
    quizRejections: protoRejects,
    sessionUnits: protoUnits,
    savedPresets: [{ id: "p1", label: "Test", patch: protoPatch }],
    sessions: [
      { id: "s1", hobbyId: "lichess", date: "2026-12-20", minutes: Infinity, rating: 5, note: huge, extra: "drop-me" },
      { id: "s2", hobbyId: 999, date: "2026-12-20", minutes: 10 },
    ],
    hobbyBudget: true,
    location: { lat: null, lon: null, label: "Null Island" },
    gearInventory: [{ id: "g1", name: "Item", url: "javascript:alert(1)", price: true }],
    custom: [
      null,
      "bad",
      { id: "no-name" },
      { id: "num-name", name: 123 },
      { id: "ok-c", name: "z".repeat(500), tagline: 42, tags: [null, "tag-" + "t".repeat(100)], resources: [{ label: "Bad", url: "javascript:alert(1)" }, { label: "Good", url: "https://example.com" }], firstTenMinutes: [null, "Step 1"] },
    ],
    interests: {
      following: [null, "cryptids", "__proto__"],
      notes: { ...protoNotes, cryptids: 999, "navajo-folklore": huge },
      ratings: protoRatings,
    },
    quiz: { settings: [], domains: [] },
  });

  // Prototype was never polluted
  assert.equal(({}).polluted, undefined);
  assert.equal(Object.hasOwn(malformed.ratings, "__proto__"), false);
  assert.equal(Object.hasOwn(malformed.notes, "__proto__"), false);
  assert.equal(Object.hasOwn(malformed.notes, "constructor"), false);
  assert.equal(Object.hasOwn(malformed.notes, "prototype"), false);
  assert.equal(Object.hasOwn(malformed.quizRejections, "__proto__"), false);
  assert.equal(Object.hasOwn(malformed.stepsDone, "__proto__"), false);
  assert.equal(Object.hasOwn(malformed.sessionUnits, "__proto__"), false);
  assert.equal(Object.hasOwn(malformed.savedPresets[0].patch, "__proto__"), false);
  assert.equal(Object.hasOwn(malformed.interests.notes, "__proto__"), false);

  // Types and caps enforced
  assert.deepEqual(malformed.ratings, { lichess: 4 });
  assert.equal(malformed.notes.badNum, undefined);
  assert.equal(malformed.notes.badObj, undefined);
  assert.equal(malformed.notes.badArr, undefined);
  assert.equal(malformed.notes.huge.length, 10000);
  assert.deepEqual(malformed.stepsDone, { lichess: [0, 1] });
  assert.deepEqual(malformed.nextStepsDone, { lichess: [2] });
  assert.equal(malformed.dismissed.length, 2000);
  assert.equal(malformed.shortlisted.length, 2);
  assert.equal(malformed.shortlisted[0], "lichess");
  assert.equal(malformed.shortlisted[1].length, 120);
  assert.deepEqual(malformed.savedPresets[0].patch, { cost: "free", dailyLife: true });
  assert.equal(malformed.sessions.length, 1);
  assert.equal(malformed.sessions[0].minutes, 0);
  assert.equal(malformed.sessions[0].note.length, 2000);
  assert.equal("extra" in malformed.sessions[0], false);
  assert.equal(malformed.hobbyBudget, null);
  assert.equal(malformed.location, null);
  assert.equal(malformed.gearInventory[0].url, "");
  assert.equal(malformed.gearInventory[0].price, null);
  assert.equal(malformed.custom.length, 1);
  assert.equal(malformed.custom[0].name.length, 120);
  assert.equal(malformed.custom[0].tagline, "");
  assert.equal(malformed.custom[0].tags.length, 1);
  assert.equal(malformed.custom[0].tags[0].length, 60);
  assert.equal(malformed.custom[0].resources.length, 1);
  assert.deepEqual(malformed.custom[0].firstTenMinutes, ["Step 1"]);
  assert.deepEqual(malformed.interests.following, ["cryptids"]);
  assert.equal(malformed.interests.notes.cryptids, undefined);
  assert.equal(malformed.interests.notes["navajo-folklore"].length, 10000);
  assert.equal(malformed.quiz, null);

  // Rendering with sanitized malformed backup must not throw
  const all = [...malformed.custom, ...hobbies];
  const qBox = { innerHTML: "" };
  assert.doesNotThrow(() => renderQuizView(qBox, getQuizDraft(malformed), all, malformed, { phase: "results" }));
  const intNodes = { "[data-int-summary]": { textContent: "" }, "[data-int-grid]": { innerHTML: "" }, "[data-int-empty]": { classList: { toggle() {} } } };
  const intBox = { innerHTML: "", querySelector: (sel) => intNodes[sel] || null };
  assert.doesNotThrow(() => renderInterestsView(intBox, interests, createInterestFilters(), malformed));
});

test("saveState surfaces quota errors and main.js guards file import size, quota toasts, and empty quiz saves", async () => {
  const { saveState } = await import("../js/state.js");
  const prevStorage = globalThis.localStorage;
  let capturedErr = null;
  globalThis.localStorage = {
    setItem() { throw new Error("QuotaExceededError"); },
  };
  try {
    const ok = saveState(createDefaultState(), (err) => { capturedErr = err; });
    assert.equal(ok, false);
    assert.ok(capturedErr && capturedErr.message === "QuotaExceededError");
  } finally {
    globalThis.localStorage = prevStorage;
  }

  const mainJs = readAppSource();
  // 5 MB file import cap checked before reading file text
  const capMatch = mainJs.match(/MAX_IMPORT_BYTES\s*=\s*5\s*\*\s*1024\s*\*\s*1024/);
  assert.ok(capMatch, "expected 5 MB MAX_IMPORT_BYTES constant in the app sources");
  const sizeCheckIdx = mainJs.indexOf("file.size > MAX_IMPORT_BYTES");
  const readTextIdx = mainJs.indexOf("file.text()");
  assert.ok(sizeCheckIdx > -1 && readTextIdx > sizeCheckIdx, "file size cap must run before file.text()");

  // Every saveState call goes through persistState, which returns the boolean and shows storage-full toast
  const saveCalls = mainJs.match(/\bsaveState\(/g) || [];
  assert.equal(saveCalls.length, 1, "all saves in the app should go through persistState()");
  assert.ok(mainJs.includes("return saveState(app.state,"));
  assert.ok(mainJs.includes("Could not save: storage full"));

  // Success toasts after persistState must not overwrite the storage-full error toast
  assert.ok(mainJs.includes("if (toast && saved) showToast("));
  assert.ok(mainJs.includes("if (saved) showToast(`Undid:"));
  assert.ok(mainJs.includes("if (saved) showToast(`Imported ${file.name}`"));
  assert.ok(mainJs.includes('if (saved) showToast("Backup imported"'));
  assert.ok(mainJs.includes('if (saved) showToast("All local data reset"'));

  // Empty quiz draft is rejected by saveQuiz, Skip to matches, Apply, and sanitizeState
  assert.equal(countAnsweredQuizSteps({}), 0);
  assert.equal(countAnsweredQuizSteps({ settings: [], domains: [] }), 0);
  assert.equal(sanitizeState({ quiz: {} }).quiz, null);
  const emptyQuizFiltered = filterAndSortHobbies(hobbies, sanitizeState({ quiz: {} }), createDefaultFilters());
  assert.ok(emptyQuizFiltered.every((item) => item.quizMatch === null), "empty sanitized quiz must not produce 0% match badges");

  assert.match(mainJs, /function saveQuiz\(\)\s*\{\s*if \(countAnsweredQuizSteps\(app\.quizDraft\) === 0\) return false;/);
  assert.match(mainJs, /data-quiz-show-results[\s\S]{0,200}countAnsweredQuizSteps\(app\.quizDraft\) === 0/);
  assert.match(mainJs, /data-quiz-apply[\s\S]{0,120}if \(!saveQuiz\(\)\)/);
});

test("overpassEndpoints uses the Britain and Ireland server only inside its area", () => {
  assert.match(overpassEndpoints(54.95, -7.73)[0], /atownsend/);
  for (const [lat, lon] of [[48.85, 2.35], [40.71, -74.0]]) {
    assert.ok(overpassEndpoints(lat, lon).every((u) => !u.includes("atownsend")));
  }
});

test("Find Nearby narrows a full reply, keeps repair stands and drops cliffs for indoor hobbies", async () => {
  const here = { lat: 53.35, lon: -6.26 };
  const node = (id, tags, lat = 53.35) => ({ type: "node", id, lat, lon: -6.26, tags });
  const radii = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (_url, { body }) => {
    const radius = Number(decodeURIComponent(body).match(/around:(\d+)/)[1]);
    radii.push(radius);
    const far = Array.from({ length: 2000 }, (_, i) => node(i, { name: `Far ${i}` }, 53.5));
    const near = [
      node(9001, { name: "Close Wall" }),
      node(9002, { name: "Sea Cliff", natural: "cliff" }),
      node(9003, { amenity: "bicycle_repair_station" }, 53.351),
    ];
    return { ok: true, json: async () => ({ elements: radius > 20000 ? far : near }) };
  };
  try {
    const venues = await findNearbyVenues({ osmTags: ["sport=climbing"] }, here, 25, { indoorOnly: true });
    assert.deepEqual(radii, [25000, 8333]);
    assert.deepEqual(venues.map((v) => v.name), ["Close Wall", "Bike repair stand"]);
  } finally {
    globalThis.fetch = realFetch;
  }
  const main = readAppSource();
  assert.match(main, /h\.setting === "indoors"/);
});

test("subdomains cover their domains and filter Explore", () => {
  for (const h of hobbies) {
    const groups = SUBDOMAINS[h.domain];
    assert.ok(groups ? groups.includes(h.subdomain) : h.subdomain === undefined, h.id);
  }
  const domain = "Music & Performance";
  const filters = { ...createDefaultFilters(), domain, subdomain: "Music" };
  const out = filterAndSortHobbies(hobbies, createDefaultState(), filters);
  assert.equal(out.length, hobbies.filter((h) => h.domain === domain && h.subdomain === "Music").length);
  const box = { innerHTML: "", classList: { toggle() {} }, style: { setProperty() {} } };
  renderSubdomainStrip(box, hobbies, domain, "Music");
  assert.match(box.innerHTML, /data-subdomain-chip="Music"/);
  renderSubdomainStrip(box, hobbies, "all");
  assert.equal(box.innerHTML, "");
});

test("trapTarget wraps Tab inside an open panel", () => {
  const items = ["a", "b", "c"];
  assert.equal(trapTarget(items, "c", false), "a");
  assert.equal(trapTarget(items, "a", true), "c");
  assert.equal(trapTarget(items, "b", false), null);
  assert.equal(trapTarget(items, "outside", false), "a");
  assert.equal(trapTarget([], "a", false), null);
});

test("restoreFocusKey falls back to the neighbour of a removed control", () => {
  const focused = [];
  const el = (name) => ({ focus: () => focused.push(name) });
  const root = { querySelector: () => null, querySelectorAll: () => [el("first"), el("last")] };
  assert.equal(restoreFocusKey({ selector: "gone", group: "g", index: 5 }, root), true);
  assert.equal(restoreFocusKey({ selector: "gone" }, root), false);
  assert.deepEqual(focused, ["last"]);
});

test("accent, ok and unfilled-star colours meet contrast on light and dark surfaces", () => {
  const css = fs.readFileSync(path.join(ROOT, "styles/tokens.css"), "utf8");
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const tint = (fg, alpha, bg) => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha));
  const [light, dark] = css.split('[data-theme="dark"]');
  const token = (block, name) => rgb(block.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))[1]);
  for (const name of ["bg", "surface", "surface-2"]) {
    const bg = token(light, name);
    assert.ok(ratio(token(light, "accent"), tint([197, 106, 60], 0.13, bg)) >= 4.5, `accent on ${name}`);
    assert.ok(ratio(token(light, "ok"), tint([21, 128, 61], 0.1, bg)) >= 4.5, `ok on ${name}`);
  }
  for (const block of [light, dark]) assert.ok(ratio(token(block, "star-off"), token(block, "surface")) >= 3);
});

test("needs, yields and on-the-go filters", () => {
  const items = JSON.parse(fs.readFileSync(path.join(ROOT, "data/own_items.json"), "utf8"));
  const itemIds = new Set(items.map((it) => it.id));
  for (const h of hobbies) {
    assert.ok(h.needs === null || h.needs.every((r) => r.length && r.every((id) => itemIds.has(id))), h.id);
    if (h.needs) assert.equal(h.costBreakdown.monthlyEurMin, 0, h.id);
  }

  const run = (patch, owned = []) => filterAndSortHobbies(
    hobbies, { ...createDefaultState(), owned }, { ...createDefaultFilters(), ...patch },
  ).map((x) => x.hobby);

  const nothing = run({ owned: true });
  assert.ok(nothing.length > 0 && nothing.every((h) => h.needs.length === 0));
  const withPhone = run({ owned: true }, ["smartphone"]);
  assert.ok(withPhone.length > nothing.length);
  assert.ok(withPhone.every((h) => h.needs.every((r) => r.includes("smartphone"))));
  // Owning everything on the list still never covers a hobby that needs a purchase.
  assert.ok(run({ owned: true }, [...itemIds]).every((h) => h.needs !== null));
  const sketch = { id: "x", needs: [["sketchbook"], ["computer", "smartphone"]] };
  assert.equal(canStartWithOwned(sketch, new Set(["sketchbook"])), false);
  assert.equal(canStartWithOwned(sketch, new Set(["sketchbook", "smartphone"])), true);
  assert.equal(canStartWithOwned({ needs: null }, itemIds), false);
  assert.equal(canStartWithOwned({}, itemIds), false);

  for (const result of ["wear", "eat", "display", "give", "skill"]) {
    const got = run({ yields: result });
    assert.ok(got.length > 0 && got.every((h) => h.yields.includes(result)), result);
  }
  const go = run({ onTheGo: true });
  assert.ok(go.some((h) => h.id === "daily-reading") && go.every((h) => h.onTheGo === true));

  assert.deepEqual(sanitizeState({ dismissed: [] }).owned, []);
  assert.deepEqual(sanitizeState({ owned: ["bicycle", "bicycle", 4, "__proto__"] }).owned, ["bicycle"]);

  const pills = { innerHTML: "" };
  renderActiveFilterPills(pills, { ...createDefaultFilters(), yields: "eat", onTheGo: true, owned: true });
  for (const key of ["yields", "onTheGo", "owned"]) assert.ok(pills.innerHTML.includes(`data-clear-filter="${key}"`), key);
});

test("result, on-the-go and owned filters sync with the URL", () => {
  const original = globalThis.window;
  let written = "";
  globalThis.window = {
    location: { protocol: "https:", pathname: "/", search: "?result=wear&go=1&own=1" },
    history: { state: null, replaceState: (_s, _t, url) => { written = url; } },
  };
  try {
    const filters = applyUrlToFilters(createDefaultFilters());
    assert.deepEqual([filters.yields, filters.onTheGo, filters.owned], ["wear", true, true]);
    syncFiltersToUrl(filters);
    assert.equal(written, "/?result=wear&go=1&own=1");
    window.location.search = "?result=nonsense";
    assert.equal(applyUrlToFilters(createDefaultFilters()).yields, "all");
  } finally {
    globalThis.window = original;
  }
});

test("Pairs well with: data schema, drawer output, escaping, and offline copies", () => {
  const pairs = JSON.parse(fs.readFileSync(path.join(ROOT, "data/pairs.json"), "utf8"));
  const ids = new Set(hobbies.map((h) => h.id));
  for (const [id, list] of Object.entries(pairs)) {
    assert.ok(ids.has(id), `unknown pairs key ${id}`);
    assert.ok(list.length >= 1 && list.length <= 2, `${id}: one or two pairs`);
    for (const p of list) assert.ok(ids.has(p.id) && p.id !== id && p.idea.endsWith("."), `${id}: bad pair ${p.id}`);
  }

  const els = {};
  const prevDocument = globalThis.document;
  globalThis.document = { getElementById: (id) => (els[id] ||= { innerHTML: "" }) };
  const draw = (hobby, data) => {
    renderDetailDrawer(hobby, hobbies, createDefaultState(), null, null, data);
    return els["drawer-body"].innerHTML;
  };
  const hobby = hobbies.find((h) => h.id === "hiking");
  const real = draw(hobby, pairs);
  const hostile = draw(hobby, { hiking: [{ id: "photography", idea: '<img src=x onerror="a">.' }, { id: "no-such-hobby", idea: "Never shown." }] });
  const none = draw(hobby, {});
  globalThis.document = prevDocument;

  assert.ok(real.includes("Pairs well with") && real.includes(escapeHtml(pairs.hiking[0].idea)));
  assert.ok(real.includes(`data-open-related="${pairs.hiking[0].id}"`));
  assert.ok(hostile.includes("&lt;img src=x") && !hostile.includes("<img src=x") && !hostile.includes("Never shown."));
  assert.ok(!none.includes("Pairs well with"));

  assert.ok(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8").includes('"./data/pairs.json"'));
  assert.ok(fs.readFileSync(path.join(ROOT, "hobby-atlas-standalone.html"), "utf8").includes("window.__PAIRS_DATA__ = {"));
});

test("Pairs well with: the validator rejects broken pairs", () => {
  const script = [
    "import sys; sys.path.insert(0, 'scripts')",
    "from validate_catalog import validate_pairs as v",
    "ids = {'a', 'b', 'c', 'd'}",
    "ok = {'id': 'b', 'idea': 'Take both of these out on the same day.'}",
    "assert v({'a': [ok]}, ids) == []",
    "bad = [[], {'x': [ok]}, {'a': []}, {'a': [ok, ok]}, {'a': [dict(ok, id='a')]}, {'a': [dict(ok, id='z')]},",
    "       {'a': [dict(ok, idea='Too short.')]}, {'a': [dict(ok, extra=1)]}, {'a': [ok], 'c': [ok]},",
    "       {'a': [ok, dict(ok, id='c', idea=ok['idea'] + ' Two.'), dict(ok, id='d', idea=ok['idea'] + ' Three.')]}]",
    "for case in bad: assert v(case, ids), case",
  ].join("\n");
  execFileSync("python3", ["-B", "-c", script], { cwd: ROOT });
});

test("starter shopping list counts shared items once, at the highest price, and escapes output", () => {
  const h = (id, name, monthlyEurMax = 0, monthly = "€0") => ({
    ...hobbies[0], id, name, costBreakdown: { monthly, monthlyEurMax },
  });
  const a = h("a", "Alpha <b>", 10, "€10 <i>");
  const b = h("b", "Beta");
  const c = h("c", "Gamma");
  const shopping = {
    items: { glasses: "Glasses <img>", saw: "Saw" },
    hobbies: { a: [{ item: "glasses", eur: 3 }], b: [{ item: "glasses", eur: 6 }, { item: "saw", eur: 20 }], c: [] },
  };
  const list = buildShoppingList([a, b, c], shopping);
  assert.equal(list.total, 26);
  assert.deepEqual(list.items.map((r) => [r.id, r.eur, r.hobbies.map((x) => x.id)]), [["glasses", 6, ["a", "b"]], ["saw", 20, ["b"]]]);
  assert.deepEqual(list.nothing.map((x) => x.id), ["c"]);

  const box = { innerHTML: "" };
  const state = { ...createDefaultState(), shortlisted: ["a", "b", "c"] };
  renderBenchView(box, [a, b, c], state, "all", null, shopping);
  assert.ok(box.innerHTML.includes("Glasses &lt;img&gt;"));
  assert.ok(!box.innerHTML.includes("<img>") && !box.innerHTML.includes("<i>"));
  assert.ok(box.innerHTML.includes("For Alpha &lt;b&gt;, Beta"));
  assert.ok(box.innerHTML.includes("€26"));
  assert.ok(box.innerHTML.includes("Nothing to buy for: Gamma"));
  assert.ok(box.innerHTML.includes("Alpha &lt;b&gt;: €10 &lt;i&gt;"));

  renderBenchView(box, [a], createDefaultState(), "all", null, shopping);
  assert.ok(!box.innerHTML.includes("Starter shopping list"));
});

test("shopping data matches startup costs, and the validator rejects broken lists", () => {
  const shopping = JSON.parse(fs.readFileSync(path.join(ROOT, "data/shopping.json"), "utf8"));
  for (const h of hobbies) {
    const start = h.costBreakdown.startupEurMin;
    const sum = shopping.hobbies[h.id].reduce((n, e) => n + e.eur, 0);
    assert.ok(Math.abs(sum - start) <= (start ? Math.max(2, start * 0.1) : 0), `${h.id}: €${sum} vs €${start}`);
  }
  const code = `
import json, sys
sys.path.insert(0, "scripts")
from validate_catalog import validate_shopping
hobbies = [{"id": "a", "costBreakdown": {"startupEurMin": 0}}, {"id": "b", "costBreakdown": {"startupEurMin": 20}}]
bad = {"items": {"x": "X", "spare": "Spare"}, "hobbies": {"a": [{"item": "x", "eur": 1}], "b": [{"item": "y", "eur": 5}], "zz": []}}
print(json.dumps(validate_shopping(bad, hobbies)))
`;
  const errors = JSON.parse(execFileSync("python3", ["-c", code], { cwd: ROOT, encoding: "utf8" })).join("\n");
  for (const part of ["must be empty", "unknown item 'y'", "add up to €5", "zz: unknown hobby", "spare: not used"]) {
    assert.ok(errors.includes(part), part);
  }
  assert.ok(fs.readFileSync(path.join(ROOT, "hobby-atlas-standalone.html"), "utf8").includes("window.__SHOPPING_DATA__"));
});

test("Useful section: progress, search, saved ticks and escaping", () => {
  const useful = JSON.parse(fs.readFileSync(path.join(ROOT, "data/useful.json"), "utf8"));
  const daily = hobbies.filter((h) => h.dailyLife);
  for (const id of useful.only) assert.ok(daily.some((h) => h.id === id), `${id} must be a dailyLife hobby`);

  const doc = {
    only: ["first-aid"],
    checklists: { "first-aid": [{ id: "call", text: "Call <112>" }, { id: "cpr", text: "Do CPR" }] },
    entries: [{ id: "driving", name: "Driving", icon: "compass", tagline: "t", summary: "s" }],
  };
  const items = getUsefulItems(hobbies, doc);
  assert.equal(items.length, daily.length + 1);
  const firstAid = items.find((it) => it.id === "first-aid");
  assert.ok(firstAid.resources.length > 0 && firstAid.resources.length <= 5);
  // Missing checklists are allowed, on entries and hobbies alike.
  assert.deepEqual(items.find((it) => it.id === "driving").checklist, []);
  assert.deepEqual(searchUsefulItems(items, "cpr").map((it) => it.id), ["first-aid"]);

  const state = sanitizeState({ usefulDone: { "first-aid": ["cpr", "cpr", "gone", 5], __proto__x: "no" } });
  assert.deepEqual(state.usefulDone, { "first-aid": ["cpr", "gone"] });
  assert.deepEqual(getUsefulProgress(firstAid, state), { done: 1, total: 2 });
  assert.deepEqual(sanitizeState(JSON.parse(JSON.stringify(state))).usefulDone, state.usefulDone);
  assert.deepEqual(sanitizeState({}).usefulDone, {});

  const list = { innerHTML: "" };
  const box = { innerHTML: "", querySelector: () => list };
  renderUsefulView(box, items, state, "");
  assert.ok(box.innerHTML.includes("<h1>Useful</h1>"));
  assert.ok(list.innerHTML.includes('data-open-useful="driving"'));
  assert.ok(list.innerHTML.includes(">1/2<"));

  const prevDocument = globalThis.document;
  const els = {};
  globalThis.document = { getElementById: (id) => (els[id] ||= { innerHTML: "" }) };
  try {
    renderUsefulDrawer(firstAid, state);
    assert.ok(els["drawer-body"].innerHTML.includes("Call &lt;112&gt;"));
    assert.ok(els["drawer-body"].innerHTML.includes('data-useful-tick="cpr" checked'));
    // The footer holds Save and nothing else: no hobby actions on a skill page.
    assert.match(els["drawer-footer"].innerHTML, /data-drawer-action="star">☆ Save</);
    assert.equal(els["drawer-footer"].innerHTML.match(/<button/g).length, 1);
  } finally {
    globalThis.document = prevDocument;
  }

  const recs = getTopRecommendations(hobbies, { ...createDefaultState(), shortlisted: ["home-cooking"] }, 50);
  assert.ok(recs.length > 0);
  const without = getTopRecommendations(hobbies, { ...createDefaultState(), shortlisted: ["home-cooking"] }, 50, null, new Set([recs[0].hobby.id]));
  assert.ok(!without.some((r) => r.hobby.id === recs[0].hobby.id));

  assert.ok(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8").includes('"./data/useful.json"'));
  assert.ok(fs.readFileSync(path.join(ROOT, "hobby-atlas-standalone.html"), "utf8").includes("window.__USEFUL_DATA__"));
});

test("validate_useful rejects bad ids, URLs, levels and short checklists", () => {
  const script = [
    "import sys, json",
    "sys.path.insert(0, 'scripts')",
    "from validate_catalog import validate_useful",
    "item = {'id': 'a', 'text': 'x'}",
    "doc = {'only': ['chess'], 'checklists': {'cook': [item, item]}, 'areas': {'x': ['nope']}, 'entries': [{'id': 'chess', 'name': 'n', 'tagline': 't', 'summary': 's', 'resources': [{'label': 'l', 'url': 'javascript:1', 'level': 'start'}, {'label': 'l', 'url': 'https://example.org', 'level': 'nope'}]}]}",
    "print(json.dumps(validate_useful(doc, [{'id': 'cook', 'dailyLife': True}, {'id': 'chess'}], set())))",
  ].join("\n");
  const errors = JSON.parse(execFileSync("python3", ["-B", "-c", script], { cwd: ROOT, encoding: "utf8" })).join("\n");
  for (const expected of [/'chess' is not a dailyLife hobby/, /duplicate checklist id 'a'/, /checklist of 4-10/, /id is already used/, /http\(s\) URL/, /invalid resource level/, /'cook' is in no area/, /'nope' is not in the Useful section/]) {
    assert.match(errors, expected);
  }
});

test("Useful and Curious have their own quizzes", () => {
  const item = (id, cost, ticked = 2) => ({ id, name: id, tagline: "<i>", hobby: { cost }, checklist: Array(ticked).fill({}) });
  const items = [item("a-paid", "low"), item("b-free", "free"), item("c-started", "free"), item("d-done", "free", 1)];
  const state = { usefulDone: { "c-started": ["x"], "d-done": ["x"] } };
  const areas = { food: ["a-paid", "b-free", "c-started", "d-done"], home: [] };
  const ids = (list) => list.map((i) => i.id);
  assert.deepEqual(ids(rankUseful(items, areas, state, { areas: ["food"], cost: "any" })), ["c-started", "a-paid", "b-free"]);
  assert.equal(rankUseful(Array.from({ length: 30 }, (_, i) => item(`s${i}`, "free")), { x: Array.from({ length: 30 }, (_, i) => `s${i}`) }, {}).length, 12);
  assert.deepEqual(ids(rankUseful(items, areas, state, { cost: "free" })), ["c-started", "b-free"]);
  assert.deepEqual(rankUseful(items, areas, state, { areas: ["home"] }), []);

  const list = interests.interests;
  const top = rankInterests(list, {}, { themes: ["science"], cadence: "timeless" });
  assert.equal(top.length, 6);
  assert.ok(top.every((it) => it.theme === "science"));
  assert.ok(!ids(rankInterests(list, { interests: { dismissed: [top[0].id] } }, { themes: ["science"] })).includes(top[0].id));

  const box = { innerHTML: "" };
  for (const [kind, quiz] of Object.entries(MINI_QUIZZES)) {
    renderQuizView(box, {}, [], {}, { phase: "mini", kind, stepIndex: 0, answers: {} });
    assert.ok(box.innerHTML.includes(quiz.steps[0].question));
  }
  renderQuizView(box, {}, [], {}, { phase: "mini", kind: "useful", stepIndex: MINI_QUIZZES.useful.steps.length, answers: {} }, { usefulItems: items, areas });
  assert.ok(box.innerHTML.includes('data-open-useful="b-free"') && !box.innerHTML.includes("<i>"));
});

test("everyday search words find what the catalog names differently", () => {
  const find = (query) => filterAndSortHobbies(hobbies, createDefaultState(), { ...createDefaultFilters(), query }).map((r) => r.hobby.id);
  assert.ok(find("lifting").includes("strength-training"));
  assert.ok(find("gym").slice(0, 5).includes("strength-training"));
  assert.ok(find("jogging").length > 0);
  assert.ok(find("bike").some((id) => id.includes("cycling")));
});
