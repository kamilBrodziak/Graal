import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyRates, fetchRates, rateOn, converter, windows, missingDates } from "../extension/features/games/rates.js";
import { gameCost } from "../extension/features/games/costs.js";

// a fake NBP: table A per working day (format as returned by api.nbp.pl, checked 2026-11-26)
const TABLES = {
  "2024-04-29": { EUR: 4.319, USD: 4.03 },
  "2024-04-30": { EUR: 4.3213, USD: 4.04 },
  "2024-05-02": { EUR: 4.3323, USD: 4.0474 }, // 1 and 3 May are holidays, 4-5 a weekend
  "2024-05-06": { EUR: 4.31, USD: 4.0 },
};
function fakeNbp() {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    const [, from, to] = url.match(/tables\/a\/(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2})\//);
    const days = Object.keys(TABLES).filter((d) => d >= from && d <= to);
    if (!days.length) return { ok: false, status: 404, json: async () => ({}) };
    return {
      ok: true,
      status: 200,
      json: async () =>
        days.map((d) => ({
          table: "A",
          effectiveDate: d,
          rates: Object.entries(TABLES[d]).map(([code, mid]) => ({ code, mid })),
        })),
    };
  };
  return { fn, calls };
}

test("a weekend / holiday date gets the last working day before it; each date is fetched once", async () => {
  const db = emptyRates();
  const nbp = fakeNbp();
  const n = await fetchRates(db, ["2024-05-04", "2024-05-02", "2024-05-06"], nbp.fn);
  assert.equal(n, 1, "near dates share one request");
  assert.equal(db.asked["2024-05-04"], "2024-05-02");
  assert.equal(rateOn(db, "EUR", "2024-05-04"), 4.3323);
  assert.equal(rateOn(db, "EUR", "2024-05-06"), 4.31);
  assert.equal(rateOn(db, "PLN", "2024-05-04"), 1);
  assert.equal(await fetchRates(db, ["2024-05-04"], nbp.fn), 0, "cached");
  assert.deepEqual(missingDates(db, ["2024-05-04", "bad", "2024-05-05"]), ["2024-05-05"]);
});

test("a date NBP has nothing for is remembered (no refetching), and far-apart dates get separate windows", async () => {
  const db = emptyRates();
  const nbp = fakeNbp();
  await fetchRates(db, ["1990-01-01"], nbp.fn);
  assert.equal(db.asked["1990-01-01"], null);
  assert.equal(await fetchRates(db, ["1990-01-01"], nbp.fn), 0);
  assert.equal(windows(["2024-01-01", "2024-01-05", "2024-09-01"]).length, 2);
  assert.deepEqual(windows(["2024-05-04"]), [["2024-04-24", "2024-05-04"]]);
});

test("converter: the purchase date's rate, the Settings rate as fallback (not exact)", async () => {
  const db = emptyRates();
  await fetchRates(db, ["2024-05-04"], fakeNbp().fn);
  const conv = converter(db, { EUR: 4, USD: 3.5 });
  const a = conv(10, "EUR", "PLN", "2024-05-04");
  assert.equal(a.exact, true);
  assert.ok(Math.abs(a.value - 43.323) < 1e-9);
  const b = conv(10, "EUR", "USD", "2024-05-04"); // cross rate through PLN, same day
  assert.ok(Math.abs(b.value - 43.323 / 4.0474) < 1e-9);
  const c = conv(10, "EUR", "PLN", "2020-01-01"); // not fetched: Settings rate
  assert.deepEqual(c, { value: 40, exact: false });
  assert.deepEqual(conv(5, "PLN", "PLN", ""), { value: 5, exact: true });
});

test("gameCost with a converter uses each price's own date", async () => {
  const db = emptyRates();
  await fetchRates(db, ["2024-05-04", "2024-05-06"], fakeNbp().fn);
  const conv = converter(db, {});
  const bgg = {
    items: {
      g: {
        id: "g",
        name: "G",
        type: "game",
        inCollection: true,
        paid: { price: 10, currency: "EUR", date: "2024-05-04" },
      },
      e: {
        id: "e",
        name: "G: E",
        type: "expansion",
        inCollection: true,
        baseIds: ["g"],
        paid: { price: 10, currency: "EUR", date: "2024-05-06" },
      },
    },
    extras: {},
  };
  const c = gameCost(bgg, bgg.items.g, "PLN", conv);
  assert.ok(Math.abs(c.total - (43.323 + 43.1)) < 1e-9);
  assert.equal(c.exact, true);
});

test("effective price: the price (tax included) minus the discount plus shipping; old VAT settings fold into the price", async () => {
  const { effectivePrice, gameCost, foldVat } = await import("../extension/features/games/costs.js");
  assert.equal(effectivePrice({ price: 100 }).total, 100);
  assert.equal(effectivePrice({ price: 100, shipping: 15 }).total, 115);
  assert.equal(effectivePrice({ price: 100, discount: { value: 10, kind: "%" } }).total, 90);
  assert.equal(effectivePrice({ price: 100, discount: { value: 30, kind: "amount" }, shipping: 5 }).total, 75);
  assert.equal(
    effectivePrice({ price: 20, discount: { value: 50, kind: "amount" } }).total,
    0,
    "a discount can't go below zero",
  );
  const old = { price: 100, shipping: 10, vat: 23 };
  assert.equal(foldVat(old), true);
  assert.deepEqual(old, { price: 123, shipping: 12.3 });
  const old2 = { price: 100, shipping: 10, vat: 23, vatShipping: false };
  foldVat(old2);
  assert.deepEqual(old2, { price: 123, shipping: 10 });
  assert.equal(foldVat({ price: 5 }), false);
  const db = {
    items: { g: { id: "g", name: "G", type: "game", paid: { price: 100, currency: "PLN", shipping: 20 } } },
    extras: {},
  };
  assert.equal(gameCost(db, db.items.g, "PLN", {}).total, 120);
});

test("materials: sleeves by the share of packs used, the insert's filament by weight, both in the game's total", async () => {
  const { sleevesCost, filamentCost, gameCost, DEFAULT_SLEEVES } = await import("../extension/features/games/costs.js");
  const ccg = DEFAULT_SLEEVES.find((p) => p.size === "63.5x88");
  assert.equal(ccg.packPrice, 8.95);
  assert.equal(sleevesCost([{ productId: ccg.id, count: 120 }], DEFAULT_SLEEVES), 10.74);
  assert.equal(
    sleevesCost(
      [
        { productId: ccg.id, count: 100 },
        { productId: "sloyca-44x68", count: 50 },
      ],
      DEFAULT_SLEEVES,
    ),
    8.95 + 3.97,
  );
  assert.equal(filamentCost(663, 80), 53.04);
  assert.equal(filamentCost(0, 80), 0);
  const db = {
    items: {
      g: {
        id: "g",
        name: "G",
        type: "game",
        paid: { price: 100, currency: "PLN" },
        sleeves: [{ productId: ccg.id, count: 100 }],
      },
      e: {
        id: "e",
        name: "G: E",
        type: "expansion",
        inCollection: true,
        baseIds: ["g"],
        sleeves: [{ productId: ccg.id, count: 50 }],
      },
    },
    extras: {},
  };
  const c = gameCost(
    db,
    db.items.g,
    "PLN",
    {},
    { currency: "PLN", sleeves: DEFAULT_SLEEVES, filamentPerKg: () => 80, insertGrams: () => 500 },
  );
  // 100 + sleeves (150 of a 100-pack at 8.95 = 13.43) + insert (500 g at 80/kg = 40)
  assert.equal(c.total, 100 + 13.43 + 40);
  assert.deepEqual(
    c.parts.map((p) => p.kind),
    ["game", "sleeves", "insert"],
  );
});

test("tab totals: each item counts once, in its own status's tab (a preordered expansion of an owned game)", async () => {
  const { costStats } = await import("../extension/features/games/costs.js");
  const db = {
    items: {
      g: {
        id: "g",
        name: "G",
        type: "game",
        inCollection: true,
        status: { own: true },
        paid: { price: 100, currency: "PLN" },
      },
      e1: {
        id: "e1",
        name: "G: Owned exp",
        type: "expansion",
        inCollection: true,
        baseIds: ["g"],
        status: { own: true },
        paid: { price: 30, currency: "PLN" },
      },
      e2: {
        id: "e2",
        name: "G: Preordered exp",
        type: "expansion",
        inCollection: true,
        baseIds: ["g"],
        status: { preordered: true },
        paid: { price: 50, currency: "PLN" },
      },
    },
    extras: {},
  };
  const own = (it) => !!it.status?.own;
  const pre = (it) => !it.status?.own && !!it.status?.preordered;
  const owned = costStats(db, [db.items.g], "PLN", {}, null, { expansionFilter: own, loose: [] });
  assert.equal(owned.total, 130, "the owned game with its owned expansion only");
  const preordered = costStats(db, [], "PLN", {}, null, { expansionFilter: pre, loose: [{ it: db.items.e2 }] });
  assert.equal(preordered.total, 50, "the preordered expansion counts in Preordered");
  assert.equal(preordered.loose, 1);
  assert.equal(preordered.average, 0, "loose expansions aren't games: not in the average");
});

test("bundles: one price counted once with their game; members are covered by it", async () => {
  const { gameCost, bundleOfItem } = await import("../extension/features/games/costs.js");
  const db = {
    items: {
      g: { id: "g", name: "Mesopotamia", type: "game", inCollection: true },
      e: {
        id: "e",
        name: "Mesopotamia: Assyrians and Hittites",
        type: "expansion",
        inCollection: true,
        baseIds: ["g"],
      },
    },
    extras: { s: { id: "s", baseId: "g", name: "Sleeves", kind: "upgrade" } },
    bundles: {
      b: {
        id: "b",
        baseId: "g",
        name: "Gilgamesh Pledge",
        items: [
          { kind: "bgg", id: "g" },
          { kind: "bgg", id: "e" },
          { kind: "extra", id: "s" },
        ],
        paid: { price: 318.57, currency: "EUR" },
      },
    },
  };
  const c = gameCost(db, db.items.g, "EUR", {});
  assert.equal(c.total, 318.57);
  assert.deepEqual(
    c.parts.map((p) => p.kind),
    ["bundle"],
  );
  assert.equal(bundleOfItem(db, "bgg", "e").name, "Gilgamesh Pledge");
  assert.equal(bundleOfItem(db, "extra", "x"), null);
});
