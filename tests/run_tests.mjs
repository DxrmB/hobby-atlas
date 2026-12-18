import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";

import {
  DOMAIN_META, escapeHtml, csvCell, safeUrl, formatSession, formatTimer,
} from "../js/utils.js";
import {
  createDefaultState, createDefaultFilters, sanitizeState, UndoStack,
} from "../js/state.js";
import {
  QUICK_PRESETS, classifyGear, scoreHobbyForQuiz, computeSimilarityMap,
  computeActivityStats, filterAndSortHobbies,
} from "../js/engine.js";
import { IMAGE_CREDITS } from "../js/credits.js";
import {
  renderPresets, renderDomainStrip, renderActiveFilterPills,
  renderCardHtml, renderTableHtml, renderCompareModalBody,
} from "../js/views/catalog.js";
import { renderBenchView } from "../js/views/bench.js";
import { renderTriageView } from "../js/views/triage.js";
import { getQuizDraft, renderQuizView } from "../js/views/quiz.js";
import {
  createDirectoryFilters, formatUsd, directoryCostToAtlasTier, safeSubreddit,
  filterDirectory, directoryToCustomHobby, renderDirectoryView,
} from "../js/views/directory.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const hobbies = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hobbies.json"), "utf8"));
const directory = JSON.parse(fs.readFileSync(path.join(ROOT, "data/directory.json"), "utf8"));

test("catalog has 200 hobbies, local jpgs, and credits", () => {
  assert.equal(hobbies.length, 200);
  const ids = new Set();
  for (const h of hobbies) {
    assert.ok(h.id && !ids.has(h.id), `duplicate or missing id: ${h.id}`);
    ids.add(h.id);
    assert.ok(fs.existsSync(path.join(ROOT, "img", `${h.id}.jpg`)), `missing image for ${h.id}`);
    assert.ok(IMAGE_CREDITS[h.id], `missing IMAGE_CREDITS for ${h.id}`);
  }
});

test("utils escapeHtml, csvCell, safeUrl, and formatters", () => {
  assert.equal(escapeHtml(`<img src="x" onerror='alert(1)'> &`), "&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp;");
  assert.equal(csvCell('hello, "world"'), '"hello, ""world"""');
  assert.equal(safeUrl("https://example.com/a?b=1"), "https://example.com/a?b=1");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,test"), "");
  assert.equal(formatTimer(65), "01:05");
  assert.equal(formatSession([5, 30]), "5–30m");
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
    timerSound: false,
    compare: ["a", "b", "c", "d", "e", "b"],
    savedPresets: [{ id: "p1", label: "Quick", patch: { cost: "free" } }, { bad: true }],
  });
  assert.equal(san.theme, "dark");
  assert.equal(san.timerSound, false);
  assert.deepEqual(san.compare, ["a", "b", "c", "d"]);
  assert.equal(san.savedPresets.length, 1);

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

  const table = renderTableHtml(items.slice(0, 3), state);
  assert.ok(table.includes("hobby-table"));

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
});

test("every static getElementById in JS exists in index.html and standalone HTML is valid", () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const dynamicIds = new Set(["drawer-timer-display", "drawer-note-input", "triage-card", "bench-session-filter", "dir-search"]);
  for (const rel of ["js/main.js", "js/views/catalog.js", "js/utils.js"]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    for (const m of src.matchAll(/getElementById\("([^"]+)"\)/g)) {
      if (dynamicIds.has(m[1])) continue;
      assert.ok(indexHtml.includes(`id="${m[1]}"`), `${rel} references missing #${m[1]} in index.html`);
    }
  }

  const standalone = fs.readFileSync(path.join(ROOT, "hobby-atlas-standalone.html"), "utf8");
  assert.ok(standalone.includes("window.__HOBBY_DATA__"));
  assert.ok(standalone.includes("window.__DIRECTORY_DATA__"));
  assert.ok(standalone.includes("Terracotta Design System Tokens"));
  assert.ok(standalone.includes("compare-tray"));
  assert.ok(standalone.includes("directory-root"));

  const out = execFileSync("python3", ["scripts/validate_catalog.py"], { cwd: ROOT, encoding: "utf8" });
  assert.match(out, /OK: 200 hobbies validated/);
});

test("directory dataset, filtering, custom conversion, and view rendering", () => {
  const hobbyIds = new Set(hobbies.map((h) => h.id));
  const catIds = new Set(directory.categories.map((c) => c.id));
  const tierIds = new Set(directory.tiers.map((t) => t.id));
  assert.equal(directory.hobbies.length, 866);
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
  assert.ok(nodes["[data-dir-summary]"].textContent.includes("of 177 hobbies"));
  assert.ok(nodes["[data-dir-grid]"].innerHTML.includes("data-dir-add"));
  assert.ok(nodes["[data-dir-more-wrap]"].innerHTML.includes("data-dir-more"));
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
  assert.ok(assets.length >= 15);
  for (const asset of assets) {
    const target = asset === "./" ? "index.html" : asset.slice(2);
    assert.ok(fs.existsSync(path.join(ROOT, target)), `Missing sw.js asset on disk: ${asset}`);
  }

  const creditsHtml = fs.readFileSync(path.join(ROOT, "credits.html"), "utf8");
  assert.ok(creditsHtml.includes("hobby_atlas_state_v2"));
  const rowCount = (creditsHtml.match(/<tr><td>/g) || []).length;
  assert.equal(rowCount, 200);
});

test("local static HTTP server serves core app assets with HTTP 200", async () => {
  const mime = {
    ".html": "text/html", ".css": "text/css", ".js": "application/javascript",
    ".json": "application/json", ".jpg": "image/jpeg",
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
      "/index.html", "/credits.html", "/manifest.json", "/sw.js",
      "/styles/tokens.css", "/styles/layout.css", "/styles/components.css",
      "/js/main.js", "/js/views/catalog.js", "/js/views/bench.js", "/js/views/directory.js",
      "/data/hobbies.json", "/data/directory.json", `/img/${hobbies[0].id}.jpg`,
    ];
    for (const p of paths) {
      const r = await fetch(`http://127.0.0.1:${port}${p}`);
      assert.equal(r.status, 200, `Expected 200 for ${p}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
