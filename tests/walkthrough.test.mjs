import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));

// Just enough of a page for js/main.js to start on, with a browser history that works.
function fakePage() {
  const element = () => {
    const handlers = {};
    const classes = new Set();
    const inside = new Map();
    return {
      handlers, dataset: {}, style: { setProperty() {} }, innerHTML: "", textContent: "", value: "", scrollTop: 0,
      classList: {
        add: (...names) => names.forEach((n) => classes.add(n)),
        remove: (...names) => names.forEach((n) => classes.delete(n)),
        toggle: (n, on = !classes.has(n)) => (on ? classes.add(n) : classes.delete(n)),
        contains: (n) => classes.has(n),
      },
      addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
      querySelector: (selector) => inside.get(selector) || inside.set(selector, element()).get(selector),
      querySelectorAll: () => [], closest: () => null, contains: () => false,
      setAttribute() {}, removeAttribute() {}, getAttribute: () => null, hasAttribute: () => false,
      appendChild() {}, append() {}, focus() {}, select() {}, showModal() {}, close() {}, click() {},
    };
  };
  const found = new Map();
  const get = (name) => found.get(name) || found.set(name, element()).get(name);
  const body = element();
  const windowHandlers = {};
  const location = { protocol: "http:", search: "", pathname: "/", href: "http://x/", origin: "http://x" };
  const stack = [{ state: null, search: "" }];
  let at = 0;
  const searchOf = (url) => (url === undefined ? location.search : url.includes("?") ? url.slice(url.indexOf("?")) : "");
  const history = {
    get state() { return stack[at].state; },
    pushState(state, _title, url) {
      stack.splice(at + 1);
      location.search = searchOf(url);
      stack.push({ state: structuredClone(state), search: location.search });
      at += 1;
    },
    replaceState(state, _title, url) {
      location.search = searchOf(url);
      stack[at] = { state: structuredClone(state), search: location.search };
    },
    // Like a browser, the move happens a moment later.
    go(n) {
      setImmediate(() => {
        if (at + n < 0 || at + n >= stack.length) return;
        at += n;
        location.search = stack[at].search;
        windowHandlers.popstate?.forEach((fn) => fn({ state: stack[at].state }));
      });
    },
    back() { history.go(-1); },
  };
  return {
    get,
    stack,
    position: () => at,
    document: {
      body, activeElement: body, documentElement: element(), createElement: element,
      getElementById: get,
      querySelector: (selector) => (/\[open\]|\.open\b/.test(selector) ? null : get(selector)),
      querySelectorAll: () => [],
      addEventListener() {},
    },
    window: {
      location, history, scrollY: 0,
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      addEventListener(type, fn) { (windowHandlers[type] ||= []).push(fn); },
      scrollTo() {},
      __HOBBY_DATA__: read("hobbies"),
      __USEFUL_DATA__: read("useful"),
      __INTERESTS_DATA__: read("interests"),
      __OWN_ITEMS__: read("own_items"),
      __SHOPPING_DATA__: read("shopping"),
      __PAIRS_DATA__: read("pairs"),
    },
  };
}

const settle = () => new Promise((resolve) => setImmediate(() => setImmediate(resolve)));

test("Back returns to the page before, in sections and in the side panel", async () => {
  const page = fakePage();
  globalThis.window = page.window;
  globalThis.document = page.document;
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  await import("../js/main.js");
  await settle();

  // A click whose target answers `closest()` for one data attribute.
  const click = (id, attr = null, dataset = {}) => {
    const hit = { dataset };
    const target = { closest: (selector) => (attr && selector.split(",").some((s) => s.trim() === `[${attr}]`) ? hit : null), dataset };
    page.get(id).handlers.click.forEach((fn) => fn({ target, stopPropagation() {}, preventDefault() {} }));
  };
  const back = async () => { page.window.history.back(); await settle(); };
  const search = () => page.window.location.search;
  const panel = () => page.get("detail-drawer").classList.contains("open");
  const heading = () => /<h2[^>]*>([^<]*)<\/h2>/.exec(page.get("drawer-header-content").innerHTML)?.[1];
  const backButton = () => (page.get("drawer-back-row").classList.contains("hidden") ? null : page.get("drawer-back").textContent);

  assert.equal(search(), "", "starts on Home");
  click("home-root", "data-home-go", { homeGo: "useful" });
  assert.match(search(), /view=useful/);
  await back();
  assert.equal(search(), "", "Back from a section returns to Home instead of leaving");

  click("home-root", "data-open-hobby", { openHobby: "woodworking" });
  assert.ok(panel());
  assert.equal(backButton(), null, "nothing to go back to on the first page");

  click("detail-drawer", "data-open-useful", { openUseful: "woodworking" });
  assert.match(search(), /useful=woodworking/);
  assert.equal(backButton(), "← Back to Woodworking");
  await back();
  assert.match(search(), /hobby=woodworking/, "Back steps through the panel");
  assert.ok(panel());
  assert.equal(backButton(), null);

  click("detail-drawer", "data-open-useful", { openUseful: "woodworking" });
  click("drawer-close");
  await settle();
  assert.ok(!panel(), "closing leaves the whole panel");
  assert.equal(page.position(), 0, "and returns to the entry it was opened from");
  assert.equal(search(), "");

  // Leaving the panel for another section keeps the page to come back to.
  click("home-root", "data-open-hobby", { openHobby: "home-cooking" });
  click("detail-drawer", "data-find-similar", { findSimilar: "home-cooking" });
  assert.ok(!panel());
  assert.match(search(), /similar=home-cooking/);
  await back();
  assert.ok(panel(), "Back returns to the hobby page");
  assert.equal(heading(), "Home Cooking");
  assert.doesNotMatch(search(), /similar=/);
  await back();
  assert.ok(!panel());
  assert.equal(search(), "");

  // Saving a hobby from For fun leaves every card where it was.
  click("home-root", "data-home-go", { homeGo: "explore" });
  const order = () => [...page.get("hobby-grid").innerHTML.matchAll(/data-hobby-id="([^"]+)"/g)].map((m) => m[1]);
  const before = order();
  const card = { dataset: { hobbyId: before[0] } };
  const star = { dataset: { action: "star" }, closest: () => card };
  const target = { closest: (s) => (s === "[data-action]" ? star : s === "[data-hobby-id]" ? card : null) };
  const event = { target, stopPropagation() {}, preventDefault() {} };
  page.get("hobby-grid").handlers.click.forEach((fn) => fn(event));
  assert.match(page.get("hobby-grid").innerHTML, /aria-pressed="true">★/, "saved");
  assert.deepEqual(order(), before);
});

test("saved topics and links show on Home and My Bench", async () => {
  const { createDefaultState } = await import("../js/state.js");
  const { renderBenchView } = await import("../js/views/bench.js");
  const { getHomeCarryOn } = await import("../js/views/home.js");
  const interests = read("interests");
  const [followed, curious] = interests.interests;
  const state = createDefaultState();
  // "curious" is how an older version saved a topic.
  state.interests.following = [followed.id];
  state.interests.curious = [curious.id];

  const box = { innerHTML: "" };
  renderBenchView(box, read("hobbies"), state, "all", interests);
  assert.ok(!box.innerHTML.includes("Nothing saved yet"));
  assert.match(box.innerHTML, /Saved topics \(2\)/);
  for (const it of [followed, curious]) assert.ok(box.innerHTML.includes(`data-int-open="${it.id}"`), it.id);

  const carry = getHomeCarryOn({ hobbies: [], usefulItems: [], state, interests });
  assert.deepEqual(carry.topics.map((it) => it.id), [followed.id, curious.id]);
  assert.equal(carry.total, 2);
});

test("Home search understands what people type when they have no name in mind", async () => {
  const { searchEverything, describeHomeSearch } = await import("../js/views/home.js");
  const { getUsefulItems } = await import("../js/views/useful.js");
  const { createDefaultState } = await import("../js/state.js");
  const hobbies = read("hobbies");
  const useful = read("useful");
  const only = new Set(useful.only);
  const interests = read("interests");
  const look = (query) => searchEverything({
    query, hobbies: hobbies.filter((h) => !only.has(h.id)), usefulItems: getUsefulItems(hobbies, useful), interests, state: createDefaultState(),
  });

  for (const query of ["i'm bored", "bored", "something to do tonight", "What should I do?"]) {
    assert.equal(look(query).bored, true, query);
    assert.equal(describeHomeSearch(look(query)), "A few ideas, then three places to start");
  }
  // A real subject in the sentence is still searched for.
  assert.ok(!look("something to do with friends").bored);
  assert.ok(!look("board games").bored);

  for (const query of ["something to watch tonight", "something to listen to"]) {
    assert.equal(look(query).sections[0].id, "topics", query);
  }
  assert.ok(look("something to watch tonight").sections[0].rows.some((r) => r.name === "Films & TV to Watch"));
  // Someone who names a hobby still gets hobbies first.
  assert.equal(look("bird watching").sections[0].id, "hobbies");
});
