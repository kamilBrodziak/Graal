// npm run test:changed (scripts/test-changed.mjs): which browser test stages run for which changed files
// (e2e/areas.json), and that the map names real stages.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stagesFor } from "../scripts/test-changed.mjs";

const map = JSON.parse(fs.readFileSync(new URL("../e2e/areas.json", import.meta.url), "utf8"));
const order = [
  ...fs.readFileSync(new URL("../e2e/stages/__init__.py", import.meta.url), "utf8").matchAll(/'(\w+)'/g),
].map((m) => m[1]);

test("the map names only real stages, and every stage has its file", () => {
  for (const stages of Object.values(map.areas)) for (const s of stages) assert.ok(order.includes(s), s);
  for (const s of order) assert.ok(fs.existsSync(new URL(`../e2e/stages/${s}.py`, import.meta.url)), s);
});

test("changed files -> the stages that cover them", () => {
  assert.deepEqual(stagesFor(["extension/features/sell/offers.js"], map), [
    "photos",
    "sell_templates",
    "sell",
    "teach",
    "fill",
    "features",
    "posts",
    "earnings",
  ]);
  assert.deepEqual(stagesFor(["e2e/stages/sync.py", "README.md"], map), ["sync"]);
  assert.deepEqual(stagesFor(["docs/component-framework.md", "tests/update.test.js"], map), []);
  assert.equal(stagesFor(["extension/core/md.js"], map), "all");
  // a feature the map doesn't know yet: everything, to be safe
  assert.equal(stagesFor(["extension/features/new-thing/x.js"], map), "all");
});
