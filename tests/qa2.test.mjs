import test from "node:test";
import assert from "node:assert/strict";

import { focusKey, restoreFocusKey } from "../js/utils.js";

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
