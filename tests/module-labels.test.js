// Modules' own UI text (moduleLabels: <module>.labels.json) follows the app language, read when the text is made.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setLanguage } from "../extension/core/ui/component/labels.js";
import { orderProblems } from "../extension/features/games/problems.js";
import { mainStatus } from "../extension/features/games/bgg.js";

test("module labels: the same module speaks the language set when it's called", () => {
  const db = { items: {}, extras: {}, bundles: {} };
  try {
    assert.deepEqual(orderProblems(db, { items: [] }), ["no date"]);
    assert.equal(mainStatus({ status: { own: true } }).label, "Owned");
    setLanguage("pl");
    assert.deepEqual(orderProblems(db, { items: [] }), ["brak daty"]);
    assert.equal(mainStatus({ status: { own: true } }).label, "Posiadana");
  } finally {
    setLanguage("en");
  }
});
