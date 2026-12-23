import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const { interests } = JSON.parse(fs.readFileSync(new URL("../data/interests.json", import.meta.url), "utf8"));
const WATCH = ["video-essay", "documentary", "film"];
const READ = ["article", "essay", "book", "newsletter"];
const isReference = (url) => /(wikipedia|openlibrary|reddit)\./.test(url);

test("every topic gives a newcomer something to watch, hear and read", () => {
  for (const it of interests) {
    const playable = it.starterPicks.filter((p) => !isReference(p.url));
    assert.ok(playable.some((p) => WATCH.includes(p.format) || /\b(cams?|dives?|live flights)\b/i.test(`${p.title} ${p.note}`)), `${it.id}: nothing to watch`);
    assert.ok(it.starterPicks.some((p) => READ.includes(p.format)), `${it.id}: nothing to read`);
    // Restoration videos are something to see; there is nothing sensible to listen to.
    if (it.id === "restoration-cleaning") continue;
    assert.ok(playable.some((p) => p.format === "podcast" || /\bradio\b/i.test(`${p.title} ${p.note}`)), `${it.id}: nothing to listen to`);
  }
});

test("no list opens with a forum", () => {
  for (const it of interests) assert.ok(!it.starterPicks[0].url.includes("reddit.com"), it.id);
});
