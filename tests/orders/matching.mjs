// Matching tests: every product line of the saved order pages (pages/) matched against a snapshot of the user's
// collection (matching/collection.json: names, types, links – no prices, no order links), and what each line is
// expected to be saved as (matching/expected.json).
//   node tests/orders/matching.mjs collection <path to bgg.json>   refresh the collection snapshot
//   node tests/orders/matching.mjs accept                          write expected.json from the current matching
// Review the diff of expected.json: a change there is a line that now saves as something else.
import fs from "node:fs";
import path from "node:path";
import { readOrder } from "../../extension/features/orders/reader/index.js";
import { Catalog } from "../../extension/features/orders/capture/catalog.js";
import { gamesIndex } from "../../extension/features/orders/purchases.js";
import { DIR, pages, page } from "./golden.mjs";

export const MDIR = path.join(DIR, "matching");
const COLLECTION = path.join(MDIR, "collection.json");
const EXPECTED = path.join(MDIR, "expected.json");

export const collection = () => JSON.parse(fs.readFileSync(COLLECTION, "utf8"));
export const expected = () => JSON.parse(fs.readFileSync(EXPECTED, "utf8"));

/** page -> [{ line, saves }]: what each product line would be saved as, in words. */
export function matchAll(index = collection()) {
  const cat = new Catalog(index);
  const out = {};
  for (const name of pages()) {
    const order = readOrder(page(name));
    // as the panel does (capture/session.js): the lines of one order together
    const lines = cat.inOrder(order.items.map((it) => cat.lineFrom(it)));
    out[name] = lines.map((l) => ({ line: l.name, saves: cat.targetText(l) }));
  }
  return out;
}

if (process.argv[2] === "collection") {
  const db = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
  const idx = gamesIndex(db, { currencies: ["PLN"], currency: "PLN" }, [{ id: "pl", label: "Polish" }]);
  const strip = (x) => {
    const { paid: _paid, ...rest } = x;
    return rest;
  };
  const snapshot = {
    langs: idx.langs,
    items: idx.items.map(strip),
    extras: idx.extras.map(strip),
    bundles: idx.bundles.map(strip),
  };
  fs.mkdirSync(MDIR, { recursive: true });
  fs.writeFileSync(COLLECTION, JSON.stringify(snapshot, null, 1) + "\n");
  console.log(
    "collection",
    snapshot.items.length,
    "items,",
    snapshot.extras.length,
    "own entries,",
    snapshot.bundles.length,
    "bundles",
  );
}
if (process.argv[2] === "accept") {
  fs.writeFileSync(EXPECTED, JSON.stringify(matchAll(), null, 2) + "\n");
  console.log("accepted", EXPECTED);
}
