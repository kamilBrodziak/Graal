// Every real page reads as expected (tests/orders/golden.mjs explains the files). A failure prints the reader's
// trace: which rule and phrase made each decision.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readOrder } from "../../extension/features/orders/reader/index.js";
import { compareOrder } from "../../extension/features/orders/recheck.js";
import { pages, page, expectedPath, digest } from "./golden.mjs";

for (const name of pages()) {
  test(`order page: ${name}`, () => {
    const order = readOrder(page(name));
    assert.ok(
      fs.existsSync(expectedPath(name)),
      `${name}: no expected reading (node tests/orders/golden.mjs accept ${name})`,
    );
    const expected = JSON.parse(fs.readFileSync(expectedPath(name), "utf8"));
    assert.deepEqual(digest(order), expected, `${name} reads differently. Trace:\n${order.trace}`);
    // and it adds up: products + shipping − discount = the page's total
    const c = compareOrder(order, [], { shippingTaxRate: 23 }).check;
    assert.ok(c?.ok, `${name}: counted ${c?.counted}, total ${c?.total}. Trace:\n${order.trace}`);
  });
}
