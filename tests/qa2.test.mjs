import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { focusKey, restoreFocusKey } from "../js/utils.js";
import { createDefaultState } from "../js/state.js";
import { renderBenchView } from "../js/views/bench.js";

const read = (file) => JSON.parse(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
const hobbies = read("data/hobbies.json");

test("a redrawn text box keeps the cursor where it was", () => {
  const typed = { id: "useful-search", getAttribute: () => null, selectionStart: 3, selectionEnd: 3, selectionDirection: "none" };
  const calls = [];
  const redrawn = { focus: () => calls.push("focus"), setSelectionRange: (...range) => calls.push(range) };
  assert.equal(restoreFocusKey(focusKey(typed), { querySelector: () => redrawn }), true);
  assert.deepEqual(calls, ["focus", [3, 3, "none"]]);

  // Buttons and number boxes have no cursor to put back.
  const button = { id: "theme-btn", getAttribute: () => null, selectionStart: null };
  assert.equal("caret" in focusKey(button), false);
});

test("My Bench is never a bare header when all there is is a low rating", () => {
  const page = (stars) => {
    const box = { innerHTML: "" };
    renderBenchView(box, hobbies, { ...createDefaultState(), ratings: { sewing: stars } });
    return box.innerHTML;
  };
  for (const stars of [1, 2, 3]) assert.ok(page(stars).includes("Nothing saved yet"), `${stars} stars`);
  assert.ok(page(5).includes("You might also like") && !page(5).includes("Nothing saved yet"));
});
