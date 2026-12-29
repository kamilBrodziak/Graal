// How many pieces of a thing you have, what the ones sold cost (features/games/pieces.js, costs.js), and a thing bought more
// than once (features/orders/data.js, purchases.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { costsOf, followSale, leftOf, boughtOf, piecesIn } from "../extension/features/games/pieces.js";
import { gameCost, itemsCost } from "../extension/features/games/costs.js";
import { applyPurchase, gamesIndex } from "../extension/features/orders/purchases.js";
import { dropLine, moveLine, shippingShare, syncPaid } from "../extension/features/orders/data.js";
import { readingOfOrder } from "../extension/features/orders/review.js";
import { dataProblems, orderProblems } from "../extension/features/games/problems.js";
import { checkBgg } from "../extension/features/games/validate.js";
import { purchases } from "../extension/features/stats/spending.js";
import { boughtIn } from "../extension/features/posts/figures.js";
import { newOffer } from "../extension/features/sell/offers.js";

const PLN = { PLN: 1 };
const own = (it) => !!it.status?.own;
const had = (it) => !it.status?.own && !!it.status?.prevowned;
const paid = (price, more = {}) => ({ price, currency: "PLN", date: "2026-01-01", ...more });
/** A game with three sets of coins (60 zł), a mat and the usual status. @returns {any} */
const data = () => ({
  items: { g: { id: "g", name: "Ankh", type: "game", inCollection: true, status: { own: true }, paid: paid(200) } },
  extras: {
    coins: { id: "coins", baseId: "g", name: "Coins", kind: "upgrade", paid: paid(60, { qty: 3 }) },
    mat: { id: "mat", baseId: "g", name: "Playmat", kind: "upgrade", paid: paid(50) },
  },
  bundles: {},
  orders: {},
});

test("one of three coins sold: one previously owned, two still yours; removing the sale brings it back", () => {
  const db = data();
  const { coins } = db.extras;
  const now = () => [piecesIn(db, coins, own).n, piecesIn(db, coins, had).n, leftOf(db, "coins")];
  assert.deepEqual(now(), [3, 0, 3]);
  followSale(db, "s1", { at: "2026-05-01", things: [{ ref: "coins", qty: 1 }] });
  assert.deepEqual(now(), [2, 1, 2]);
  // each tab counts its own pieces' part of the price
  const total = (test) =>
    gameCost(db, db.items.g, "PLN", PLN, null, null, { here: () => true, pieces: (x) => piecesIn(db, x, test) }).parts;
  assert.equal(total(own).find((p) => p.name === "Coins").amount, 40);
  assert.equal(total(had).find((p) => p.name === "Coins").amount, 20);
  // corrected to two, then removed
  followSale(db, "s1", { at: "2026-05-01", things: [{ ref: "coins", qty: 2 }] });
  assert.deepEqual(now(), [1, 2, 1]);
  followSale(db, "s1", null);
  assert.deepEqual(now(), [3, 0, 3]);
  assert.deepEqual(db, data());
});

test("a game sold: what went with it is gone, what you kept stays yours after BGG's sync", () => {
  const db = data();
  const { coins, mat } = db.extras;
  // without a sale your entries go with their game
  db.items.g.status = { prevowned: true };
  assert.deepEqual([piecesIn(db, coins, own).n, piecesIn(db, coins, had).n], [0, 3]);
  const sale = {
    at: "2026-05-01",
    game: "g",
    things: [
      { ref: "g", qty: 1 },
      { ref: "coins", qty: 1 },
    ],
  };
  followSale(db, "s1", sale);
  assert.deepEqual([piecesIn(db, coins, own).n, piecesIn(db, coins, had).n], [2, 1]);
  assert.deepEqual([piecesIn(db, mat, own).n, piecesIn(db, mat, had).n], [1, 0]);
  followSale(db, "s1", null);
  assert.equal(mat.kept, undefined);
  // a new offer lists only what's left
  db.items.g.status = { own: true };
  followSale(db, "s2", { at: "2026-05-01", things: [{ ref: "coins", qty: 3 }] });
  assert.deepEqual(
    newOffer(db, { bggId: "g", name: "Ankh" }, { id: "o" }).items.map((x) => x.name),
    ["Ankh", "Playmat"],
  );
});

test("how many: the order's, its bundle's, what you typed, BGG's copies", () => {
  const db = data();
  assert.equal(boughtOf(db, db.extras.coins), 3);
  db.bundles.b = { id: "b", baseId: "g", items: [{ kind: "extra", id: "mat", qty: 2 }] };
  assert.equal(boughtOf(db, db.extras.mat), 2);
  db.extras.mat.qty = 5;
  assert.equal(boughtOf(db, db.extras.mat), 5);
  db.items.g.copies = [
    { status: { own: true }, quantity: 2 },
    { status: { prevowned: true }, quantity: 4 },
  ];
  assert.equal(leftOf(db, "g"), 2);
  assert.equal(leftOf(db, "nothing"), null);
});

test("what a sale cost: the average of the copies held then, only the new one's after the first was sold", () => {
  const buy = (at, value, n = 1) => ({ at, n, value });
  const sale = (id, at, n = 1) => ({ id, at, n });
  // two copies at once: their average, whichever went
  const two = costsOf(
    [buy("2026-01-01", 100), buy("2026-02-01", 200)],
    [sale("a", "2026-03-01"), sale("b", "2026-04-01")],
  );
  assert.deepEqual([two.of.a, two.of.b, two.left], [150, 150, 0]);
  // sold, bought again, sold again: each its own
  const again = costsOf(
    [buy("2026-01-01", 100), buy("2026-04-01", 200)],
    [sale("a", "2026-03-01"), sale("b", "2026-05-01")],
  );
  assert.deepEqual([again.of.a, again.of.b], [100, 200]);
  // two orders since the first sale: the average of those two only
  const three = costsOf(
    [buy("2026-01-01", 100), buy("2026-04-01", 200), buy("2026-05-01", 300)],
    [sale("a", "2026-03-01"), sale("b", "2026-06-01")],
  );
  assert.deepEqual([three.of.b, three.left], [250, 250]);
  // sold the day it was bought; before Graal knows of any: the average of all
  assert.equal(costsOf([buy("2026-01-01", 100)], [sale("a", "2026-01-01")]).of.a, 100);
  assert.equal(costsOf([buy("2026-02-01", 100)], [sale("a", "2026-01-01")]).of.a, 100);
});

/** The game bought in an order, sold, and bought again in another. */
function twice(again = true) {
  const db = data();
  delete db.items.g.paid;
  const target = { kind: "bgg", id: "g" };
  const line = (price, date) => ({
    target,
    paid: { price, currency: "PLN", date },
    ...(price === 300 ? { again } : {}),
  });
  const order = (date, price) => ({
    url: `https://shop.example/${date}`,
    date,
    currency: "PLN",
    shipping: 10,
    total: price + 10,
  });
  applyPurchase(db, { order: order("2026-01-01", 200), lines: [line(200, "2026-01-01")] });
  applyPurchase(db, { order: order("2026-06-01", 300), lines: [line(300, "2026-06-01")] });
  const [first, second] = Object.values(db.orders);
  return { db, g: db.items.g, first, second };
}

test("bought again: both purchases are kept, each with its order; the cost follows the days", () => {
  const { db, g, first, second } = twice();
  assert.deepEqual([g.paid.price, g.paid.orderId, first.items[0].paid.price], [300, second.id, 200]);
  assert.equal(syncPaid(db), 0);
  assert.equal(boughtOf(db, g), 2);
  assert.equal(shippingShare(db, "bgg", "g", first).amount, 10);
  assert.equal(readingOfOrder(db, first).reading.items[0].price, 200);
  assert.deepEqual([orderProblems(db, first), dataProblems(db), checkBgg(db)], [[], [], { errors: [], warnings: [] }]);
  const cost = (at) => itemsCost(db, [{ ref: "g", qty: 1 }], "PLN", PLN, { at });
  assert.deepEqual([cost("2026-03-01"), cost("2026-07-01")], [200, 250]);
  followSale(db, "s1", { at: "2026-03-01", things: [{ ref: "g", qty: 1 }] });
  assert.equal(cost("2026-07-01"), 300);
  assert.equal(itemsCost(db, [{ ref: "g", qty: 1 }], "PLN", PLN, { sale: "s1", at: "2026-03-01" }), 200);
  // owned again: the tab counts the copy you have
  assert.equal(gameCost(db, g, "PLN", PLN).parts.find((p) => p.kind === "game").amount, 300);
  // both are in what you spent and in the month's post
  const conv = (value) => ({ value, exact: true });
  const spent = purchases(db, "PLN", conv).filter((p) => p.id === "g");
  assert.deepEqual(spent.map((p) => [p.date, p.price]).sort(), [
    ["2026-01-01", 200],
    ["2026-06-01", 300],
  ]);
  assert.equal(new Set(spent.map((p) => p.key)).size, 2);
  const inJanuary = boughtIn(db, "2026-01", purchases(db, "PLN", conv)).things.find((t) => t.id === "g");
  assert.equal(inJanuary.amount, 210);
  // the capture panel knows both orders
  assert.equal(gamesIndex(db, {}, []).bought.filter((b) => b.id === "g").length, 2);
});

test("bought again, the older order captured last; edited, taken out, merged", () => {
  const { db, g, first, second } = twice();
  // the first order edited: its own price changes
  const edit = { target: { kind: "bgg", id: "g" }, paid: { price: 210, currency: "PLN" }, replace: true };
  applyPurchase(db, { order: { id: first.id, date: "2026-01-01", currency: "PLN" }, lines: [edit] });
  assert.deepEqual([first.items[0].paid.price, g.paid.price], [210, 300]);
  // the newest one gone: the one before is the price again
  dropLine(db, second, second.items[0]);
  assert.deepEqual([g.paid.price, g.paid.orderId, first.items[0].paid], [210, first.id, undefined]);
  // an older order captured after a newer one: the newest stays the price
  applyPurchase(db, {
    order: { url: "https://shop.example/old", date: "2025-01-01", currency: "PLN" },
    lines: [{ target: { kind: "bgg", id: "g" }, paid: { price: 90, currency: "PLN" }, again: true }],
  });
  assert.equal(g.paid.price, 210);
  const old = Object.values(db.orders).find((o) => o.date === "2025-01-01");
  assert.equal(old.items[0].paid.price, 90);
  // merged: one purchase of two, at their average
  moveLine(db, old, first, old.items[0]);
  assert.deepEqual([g.paid.price, g.paid.qty, first.items.length, old.items.length], [300, 2, 1, 0]);
  assert.equal(itemsCost(db, [{ ref: "g", qty: 1 }], "PLN", PLN, { at: "2026-07-01" }), 150);
});

test("two copies in one order at two prices: saved together, a copy costs their average", () => {
  const db = data();
  delete db.items.g.paid;
  const line = (price) => ({ target: { kind: "bgg", id: "g" }, paid: { price, currency: "PLN", date: "2026-01-01" } });
  applyPurchase(db, {
    order: { url: "https://shop.example/1", date: "2026-01-01", currency: "PLN" },
    lines: [line(100), line(200)],
  });
  assert.deepEqual([db.items.g.paid.price, db.items.g.paid.qty], [300, 2]);
  assert.equal(itemsCost(db, [{ ref: "g", qty: 1 }], "PLN", PLN, { at: "2026-02-01" }), 150);
});

test("without 'bought again' nothing changes: the price stays, the second order doesn't take it", () => {
  const { g, first } = twice(false);
  assert.deepEqual([g.paid.price, first.items.length], [200, 1]);
});
