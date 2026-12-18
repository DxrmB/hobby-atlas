import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";

import {
  DOMAIN_META, SETUP_LABELS, SESSION_LABELS, LEARNING_CURVE_LABELS,
  escapeHtml, csvCell, safeUrl, formatTimer,
} from "../js/utils.js";
import { ICONS, getHobbyIconName, renderIcon, renderHobbyIconTile } from "../js/icons.js";
import {
  createDefaultState, createDefaultFilters, sanitizeState, UndoStack,
} from "../js/state.js";
import {
  QUICK_PRESETS, classifyGear, scoreHobbyForQuiz, computeSimilarityMap,
  computeAffinityMap, computeActivityStats, filterAndSortHobbies, getHobbyCostBreakdown,
  getHobbyGearTiers, getHobbyMomentum, findSharedGearMatches,
  computeStackBalance, computeMonthlyRecap, pickContextHobby,
} from "../js/engine.js";
import {
  EXPLORE_PAGE_SIZE, renderPresets, renderDomainStrip, renderActiveFilterPills,
  renderCardHtml, renderListHtml, renderCatalog, renderCompareModalBody,
} from "../js/views/catalog.js";
import { renderBenchView } from "../js/views/bench.js";
import { renderTriageView } from "../js/views/triage.js";
import { getQuizDraft, renderQuizView } from "../js/views/quiz.js";
import {
  createInterestFilters, getInterestStatus, filterInterests,
  renderInterestCardHtml, renderInterestsView,
} from "../js/views/interests.js";
import {
  createDirectoryFilters, formatUsd, directoryCostToAtlasTier, safeSubreddit,
  filterDirectory, directoryToCustomHobby, renderDirectoryView,
} from "../js/views/directory.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const hobbies = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hobbies.json"), "utf8"));
const interests = JSON.parse(fs.readFileSync(path.join(ROOT, "data/interests.json"), "utf8"));
const directory = JSON.parse(fs.readFileSync(path.join(ROOT, "data/directory.json"), "utf8"));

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

test("utils escapeHtml, csvCell, safeUrl, and formatters", () => {
  assert.equal(escapeHtml(`<img src="x" onerror='alert(1)'> &`), "&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp;");
  assert.equal(csvCell('hello, "world"'), '"hello, ""world"""');
  assert.equal(safeUrl("https://example.com/a?b=1"), "https://example.com/a?b=1");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,test"), "");
  assert.equal(formatTimer(65), "01:05");
  assert.ok(SETUP_LABELS.quick && SETUP_LABELS.prep && SETUP_LABELS.heavy);
  assert.ok(SESSION_LABELS.flexible && SESSION_LABELS.short && SESSION_LABELS.block && SESSION_LABELS["half-day"] && SESSION_LABELS["full-day"]);
  assert.ok(LEARNING_CURVE_LABELS.easy && LEARNING_CURVE_LABELS.moderate && LEARNING_CURVE_LABELS.steep);
});

test("classifyGear categorizes representative hobbies accurately", () => {
  const byId = new Map(hobbies.map((h) => [h.id, h]));
  assert.equal(classifyGear(byId.get("monkeytype")), "digital");
  assert.equal(classifyGear(byId.get("nandgame")), "digital");
  assert.equal(classifyGear(byId.get("calisthenics-skills")), "none");
  assert.equal(classifyGear(byId.get("naked-eye-astronomy")), "none");
  assert.equal(classifyGear(byId.get("pen-spinning")), "everyday");
  assert.equal(classifyGear(byId.get("calligraphy-handlettering")), "everyday");
  assert.equal(classifyGear(byId.get("speedcubing")), "dedicated");

  const counts = { none: 0, everyday: 0, digital: 0, dedicated: 0 };
  for (const h of hobbies) counts[classifyGear(h)] += 1;
  assert.ok(counts.none > 15 && counts.everyday > 20 && counts.digital > 80 && counts.dedicated > 35);
});

test("engine filtering, gear filter, similarity ranking, and activity stats", () => {
  const state = createDefaultState();
  for (const preset of QUICK_PRESETS) {
    const items = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), ...preset.patch });
    assert.ok(items.length > 0, `preset ${preset.id} should match > 0 hobbies`);
  }

  const noGear = filterAndSortHobbies(hobbies, state, { ...createDefaultFilters(), gear: "none" });
  assert.ok(noGear.length > 10 && noGear.every((x) => classifyGear(x.hobby) === "none"));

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

  const refDate = new Date(2026, 11, 18); // Dec 18, 2026
  const stats = computeActivityStats([
    { date: "2026-12-18", minutes: 20 },
    { date: "2026-12-17", minutes: 15 },
    { date: "2026-12-16", minutes: 10 },
    { date: "2026-12-01", minutes: 30 },
    { date: "2026-12-02", minutes: 30 },
    { date: "2026-12-03", minutes: 30 },
    { date: "2026-12-04", minutes: 30 },
  ], refDate);
  assert.equal(stats.currentStreak, 3);
  assert.equal(stats.longestStreak, 4);
  assert.equal(stats.last7Minutes, 45);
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

test("views render cleanly and escape untrusted content", () => {
  const state = {
    ...createDefaultState(),
    shortlisted: [hobbies[0].id, hobbies[1].id],
    tried: [hobbies[2].id],
    compare: [hobbies[0].id, hobbies[1].id],
    savedPresets: [{ id: "sp-1", label: "My <Preset>", patch: { cost: "free" } }],
    stepsDone: { [hobbies[0].id]: [0] },
    ratings: { [hobbies[0].id]: 5 },
    sessions: [{ id: "s1", hobbyId: hobbies[0].id, date: "2026-12-18", minutes: 25, rating: 5, note: "<script>xss</script>" }],
  };

  const presetBox = { innerHTML: "" };
  renderPresets(presetBox, "sp-1", state.savedPresets);
  assert.ok(presetBox.innerHTML.includes("My &lt;Preset&gt;"));
  assert.ok(!presetBox.innerHTML.includes("My <Preset>"));

  const domBox = { innerHTML: "" };
  renderDomainStrip(domBox, hobbies, state, "all");
  for (const meta of Object.values(DOMAIN_META)) {
    assert.ok(domBox.innerHTML.includes(escapeHtml(meta.short)));
  }

  const pillsBox = { innerHTML: "" };
  renderActiveFilterPills(pillsBox, { ...createDefaultFilters(), gear: "none", similarTo: "nandgame" }, hobbies);
  assert.ok(pillsBox.innerHTML.includes("Gear: No gear needed"));
  assert.ok(pillsBox.innerHTML.includes("Similar to: NandGame"));
  assert.ok(pillsBox.innerHTML.includes("save-filter-view-btn"));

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
  assert.ok(list.includes('aria-label="Compare"'));
  assert.ok(list.includes('aria-label="Shortlist"'));
  assert.ok(list.includes('aria-label="Mark tried"'));
  assert.ok(list.includes('aria-label="Dismiss"'));
  assert.ok(!list.includes("badge-match"), "list should hide Quiz Match % when no quiz profile exists");

  const quizState = { ...state, quiz: getQuizDraft(state) };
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
  assert.ok(listWithNotable.includes("badge-match"), "list should show Quiz Match % when quiz profile exists");

  const cmpBox = { innerHTML: "" };
  renderCompareModalBody(cmpBox, hobbies.slice(0, 3), state);
  assert.ok(cmpBox.innerHTML.includes("compare-best"));

  const benchBox = { innerHTML: "" };
  renderBenchView(benchBox, hobbies, state, "all");
  assert.ok(benchBox.innerHTML.includes("In Progress (1)"));
  assert.ok(benchBox.innerHTML.includes("Domain Coverage"));
  assert.ok(benchBox.innerHTML.includes("Related Suggestions"));
  assert.ok(benchBox.innerHTML.includes("data-edit-session"));
  assert.ok(!benchBox.innerHTML.includes("<script>xss</script>"));
  assert.ok(benchBox.innerHTML.includes("&lt;script&gt;xss&lt;/script&gt;"));

  const triageBox = { innerHTML: "" };
  renderTriageView(triageBox, items, hobbies, state, true);
  assert.ok(triageBox.innerHTML.includes("data-triage-compare"));
  assert.ok(triageBox.innerHTML.includes("Clear Filters"));

  const quizBox = { innerHTML: "" };
  renderQuizView(quizBox, getQuizDraft(state), hobbies, state);
  assert.ok(quizBox.innerHTML.includes("data-quiz-compare-top"));
  assert.ok(quizBox.innerHTML.includes("quiz-stage"), "default quiz without saved profile should show guided step stage");

  const quizWithProfile = { ...state, quiz: getQuizDraft(state) };
  renderQuizView(quizBox, getQuizDraft(quizWithProfile), hobbies, quizWithProfile);
  assert.ok(quizBox.innerHTML.includes("quiz-results"), "quiz with saved profile should show results showcase");
  assert.ok(quizBox.innerHTML.includes("data-quiz-dismiss"));
  assert.ok(quizBox.innerHTML.includes("data-quiz-compare-top"));
  assert.ok(quizBox.innerHTML.includes("hobby-icon-tile"));
});

test("HobbyStack-inspired features: rejections, cost/gear tiers, momentum, stack, cozy recap, projects, gear, and context picker", () => {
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
  const minimal = { id: "min-test", name: "Test", domain: "Puzzles & Games", cost: "free", setup: "quick", session: "flexible", learningCurve: "easy", commitment: "zero", energy: "low", mentalLoad: "low", setting: "indoors", social: "solo", skillCeiling: "casual", gear: ["Paper & pen"] };
  assert.equal(getHobbyCostBreakdown(minimal).startup, "€0");
  assert.ok(getHobbyGearTiers(minimal).skipOrBorrow.length > 0);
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
  assert.deepEqual(san.paused, ["speedcubing"]);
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
  renderQuizView(qBox, quiz, hobbies, qState, { phase: "results", rejectingId: hobbies[0].id });
  assert.ok(qBox.innerHTML.includes("quiz-feedback-strip"));
  assert.ok(qBox.innerHTML.includes("data-quiz-reject-reason=\"cost\""));

  // Shared-gear matching and "owned" gear filter
  const coffee = byId.get("coffee-pour-over");
  const gearMatch = findSharedGearMatches(coffee, hobbies, san);
  assert.equal(gearMatch.ownedReady, true);
  assert.equal(gearMatch.hasExplicitOwned, true);
  const ownedItems = filterAndSortHobbies(hobbies, san, { ...createDefaultFilters(), gear: "owned" });
  assert.ok(ownedItems.some((x) => x.hobby.id === "coffee-pour-over"));

  // Active stack balance & bench rendering (cozy mode, mosaic, projects, gear tracker, custom unit)
  const benchState = {
    ...san,
    active: ["nandgame", "speedcubing"],
    sessions: [{ id: "s1", hobbyId: "nandgame", date: "2026-12-18", minutes: 30, quantity: 3, unit: "levels", rating: 5, note: "ALU done" }],
  };
  const balance = computeStackBalance([byId.get("nandgame"), byId.get("speedcubing")]);
  assert.ok(balance.deepCreative >= 1);

  const recap = computeMonthlyRecap(benchState.sessions, hobbies, new Date(2026, 11, 18));
  assert.equal(recap.sessions, 1);
  assert.equal(recap.minutes, 30);
  assert.equal(recap.mosaicCells.length, 30);

  const bBox = { innerHTML: "" };
  renderBenchView(bBox, hobbies, benchState, "all");
  assert.ok(bBox.innerHTML.includes("Active Stack"));
  assert.ok(bBox.innerHTML.includes("30-Day Hobby Mosaic"));
  assert.ok(bBox.innerHTML.includes("Streak-Free: On"));
  assert.ok(bBox.innerHTML.includes("Build ALU"));
  assert.ok(bBox.innerHTML.includes("V60 dripper"));
  assert.ok(bBox.innerHTML.includes("3 levels"));
  assert.ok(bBox.innerHTML.includes("€120"));

  // Compare modal shows cost breakdown & momentum rows
  const cmpBox = { innerHTML: "" };
  renderCompareModalBody(cmpBox, [byId.get("nandgame"), byId.get("speedcubing")], benchState);
  assert.ok(cmpBox.innerHTML.includes("Startup Cost"));
  assert.ok(cmpBox.innerHTML.includes("Typical Week"));
  assert.ok(cmpBox.innerHTML.includes("Skip / Borrow"));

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
  const dynamicIds = new Set(["drawer-timer-display", "drawer-note-input", "triage-card", "bench-session-filter", "dir-search", "int-search", "int-note-input"]);
  for (const rel of ["js/main.js", "js/views/catalog.js", "js/utils.js"]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    for (const m of src.matchAll(/getElementById\("([^"]+)"\)/g)) {
      if (dynamicIds.has(m[1])) continue;
      assert.ok(indexHtml.includes(`id="${m[1]}"`), `${rel} references missing #${m[1]} in index.html`);
    }
  }

  const standalone = fs.readFileSync(path.join(ROOT, "hobby-atlas-standalone.html"), "utf8");
  assert.ok(standalone.includes("window.__HOBBY_DATA__"));
  assert.ok(standalone.includes("window.__INTERESTS_DATA__"));
  assert.ok(standalone.includes("window.__DIRECTORY_DATA__"));
  assert.ok(standalone.includes("Terracotta Design System Tokens"));
  assert.ok(standalone.includes("compare-tray"));
  assert.ok(standalone.includes("interests-root"));
  assert.ok(standalone.includes("directory-root"));

  const out = execFileSync("python3", ["scripts/validate_catalog.py"], { cwd: ROOT, encoding: "utf8" });
  assert.match(out, new RegExp(`OK: ${hobbies.length} hobbies and ${interests.interests.length} interests validated`));
});

test("interests dataset includes must-haves, valid cross-links, filtering, and rendering", () => {
  const hobbyIds = new Set(hobbies.map((h) => h.id));
  const themeIds = new Set(interests.themes.map((t) => t.id));
  const intIds = new Set(interests.interests.map((it) => it.id));

  assert.equal(interests.themes.length, 6);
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
  assert.deepEqual(defState.interests, { following: [], curious: [], dismissed: [], notes: {}, savedLinks: [], ratings: {}, custom: [] });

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
  assert.deepEqual(followingOnly.map((it) => it.id), ["cryptids"]);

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
  assert.ok(nodes["[data-int-summary]"].textContent.includes("1 following"));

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
  assert.ok(qNodes["[data-int-grid]"].innerHTML.includes("data-int-queue-export-md"));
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

  // Interest ratings boost recommendations + custom interests sanitize & merge
  const ratedState = sanitizeState({
    interests: {
      following: [],
      ratings: { [intTarget.id]: 5, "bad-rate": 9 },
      custom: [
        { id: "custom-int-1", name: "Brutalist Parks", tagline: "Concrete landscapes", theme: "design", starterPicks: [{ title: "Essay", url: "javascript:bad()", format: "article" }] },
        { id: "bad-no-name", tagline: "ignored" },
      ],
    },
  });
  assert.equal(ratedState.interests.ratings[intTarget.id], 5);
  assert.equal(ratedState.interests.ratings["bad-rate"], undefined);
  assert.equal(ratedState.interests.custom.length, 1);
  assert.equal(ratedState.interests.custom[0].starterPicks[0].url, "");
  assert.equal(ratedState.interests.custom[0].isCustom, true);
  const ratedAffinity = computeAffinityMap(hobbies, ratedState, interests);
  assert.ok(ratedAffinity.has(boostedId), "5-star rated interest should boost related hobby even when not followed");

  // pickContextHobby freeOnly + energy + excludeId
  const freeLowPick = pickContextHobby(hobbies, createDefaultState(), createDefaultFilters(), {
    maxTime: "flexible", energy: "low", freeOnly: true, preferStack: false,
  });
  assert.ok(freeLowPick.hobby && freeLowPick.hobby.cost === "free" && freeLowPick.hobby.energy === "low");
});

test("directory dataset, filtering, custom conversion, and view rendering", () => {
  const hobbyIds = new Set(hobbies.map((h) => h.id));
  const catIds = new Set(directory.categories.map((c) => c.id));
  const tierIds = new Set(directory.tiers.map((t) => t.id));
  assert.ok(directory.hobbies.length >= 866, `expected >= 866 directory hobbies, got ${directory.hobbies.length}`);
  assert.equal(directory.stats.count, directory.hobbies.length);
  assert.equal(directory.categories.length, 11);
  assert.equal(directory.personas.length, 8);
  assert.equal(directory.stats.free, 229);
  assert.equal(directory.stats.medianUsd, 30);

  for (const h of directory.hobbies) {
    assert.ok(catIds.has(h.cat), `invalid category ${h.cat} for ${h.name}`);
    assert.ok(tierIds.has(h.tier), `invalid tier ${h.tier} for ${h.name}`);
    assert.ok(typeof h.usd === "number" && h.usd >= 0, `invalid usd for ${h.name}`);
    if (h.atlasId) assert.ok(hobbyIds.has(h.atlasId), `broken atlasId ${h.atlasId} on ${h.name}`);
    for (const s of h.subs || []) assert.ok(safeSubreddit(s), `unsafe subreddit ${s} on ${h.name}`);
  }
  assert.ok(directory.hobbies.some((h) => h.subs && h.subs.length > 0));
  assert.ok(directory.hobbies.some((h) => h.tip));
  assert.equal(directoryCostToAtlasTier(0), "free");
  assert.equal(directoryCostToAtlasTier(25), "low");
  assert.equal(directoryCostToAtlasTier(50), "moderate");
  assert.equal(directoryCostToAtlasTier(250), "high");
  assert.equal(formatUsd(0), "Free");
  assert.equal(formatUsd(1200), "$1,200");
  assert.equal(safeSubreddit("javascript:alert(1)"), "");

  const f = createDirectoryFilters();
  assert.equal(filterDirectory(directory, { ...f, tier: "free" }).length, 229);
  const pottery = filterDirectory(directory, { ...f, query: "pottery" }).find((h) => h.name === "Pottery");
  assert.ok(pottery && pottery.tip);
  const custom = directoryToCustomHobby(pottery, directory, "custom-test");
  assert.equal(custom.name, "Pottery");
  assert.equal(custom.source, "directory");
  assert.ok(custom.firstTenMinutes.length >= 2);
  assert.ok(custom.firstTenMinutes[0].startsWith("Budget tip:"));

  const shuffled1 = filterDirectory(directory, { ...f, sort: "shuffle", seed: 42 }).map((h) => h.name);
  const shuffled2 = filterDirectory(directory, { ...f, sort: "shuffle", seed: 42 }).map((h) => h.name);
  assert.deepEqual(shuffled1, shuffled2);

  const state = createDefaultState();
  const nodes = {
    "[data-dir-bars]": { innerHTML: "" },
    "[data-dir-summary]": { textContent: "" },
    "[data-dir-grid]": { innerHTML: "" },
    "[data-dir-more-wrap]": { innerHTML: "" },
  };
  const dirBox = { innerHTML: "", querySelector: (sel) => nodes[sel] || null };
  renderDirectoryView(dirBox, directory, { ...f, persona: "The Maker", cats: ["craft", "maker"] }, state);
  assert.ok(dirBox.innerHTML.includes("The Maker"));
  assert.ok(dirBox.innerHTML.includes("Offsets"));
  assert.ok(dirBox.innerHTML.includes("data-dir-layout"));
  assert.equal(filterDirectory(directory, { ...f, persona: "The Maker", cats: ["craft", "maker"] }).length, 177);
  assert.equal(nodes["[data-dir-summary]"].textContent, "");
  assert.ok(!dirBox.innerHTML.includes("hobbies ·"));
  assert.ok(!dirBox.innerHTML.includes("dir-bar-n"));
  assert.ok(nodes["[data-dir-grid]"].innerHTML.includes("dir-row"));
  assert.ok(nodes["[data-dir-grid]"].innerHTML.includes("data-dir-open"));
  assert.ok(nodes["[data-dir-more-wrap]"].innerHTML.includes("data-dir-more"));

  renderDirectoryView(dirBox, directory, { ...f, layout: "grid", cats: ["craft", "maker"] }, state);
  assert.ok(nodes["[data-dir-grid]"].innerHTML.includes("dir-card"));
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
      "/js/main.js", "/js/icons.js", "/js/views/catalog.js", "/js/views/bench.js", "/js/views/interests.js", "/js/views/directory.js",
      "/data/hobbies.json", "/data/interests.json", "/data/directory.json",
    ];
    for (const p of paths) {
      const r = await fetch(`http://127.0.0.1:${port}${p}`);
      assert.equal(r.status, 200, `Expected 200 for ${p}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
