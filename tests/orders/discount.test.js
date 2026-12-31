// The order's discount: split by what each item cost, kept on the order, the items keeping their full price
// (features/orders: split, session, purchases, data.js syncPaid, review).
import test from "node:test";
import assert from "node:assert/strict";
import { split, splitByCost } from "../../extension/features/orders/split.js";
import { Catalog } from "../../extension/features/orders/capture/catalog.js";
import { Session } from "../../extension/features/orders/capture/session.js";
import { gamesIndex, applyPurchase } from "../../extension/features/orders/purchases.js";
import { discountsToOrders, syncPaid, setUnfinished } from "../../extension/features/orders/data.js";
import { readingOfOrder, appSession } from "../../extension/features/orders/review.js";
import { effectivePrice } from "../../extension/features/games/costs.js";

const SETTINGS = { currencies: ["PLN"], currency: "PLN" };
const db = () => ({
  items: {
    1: { id: "1", name: "Puerto Rico", type: "game", inCollection: true, names: {}, baseIds: [] },
    2: { id: "2", name: "Barrage", type: "game", inCollection: true, names: {}, baseIds: [] },
  },
  extras: {},
  bundles: {},
  orders: {},
});
const catalog = (d) => new Catalog(gamesIndex(d, SETTINGS, []));
const page = (discount = 40) => ({
  items: [
    { name: "Puerto Rico", qty: 1, price: 300, tax: 0, currency: "PLN" },
    { name: "Barrage", qty: 1, price: 100, tax: 0, currency: "PLN" },
  ],
  summary: { discount: { amount: discount }, total: { amount: 400 - discount } },
});
const capture = (d, discount) =>
  applyPurchase(
    d,
    new Session({
      cat: catalog(d),
      order: { ...page(discount), date: "2026-01-02" },
      href: "https://shop.pl/o/1",
    }).purchase().record,
  );
/** the editor's Save: the record says which order it is */
const save = (d, o, s) => {
  const { record } = s.purchase();
  applyPurchase(d, { ...record, order: { ...record.order, id: o.id } });
};
const costs = (d) => ["1", "2"].map((id) => effectivePrice(d.items[id].paid).total);

test("a discount follows what each line cost, to the cent; a free line takes nothing", () => {
  assert.deepEqual(splitByCost(40, [300, 100]), [30, 10]);
  assert.deepEqual(splitByCost(10, [10, 10, 10]), [3.34, 3.33, 3.33]);
  assert.deepEqual(splitByCost(5, [40, 0]), [5, 0]);
  assert.deepEqual(splitByCost(50, [10, 20]), [10, 20]); // never more than they cost
  assert.deepEqual(splitByCost(0, [10]), [0]);
  assert.deepEqual(splitByCost(5, [0, 0]), [0, 0]);
  assert.deepEqual(split(10, 3), [3.34, 3.33, 3.33]);
});

test("a captured order keeps its discount; its items their full price and a share of it", () => {
  const d = db();
  capture(d, 40);
  const [o] = Object.values(d.orders);
  assert.equal(o.discount, 40);
  assert.deepEqual([d.items[1].paid.price, d.items[2].paid.price], [300, 100]);
  assert.equal(d.items[1].paid.discount, undefined);
  assert.deepEqual(costs(d), [270, 90]);
});

test("editing an order keeps its discount and full prices; taking it off gives the full price back", () => {
  const d = db();
  capture(d, 40);
  const [o] = Object.values(d.orders);
  const edit = (change = () => {}) => {
    const s = appSession(catalog(d), readingOfOrder(d, o));
    change(s);
    s.totals();
    save(d, o, s);
  };
  edit();
  assert.deepEqual([o.discount, d.items[1].paid.price, ...costs(d)], [40, 300, 270, 90]);
  edit((s) => (s.o.discount = 0));
  assert.equal("discount" in o, false);
  assert.equal("orderDiscount" in d.items[1].paid, false);
  assert.deepEqual(costs(d), [300, 100]);
});

test("the shares follow a changed price, and go with an item taken out of the order", () => {
  const d = db();
  capture(d, 40);
  const [o] = Object.values(d.orders);
  d.items[1].paid.price = 100;
  syncPaid(d);
  assert.deepEqual(costs(d), [80, 80]);
  o.items = o.items.filter((m) => m.id !== "2");
  syncPaid(d);
  assert.deepEqual(costs(d), [60, 100]);
});

test("captured again: items that keep the price they had keep the order's discount too", () => {
  const d = db();
  capture(d, 40);
  const [o] = Object.values(d.orders);
  delete o.discount;
  d.items[1].paid.price = 270;
  d.items[2].paid.price = 90;
  capture(d, 40);
  assert.equal("discount" in o, false);
  assert.deepEqual(costs(d), [270, 90]);
});

test("the migration: equal parts of one discount go back to the order; an item's own discount stays", () => {
  const d = db();
  const paid = (price, value) => ({
    price,
    currency: "PLN",
    ...(value ? { discount: { kind: "amount", value } } : {}),
  });
  d.items[1].paid = paid(300, 20.01);
  d.items[2].paid = paid(100, 20);
  d.orders.a = {
    id: "a",
    shop: "shop.pl",
    currency: "PLN",
    items: [
      { kind: "bgg", id: "1" },
      { kind: "bgg", id: "2" },
    ],
  };
  assert.deepEqual(discountsToOrders(d), ["shop.pl : 40.01 PLN off"]);
  assert.equal(d.orders.a.discount, 40.01);
  assert.deepEqual(costs(d), [269.99, 90]);
  assert.equal(discountsToOrders(d), false); // safe to run again
  const own = db();
  own.items[1].paid = paid(300, 20);
  own.items[2].paid = paid(100);
  own.orders.a = d.orders.a && { ...d.orders.a, discount: undefined };
  assert.equal(discountsToOrders(own), false);
  assert.deepEqual(costs(own), [280, 100]);
});

test("a not completed order: marked with what's left, kept by an edit, cleared by it too", () => {
  const d = db();
  const s = new Session({ cat: catalog(d), order: page(0), href: "https://shop.pl/o/1" });
  Object.assign(s.o, { unfinished: true, unfinishedNote: " shipping to pay " });
  applyPurchase(d, s.purchase().record);
  const [o] = Object.values(d.orders);
  assert.deepEqual([o.unfinished, o.unfinishedNote], [true, "shipping to pay"]);
  const e = appSession(catalog(d), readingOfOrder(d, o));
  assert.equal(e.o.unfinishedNote, "shipping to pay");
  e.o.unfinished = false;
  save(d, o, e);
  assert.equal("unfinished" in o || "unfinishedNote" in o, false);
  setUnfinished(o, true);
  assert.deepEqual([o.unfinished, "unfinishedNote" in o], [true, false]);
});

test("a skipped product's price isn't in the saved total; a shop's own exchange rate isn't a mismatch", () => {
  const d = db();
  const order = { ...page(0), date: "2026-01-02" };
  const s = new Session({ cat: catalog(d), order, href: "https://shop.pl/o/1" });
  s.lines[1].keep = false;
  assert.equal(s.purchase().record.order.total, 300);

  // 60 EUR, delivery 23.50 zł at the seller's 4.70 (5 EUR); yours is 4.25 (5.53 EUR)
  const cat = new Catalog({ ...gamesIndex(d, SETTINGS, []), rates: { PLN: 1, EUR: 4.25 } });
  const eur = {
    items: [{ name: "Barrage", qty: 1, price: 60, tax: 0, currency: "EUR" }],
    currency: "EUR",
    summary: { shipping: { amount: 23.5, currency: "PLN" }, total: { amount: 65 } },
  };
  const t = new Session({ cat, order: eur, href: "https://shop.pl/o/2" });
  assert.equal(t.totals().ok, true);
  t.lines[0].price = 50;
  assert.equal(t.totals().ok, false);
});
