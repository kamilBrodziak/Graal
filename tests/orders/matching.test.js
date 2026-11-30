// Every product line of the saved order pages matched against a snapshot of the user's collection: what it would be
// saved as. A change here is a line that now saves as something else (tests/orders/matching.mjs explains the files).
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchAll, expected } from "./matching.mjs";

test("order lines match the same items of your collection as before", () => {
  const now = matchAll();
  const was = expected();
  const changed = [];
  for (const [page, lines] of Object.entries(was))
    lines.forEach((l, i) => {
      const n = now[page]?.[i];
      if (!n || n.saves !== l.saves) changed.push(`${page}: "${l.line}" was ${l.saves}, now ${n?.saves ?? "gone"}`);
    });
  assert.deepEqual(changed, [], "accept with `npm run orders:accept-matching` when the change is right");
});
