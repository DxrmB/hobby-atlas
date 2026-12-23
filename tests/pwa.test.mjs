import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));

// PNG stores width and height as big-endian integers at bytes 16 and 20.
const pngSize = (file) => {
  const b = fs.readFileSync(path.join(ROOT, file));
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

test("manifest icons are real PNG files of the sizes they claim, cached offline", () => {
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  for (const icon of manifest.icons) {
    assert.equal(pngSize(icon.src), icon.sizes, icon.src);
    assert.ok(sw.includes(`"${icon.src}"`), `sw.js is missing ${icon.src}`);
  }
  assert.ok(manifest.icons.some((i) => i.purpose === "maskable"), "needs a maskable icon");
  for (const s of manifest.shortcuts) assert.match(s.url, /^\.\/index\.html(\?view=(quiz|useful|interests|explore))?$/);
});
