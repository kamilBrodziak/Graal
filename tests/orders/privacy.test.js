// Saved order pages (tests/orders/pages) are real pages: no personal details may stay in them. Names, addresses,
// phone numbers, emails and order codes are removed by hand when a page is added; this catches what slips through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pages, page } from "./golden.mjs";
import { PERSONAL as PATTERNS } from "../../extension/core/privacy.js";

test("saved order pages have no personal details", () => {
  const found = [];
  for (const name of pages()) {
    const p = page(name);
    const texts = [...(p.lines || []), ...(p.rows || []).flatMap((r) => r.lines || []), p.url || "", p.title || ""];
    for (const t of texts)
      for (const [what, re] of PATTERNS)
        if (re.test(String(t))) found.push(`${name}: ${what} in "${String(t).slice(0, 80)}"`);
  }
  assert.deepEqual(found, []);
});
