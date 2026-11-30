import { test } from "node:test";
import assert from "node:assert/strict";
import { readOrder, memberCards } from "../extension/features/orders/reader/index.js";
import {
  hostOf,
  mergeProfiles,
  valueByLabel,
  readWithProfile,
  newProfile,
} from "../extension/features/orders/profiles.js";

test("bundle cards: the line after 'Quantity' is the card's variant, not another product (Gamefound)", () => {
  const cards = memberCards([
    "2nd Edition Core Box (Special Edition)",
    "Quantity: 1",
    "Polish, Sundrop",
    "Expanded Incidents",
    "Quantity: 1",
    "Polish",
    "The Rubble Die",
    "Quantity: 1",
    "Sundrop, Polish",
    "2nd Edition Stretch Goals Box (Special Edition)",
    "Quantity: 1",
    "1st Edition SG Expansions (incl. exclusives) (Special Edition)",
    "Quantity: 1",
  ]);
  assert.deepEqual(cards, [
    { name: "2nd Edition Core Box (Special Edition)", variant: "Polish, Sundrop" },
    { name: "Expanded Incidents", variant: "Polish" },
    { name: "The Rubble Die", variant: "Sundrop, Polish" },
    { name: "2nd Edition Stretch Goals Box (Special Edition)", variant: "" },
    { name: "1st Edition SG Expansions (incl. exclusives) (Special Edition)", variant: "" },
  ]);
  // the same inside the bundle's block, and as separate cards
  const block = [
    "Survivor Pledge",
    "€195.00",
    "+€44.85 (tax)",
    "Quantity: 1",
    "hide products (9)",
    "Expanded Incidents",
    "Quantity: 1",
    "Polish",
    "Companions Pack",
    "Quantity: 1",
    "Polish, Sundrop",
  ];
  const o = readOrder({ rows: [{ lines: block }], lines: block });
  assert.deepEqual(o.items[0].members, ["Expanded Incidents", "Companions Pack"]);
  assert.deepEqual(o.items[0].variants, ["Polish", "Polish, Sundrop"]);
  const o2 = readOrder({
    rows: [
      { lines: block.slice(0, 4) },
      { lines: ["hide products (2)"], mark: true },
      { lines: ["The Rubble Die", "Quantity: 1", "Sundrop, Polish"], member: true },
    ],
    lines: block,
  });
  assert.deepEqual(o2.items[0].members, ["The Rubble Die"]);
  assert.deepEqual(o2.items[0].variants, ["Sundrop, Polish"]);
});

test("a product's own variant: the lines after its 'Quantity: 1' (Gamefound)", () => {
  const rows = [
    { lines: ["Acrylic markers pack", "€35.00", "+€8.05 (tax)", "Quantity: 1", "Polish"] },
    { lines: ["Furniture set", "€69.00", "+€15.87 (tax)", "Quantity: 1", "Sundrop"] },
    { lines: ["Playmats pack", "€30.00", "+€6.90 (tax)", "Quantity: 1"] },
  ];
  const o = readOrder({ rows, lines: rows.flatMap((r) => r.lines) });
  assert.deepEqual(
    o.items.map((i) => [i.name, i.price, i.variant || ""]),
    [
      ["Acrylic markers pack", 35, "Polish"],
      ["Furniture set", 69, "Sundrop"],
      ["Playmats pack", 30, ""],
    ],
  );
  // a bundle's toggle after the quantity isn't a variant
  const b = readOrder({
    rows: [
      {
        lines: [
          "Survivor Pledge",
          "€195.00",
          "Quantity: 1",
          "hide products (1)",
          "The Rubble Die",
          "Quantity: 1",
          "Polish",
        ],
      },
    ],
    lines: [],
  });
  assert.equal(b.items[0].variant, undefined);
  assert.deepEqual(b.items[0].variants, ["Polish"]);
});

test("profiles: per site, the newer copy wins, deletions are kept", () => {
  assert.equal(hostOf("https://www.allegro.pl/moje-allegro/zakupy/kupione/abc"), "allegro.pl");
  const a = {
    "allegro.pl": { name: "A", updated: "2026-11-01T00:00:00Z" },
    "x.pl": { name: "X", updated: "2026-11-05T00:00:00Z" },
  };
  const b = {
    "allegro.pl": { name: "B", updated: "2026-11-02T00:00:00Z" },
    "x.pl": { deleted: true, updated: "2026-11-03T00:00:00Z" },
  };
  const m = mergeProfiles(a, b);
  assert.equal(m["allegro.pl"].name, "B");
  assert.equal(m["x.pl"].name, "X");
});

test("a value by its label: the label's line or the next ones, the last amount (crossed-out first)", () => {
  const lines = ["Dostawa z", "SMART", "14,99 zł 0,00 zł", "Razem", "84,50 zł", "6 mar 2026, 19:19"];
  assert.equal(valueByLabel(lines, "Dostawa z").amount, 0);
  assert.equal(valueByLabel(lines, "Razem").amount, 84.5);
  assert.equal(valueByLabel(lines, "Nope"), null);
});

test("reading with a layout: its products and values, the rest (and what it can't find) from the default reader", () => {
  const lines = [
    "6 mar 2026, 19:19",
    "Od",
    "Planszomaniak",
    "Gra A",
    "1 × 50,00 zł",
    "Gra B",
    "2 × 10,00 zł",
    "Dostawa",
    "14,99 zł 0,00 zł",
    "Razem",
    "70,00 zł",
  ];
  const base = readOrder({ rows: [], lines });
  const layout = {
    ...newProfile("allegro.pl").layouts[0],
    item: { container: "x", name: "a", price: "b", local: "c" },
    fields: { total: { sel: "t" }, shipping: { sel: "s", label: "Dostawa" } },
  };
  const raw = {
    items: [
      { lines: ["Gra A", "1 × 50,00 zł"], name: "Gra A", price: "1 × 50,00 zł", local: "Gra A po polsku" },
      { lines: ["Gra B", "2 × 10,00 zł"], name: "Gra B", price: "2 × 10,00 zł" },
      { lines: ["Od", "Planszomaniak"], name: null, price: null }, // no price: not a product
    ],
    fields: { total: "Razem 70,00 zł", shipping: null }, // shipping's element is gone: found by its label
  };
  const r = readWithProfile(raw, layout, { lines }, base);
  assert.equal(r.found, true);
  assert.deepEqual(
    r.order.items.map((i) => [i.name, i.qty, i.price, i.local || ""]),
    [
      ["Gra A", 1, 50, "Gra A po polsku"],
      ["Gra B", 2, 10, ""],
    ],
  );
  assert.equal(r.order.summary.total.amount, 70);
  assert.equal(r.order.summary.shipping.amount, 0);
  assert.deepEqual(
    [r.used.products, r.used.total, r.used.shipping, r.used.date],
    ["profile", "profile", "label", "default"],
  );
  assert.equal(r.order.date, "2026-03-06");
  // a layout that finds nothing: not used
  assert.equal(
    readWithProfile({ items: [], fields: {} }, { item: { container: "x" }, fields: {} }, { lines }, base).found,
    false,
  );
  // an order-wide tax on top is spread over the products by price
  const t = readWithProfile(
    {
      items: [
        { name: "A", price: "€100.00" },
        { name: "B", price: "€300.00" },
      ],
      fields: { tax: "Tax €40.00" },
    },
    { item: { container: "x" }, fields: { tax: { sel: "t" } } },
    { lines: [] },
    readOrder({ rows: [], lines: [] }),
  );
  assert.deepEqual(
    t.order.items.map((i) => i.tax),
    [10, 30],
  );
});
