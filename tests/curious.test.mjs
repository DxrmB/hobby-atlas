import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { createDefaultState, sanitizeState, UndoStack } from "../js/state.js";
import { safeUrl, escapeHtml } from "../js/utils.js";
import {
  createInterestFilters, chooseInterestPick, interestPickKind, interestStartPick, interestsForYou,
  interestPickStatus, markInterestOpened, setInterestFinished, rememberInterestOffer,
  renderInterestsView, renderInterestDrawer,
} from "../js/views/interests.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data/interests.json"), "utf8"));
const topics = data.interests;
const byId = new Map(topics.map((it) => [it.id, it]));
const pickByUrl = (url) => topics.flatMap((it) => it.starterPicks).find((p) => safeUrl(p.url) === url);

// A made-up catalog, so the order of suggestions can be checked exactly.
const pick = (id, format, extra = {}) => ({ title: id, format, url: `https://example.com/${id}`, note: "", ...extra });
const topic = (id, theme, starterPicks, extra = {}) => ({ id, name: id, theme, starterPicks, relatedInterests: [], rabbitHoles: [], ...extra });
const small = [
  topic("easy", "casual", [pick("easy-video", "video-essay")]),
  topic("mine", "horror", [pick("mine-book-ish", "video-essay", { hub: true }), pick("mine-video", "video-essay")]),
  topic("other", "horror", [pick("other-video", "video-essay"), pick("other-pod", "podcast")]),
];
const url = (id) => `https://example.com/${id}`;

function take(list, state, kind, current) {
  const got = chooseInterestPick(list, state, kind, { current, rand: () => 0 });
  if (got) rememberInterestOffer(state, got.url, got.reset);
  return got;
}

test("free-time pick: followed topics first, then easy ones, no repeats until all have had a turn", () => {
  const state = createDefaultState();
  state.interests.following = ["mine"];
  const seen = [];
  let current = null;
  for (let i = 0; i < 4; i++) {
    current = take(small, state, "watch", current);
    seen.push(current.url);
  }
  // Within a followed topic the listing page waits until the real pick has been offered.
  assert.deepEqual(seen, [url("mine-video"), url("mine-book-ish"), url("easy-video"), url("other-video")]);
  const again = take(small, state, "watch", current);
  assert.ok(again.reset.length >= 4, "a finished round starts over");
  assert.equal(again.url, url("mine-video"));

  // Nothing followed: the easy topic comes first.
  assert.equal(take(small, createDefaultState(), "watch").interestId, "easy");
  assert.equal(take(small, createDefaultState(), "listen").url, url("other-pod"));
  assert.equal(take(small, createDefaultState(), "read"), null);
});

test("free-time pick skips dismissed topics and finished picks, and can repeat a lone one", () => {
  const state = createDefaultState();
  state.interests.dismissed = ["easy", "mine"];
  setInterestFinished(state, url("other-video"), true);
  assert.equal(take(small, state, "watch"), null);
  const first = take(small, state, "listen");
  assert.equal(take(small, state, "listen", first).url, url("other-pod"), "the only listen pick comes round again");
});

test("real catalog: every kind gives an openable pick of that kind, never a record page for watching", () => {
  for (const kind of ["watch", "listen", "read", "any"]) {
    const state = createDefaultState();
    const seen = new Set();
    let current = null;
    for (let i = 0; i < 60; i++) {
      current = take(topics, state, kind, current);
      assert.ok(current && !seen.has(current.url), `repeat or nothing for ${kind} at ${i}`);
      seen.add(current.url);
      const got = pickByUrl(current.url);
      const own = interestPickKind(got);
      assert.ok(kind === "any" ? own !== "join" : own === kind, `${got.title} is not a ${kind} pick`);
      if (own !== "read") assert.ok(!/wikipedia\.org|openlibrary\.org/.test(current.url), current.url);
    }
  }
  assert.equal(interestPickKind({ format: "live-feed", title: "RTÉ 2FM", note: "Irish chart radio." }), "listen");
  assert.equal(interestPickKind({ format: "live-feed", title: "Explore.org live cams", note: "" }), "watch");
  assert.equal(interestPickKind({ format: "live-feed", title: "BBC Sport", note: "Scores and live text." }), "read");
});

test("For you lists topics linked to followed ones, leaving out marked and dismissed topics", () => {
  const source = topics.find((it) => it.relatedInterests.length > 2);
  const [a, b] = source.relatedInterests;
  const state = createDefaultState();
  assert.deepEqual(interestsForYou(data, state), []);
  state.interests.following = [source.id];
  state.interests.curious = [a];
  state.interests.dismissed = [b];
  const found = interestsForYou(data, state);
  assert.ok(found.length > 0 && found.length <= 4);
  for (const { interest, because } of found) {
    assert.ok(![source.id, a, b].includes(interest.id));
    assert.ok([source.id, a].includes(because.id));
    assert.ok(because.relatedInterests.includes(interest.id));
  }
});

test("opened and finished marks drive Start with this and survive backup, undo and bad input", () => {
  const interest = byId.get("space-astrophysics");
  const state = createDefaultState();
  const first = interestStartPick(interest, state);
  assert.ok(["video-essay", "documentary", "podcast"].includes(first.format));
  const firstUrl = safeUrl(first.url);
  markInterestOpened(state, firstUrl);
  assert.equal(interestPickStatus(firstUrl, state), "opened");
  assert.equal(interestStartPick(interest, state), first, "an opened pick stays in front until done");
  setInterestFinished(state, firstUrl, true);
  assert.equal(interestPickStatus(firstUrl, state), "finished");
  assert.notEqual(interestStartPick(interest, state), first);

  const undo = new UndoStack();
  undo.push("older action", createDefaultState());
  undo.patch((s) => markInterestOpened(s, firstUrl));
  assert.deepEqual(undo.pop().state.interests.opened, [firstUrl]);

  const restored = sanitizeState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored.interests.finished, [firstUrl]);
  const bad = sanitizeState({ interests: { opened: ["javascript:alert(1)", 7, firstUrl, firstUrl], finished: "x", offered: Array.from({ length: 1200 }, (_, i) => url(`p${i}`)) } });
  assert.deepEqual(bad.interests.opened, [firstUrl]);
  assert.deepEqual(bad.interests.finished, []);
  assert.equal(bad.interests.offered.length, 1000);
  assert.equal(bad.interests.offered.at(-1), url("p1199"), "the newest are kept");
  // Older backups have none of the three lists.
  assert.deepEqual(sanitizeState({ interests: { following: ["cryptids"] } }).interests.offered, []);

  // A queue item marked done before these lists existed still counts as finished.
  const old = sanitizeState({ interests: { savedLinks: [{ id: "l", interestId: interest.id, url: firstUrl, done: true }] } });
  assert.equal(interestPickStatus(firstUrl, old), "finished");
});

function fakeDrawer() {
  const els = { "drawer-header-content": {}, "drawer-body": {}, "drawer-footer": {} };
  globalThis.document = { getElementById: (id) => els[id] || null };
  return els;
}

test("topic panel: a start pick, picks grouped by how you take them in, searchable rabbit holes", () => {
  const els = fakeDrawer();
  const interest = byId.get("space-astrophysics");
  const state = createDefaultState();
  renderInterestDrawer(interest, data, [], state);
  let html = els["drawer-body"].innerHTML;
  assert.ok(html.includes("Start with this"));
  for (const label of ["Watch", "Listen", "Read"]) assert.ok(html.includes(`<h3>${label}</h3>`), label);
  assert.ok(html.includes("data-int-group=") && html.includes("more to read"));
  for (const p of interest.starterPicks) assert.ok(html.includes(escapeHtml(p.title)), p.title);
  for (const rh of interest.rabbitHoles) assert.ok(html.includes(`https://duckduckgo.com/?q=${encodeURIComponent(rh).replaceAll("'", "&#39;")}`), rh);
  assert.ok(!html.includes("data-int-pick-done"), "nothing to tick before anything is opened");

  const startUrl = safeUrl(interestStartPick(interest, state).url);
  markInterestOpened(state, startUrl);
  renderInterestDrawer(interest, data, [], state, { openGroups: new Set(["read"]) });
  html = els["drawer-body"].innerHTML;
  assert.ok(html.includes("✓ Opened") && html.includes("Mark done"));
  assert.match(html, /data-int-group="read" open/);
  setInterestFinished(state, startUrl, true);
  renderInterestDrawer(interest, data, [], state);
  html = els["drawer-body"].innerHTML;
  assert.ok(html.includes("✓ Done") && html.includes("Try next"));
  delete globalThis.document;
});

function fakeView() {
  const nodes = {
    "[data-int-summary]": { textContent: "" },
    "[data-int-grid]": { innerHTML: "", className: "" },
    "[data-int-empty]": { classList: { toggle() {} }, textContent: "" },
    "[data-int-foryou]": { innerHTML: "" },
  };
  return { box: { innerHTML: "", querySelector: (sel) => nodes[sel] || null }, nodes };
}

test("Curious view: chooser with its suggestion, For you, and a queue with Up next", () => {
  const { box, nodes } = fakeView();
  const state = createDefaultState();
  const f = createInterestFilters();
  renderInterestsView(box, data, f, state);
  assert.ok(box.innerHTML.includes("Got some free time?"));
  for (const kind of ["watch", "listen", "read"]) assert.ok(box.innerHTML.includes(`data-int-kind="${kind}"`));
  assert.ok(!box.innerHTML.includes("data-int-queue-open"), "no queue button for an empty queue");
  assert.equal(nodes["[data-int-foryou]"].innerHTML, "");

  const choice = chooseInterestPick(topics, state, "watch", { rand: () => 0 });
  renderInterestsView(box, data, f, state, { choice });
  assert.ok(box.innerHTML.includes(`href="${escapeHtml(choice.url)}"`));
  assert.ok(box.innerHTML.includes("data-int-another") && box.innerHTML.includes("data-int-save-pick"));

  const source = topics.find((it) => it.relatedInterests.length > 2);
  state.interests.following = [source.id];
  state.interests.savedLinks = [1, 2].map((n) => ({ id: `l${n}`, interestId: source.id, title: `<b>${n}`, url: url(`q${n}`), format: "article", done: false }));
  renderInterestsView(box, data, f, state);
  assert.ok(box.innerHTML.includes("data-int-queue-open"));
  assert.ok(nodes["[data-int-foryou]"].innerHTML.includes(`Like ${escapeHtml(source.name)}`));
  renderInterestsView(box, data, { ...f, query: "maps" }, state);
  assert.equal(nodes["[data-int-foryou]"].innerHTML, "", "For you steps aside while searching");

  renderInterestsView(box, data, { ...f, status: "queue" }, state);
  assert.ok(!box.innerHTML.includes("Got some free time?"));
  assert.ok(!box.innerHTML.includes('id="int-sort"'));
  const queue = nodes["[data-int-grid]"].innerHTML;
  assert.ok(queue.includes("Up next") && queue.includes('data-int-queue-later="l1"') && queue.includes("data-int-queue-back"));
  assert.ok(queue.includes("&lt;b&gt;1") && !queue.includes("<b>"));
});
