import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { createDefaultState } from "../js/state.js";
import {
  searchEverything, describeHomeSearch, renderHomeView, HOME_SEARCH_MIN,
} from "../js/views/home.js";
import { getUsefulItems } from "../js/views/useful.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const text = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const read = (file) => JSON.parse(text(file));
const hobbies = read("data/hobbies.json");
const interests = read("data/interests.json");
const usefulDoc = read("data/useful.json");
const usefulItems = getUsefulItems(hobbies, usefulDoc);
const funHobbies = hobbies.filter((h) => !(usefulDoc.only || []).includes(h.id));

const find = (query, state = createDefaultState()) => searchEverything({ query, hobbies: funHobbies, usefulItems, interests, state });
const section = (found, id) => found.sections.find((s) => s.id === id);
const ids = (found, id) => (section(found, id)?.rows || []).map((r) => r.id);
const html = (props) => { const box = { innerHTML: "" }; renderHomeView(box, { state: createDefaultState(), hobbies, usefulItems, interests, ...props }); return box.innerHTML; };

test("one search finds hobbies, useful skills and curious topics", () => {
  assert.ok(ids(find("guitar"), "hobbies").some((id) => id.includes("guitar")));
  const cpr = find("cpr");
  assert.equal(cpr.sections[0].id, "skills");
  assert.equal(ids(cpr, "skills")[0], "first-aid");
  assert.match(section(cpr, "skills").rows[0].line, /^Step: .*CPR/, "says which checklist step matched");
  const space = find("space");
  assert.equal(space.sections[0].id, "topics", "the topic called Space comes first");
  assert.match(section(space, "topics").rows[0].name, /^Space/);
  assert.ok(ids(space, "hobbies").length, "and astronomy hobbies follow");
  assert.match(section(find("feynman"), "topics").rows[0].line, /^Pick: .*Feynman/, "pick titles are searched");
  for (const s of find("cooking").sections) assert.ok(s.rows.length >= 1 && s.rows.length <= 4, s.id);
});

test("it forgives typos and everyday words, like each section does", () => {
  assert.equal(find("guitr").corrected, "guitar");
  assert.equal(find("firts aid").corrected, "first aid");
  assert.equal(ids(find("firts aid"), "skills")[0], "first-aid");
  assert.equal(find("feynman").corrected, null, "a word found only in a pick is not a typo");
  assert.ok(ids(find("bike"), "skills").includes("bicycle-maintenance"));
  assert.ok(ids(find("how to cook"), "hobbies").includes("home-cooking"));
});

test("a short word does not match the middle of other words", () => {
  for (const s of find("cpr").sections) assert.equal(s.id, "skills");
  const art = section(find("art"), "skills");
  for (const row of art?.rows || []) {
    const item = usefulItems.find((x) => x.id === row.id);
    const all = [item.name, item.tagline, item.summary, ...item.checklist.map((c) => c.text), ...(item.hobby?.tags || []), item.hobby?.domain].join(" ");
    assert.match(all.toLowerCase(), /(^|[^\p{L}\p{N}])art/u, row.id);
  }
});

test("wishes describe hobbies; dismissed things drop back or out", () => {
  assert.deepEqual(find("free").sections.map((s) => s.id), ["hobbies"]);
  assert.deepEqual(find("at home").sections.map((s) => s.id), ["hobbies"]);

  const state = createDefaultState();
  const [top] = ids(find("guitar"), "hobbies");
  state.dismissed = [top];
  state.interests = { ...state.interests, dismissed: ["space-astrophysics"] };
  assert.notEqual(ids(find("guitar", state), "hobbies")[0], top);
  assert.ok(!ids(find("space", state), "topics").includes("space-astrophysics"));
  const only = find(hobbies.find((h) => h.id === top).name, { ...createDefaultState(), dismissed: [top] });
  assert.ok(section(only, "hobbies").rows.some((r) => r.id === top && r.line === "You dismissed this"), "asked for by name, it is still found");
});

test("counts are said in words, and See all only offers more than is listed", () => {
  assert.equal(find("a"), null);
  assert.equal(HOME_SEARCH_MIN, 2);
  assert.equal(describeHomeSearch(find("xyzzyq")), "Nothing matches xyzzyq");
  assert.match(describeHomeSearch(find("guitr")), /^Showing results for guitar\. \d+ hobbies.* found$/);
  for (const query of ["guitar", "space", "cooking", "first aid", "budget"]) {
    for (const s of find(query).sections) {
      if (s.more) assert.ok(s.all.count > s.rows.length, `${query}: ${s.id}`);
    }
  }
});

test("Home has one search box, and results take the place of the doors", () => {
  const plain = html({});
  assert.equal(plain.split('id="home-search"').length, 2);
  assert.ok(plain.indexOf('id="home-search"') < plain.indexOf("home-doors"));
  assert.ok(html({ query: "g" }).includes("home-doors"), "one letter changes nothing");

  const out = html({ query: "guitar", found: find("guitar") });
  assert.ok(!out.includes("home-doors") && out.includes("data-open-hobby=") && out.includes('data-home-all="explore"'));
  const none = html({ query: '<img src=x>"', found: find('<img src=x>"') });
  assert.ok(!none.includes("<img src=x>"), "the typed text is escaped");
  const nothing = html({ query: "xyzzyq", found: find("xyzzyq") });
  assert.ok(nothing.includes("Nothing matches") && nothing.includes("data-home-try=") && nothing.includes('data-home-go="quiz"'));
  assert.ok(html({ query: "guitar", loading: { data: true } }).includes("Still loading"));
});

test("every module is fetched alongside main.js, and the single file asks for none", () => {
  const page = text("index.html");
  const modules = fs.readdirSync(path.join(ROOT, "js"), { recursive: true })
    .map((f) => String(f).replaceAll(path.sep, "/")).filter((f) => f.endsWith(".js") && f !== "main.js");
  const hinted = [...page.matchAll(/<link rel="modulepreload" href="\.\/js\/([^"]+)" \/>/g)].map((m) => m[1]);
  assert.deepEqual(hinted.sort(), modules.sort());
  const standalone = text("hobby-atlas-standalone.html");
  assert.ok(!standalone.includes('rel="modulepreload"'));
  assert.ok(standalone.includes("</head>") && standalone.includes("window.__PAIRS_DATA__"));
});

test("saving a copy for offline use only downloads what changed", () => {
  assert.ok(text("sw.js").includes('new Request(url, { cache: "no-cache" })'));
});
