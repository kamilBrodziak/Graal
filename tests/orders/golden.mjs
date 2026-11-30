// Expected-result tests for real order pages: tests/orders/pages/<shop>.json is a page as the reader saw it
// (personal details removed), tests/orders/expected/<shop>.json what it should read.
//   node tests/orders/golden.mjs accept [name…]   writes expected/ from the current reading (review the diff!)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readOrder } from "../../extension/features/orders/reader/index.js";

export const DIR = path.dirname(fileURLToPath(import.meta.url));
export const pages = () =>
  fs
    .readdirSync(path.join(DIR, "pages"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -5))
    .sort();
export const page = (name) => JSON.parse(fs.readFileSync(path.join(DIR, "pages", `${name}.json`), "utf8"));
export const expectedPath = (name) => path.join(DIR, "expected", `${name}.json`);

const r2 = (x) => Math.round(x * 100) / 100;
/** The parts of a reading that matter, in a stable shape. */
export function digest(order) {
  const items = order.items.map((i) => ({
    name: i.name,
    qty: i.qty,
    price: i.price,
    ...(i.tax ? { tax: i.tax } : {}),
    currency: i.currency,
    ...(i.variant ? { variant: i.variant } : {}),
    ...(i.bundle ? { bundle: true, members: i.members } : {}),
  }));
  const summary = Object.fromEntries(Object.entries(order.summary).map(([k, v]) => [k, v.amount]));
  const s = order.summary;
  const gross = order.items.reduce((a, i) => a + (i.price + (i.tax || 0)) * (i.qty || 1), 0);
  return {
    items,
    summary,
    date: order.date,
    currency: order.currency,
    productsTotal: r2(gross),
    site: order.site || null,
    ...(s.total ? {} : { noTotal: true }),
  };
}

if (process.argv[2] === "accept") {
  const only = process.argv.slice(3);
  for (const name of pages()) {
    if (only.length && !only.includes(name)) continue;
    fs.writeFileSync(expectedPath(name), JSON.stringify(digest(readOrder(page(name))), null, 2) + "\n");
    console.log("accepted", name);
  }
}
