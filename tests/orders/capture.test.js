// The capture panel's logic without its page: what each line is (catalog.js) and the review's money (session.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Catalog, similar, issuesOf } from "../../extension/features/orders/capture/catalog.js";
import { Session } from "../../extension/features/orders/capture/session.js";

const index = {
  currency: "PLN",
  currencies: ["PLN", "EUR"],
  shippingTax: 23,
  langs: [{ id: "pl", label: "Polish" }],
  items: [
    { id: "g", name: "Puerto Rico", type: "game", inCollection: true, names: { pl: "Puerto Rico" } },
    { id: "e", name: "Puerto Rico: Expansion I – New Buildings", type: "expansion", baseIds: ["g"], names: {} },
    { id: "k", name: "Nucleum", type: "game", inCollection: true, names: {} },
  ],
  extras: [{ id: "x", name: "Metal coins", kind: "upgrade", baseId: "g", names: { pl: "Metalowe monety" } }],
  bundles: [],
  bought: [
    {
      kind: "bgg",
      id: "k",
      name: "Nucleum",
      names: {},
      url: "https://shop.pl/o/7?ref=mail",
      price: 200,
      currency: "PLN",
      date: "",
    },
  ],
};

test("a page line: a sure match, a new upgrade of the recognised game, its name without the game", () => {
  const cat = new Catalog(index);
  const exp = cat.lineFrom({
    name: "Puerto Rico: Expansion I – New Buildings (dodatek)",
    qty: 1,
    price: 49.95,
    tax: 0,
  });
  assert.equal(exp.choice, "bgg:e");
  const up = cat.lineFrom({ name: "Puerto Rico - drewniane znaczniki", qty: 1, price: 30, tax: 0 });
  assert.deepEqual([up.choice, up.baseId, up.newName], ["new:upgrade", "g", "drewniane znaczniki"]);
  assert.equal(cat.targetText(exp), "Puerto Rico: Expansion I – New Buildings (expansion)");
  assert.ok(similar("kortrakty", "kontrakty") >= 0.8);
});

test("a pledge that lists its products stays a bundle, even when its name surely matches the game", () => {
  const cat = new Catalog(index);
  const pledge = cat.lineFrom({
    name: "Puerto Rico Pledge",
    qty: 1,
    price: 209,
    tax: 0,
    bundle: true,
    members: ["Puerto Rico Core Box", "Puerto Rico: Expansion I – New Buildings"],
  });
  assert.deepEqual([pledge.choice, pledge.baseId], ["new:bundle", "g"]);
  assert.ok(cat.contentsOf(pledge).some((r) => r.choice === "bgg:g"));
  assert.ok(cat.contentsOf(pledge).some((r) => r.choice === "bgg:e"));
  // without its products listed, a line named like the game is the game
  const plain = cat.lineFrom({ name: "Puerto Rico", qty: 1, price: 100, tax: 0, bundle: true, members: [] });
  assert.equal(plain.choice, "bgg:g");
});

test("a generic line ('Playmat') is for the order's game, not another game's upgrade of that name", () => {
  const idx = {
    ...index,
    items: [
      ...index.items,
      { id: "t", name: "Tainted Grail", type: "game", inCollection: true, names: {} },
      { id: "te", name: "Tainted Grail: Black Goat", type: "expansion", baseIds: ["t"], names: {} },
    ],
    extras: [...index.extras, { id: "pm", name: "Playmat", kind: "upgrade", baseId: "k", names: {} }],
  };
  const lines = (cat) =>
    cat.inOrder([
      cat.lineFrom({ name: "Playmat", qty: 1, price: 27, tax: 0 }),
      cat.lineFrom({ name: "Tainted Grail: Black Goat", qty: 1, price: 9, tax: 0 }),
    ]);
  const [pm] = lines(new Catalog(idx));
  assert.deepEqual([pm.choice, pm.baseId, pm.newName], ["new:upgrade", "t", "Playmat"]);
  // the order's game has its own Playmat: that one
  const withOwn = {
    ...idx,
    extras: [...idx.extras, { id: "pt", name: "Playmat", kind: "upgrade", baseId: "t", names: {} }],
  };
  assert.equal(lines(new Catalog(withOwn))[0].choice, "extra:pt");
  // no game in the order and two games have a Playmat: you choose
  const cat = new Catalog(withOwn);
  const [alone] = cat.inOrder([cat.lineFrom({ name: "Playmat", qty: 1, price: 27, tax: 0 })]);
  assert.deepEqual([alone.choice, alone.baseId], ["new:upgrade", ""]);
  assert.equal(cat.kindLabel({ kind: "extra", id: "pt", type: "upgrade" }), "your upgrade · Tainted Grail");
});

test("an order captured before: its items are preselected by name or price, and marked known", () => {
  const cat = new Catalog(index);
  const lines = [cat.lineFrom({ name: "Gra planszowa Nucleum", qty: 1, price: 200, tax: 0 })];
  const saved = cat.knownOrder(lines, "https://www.shop.pl/o/7");
  assert.equal(saved.length, 1);
  assert.deepEqual([lines[0].choice, lines[0].known], ["bgg:k", true]);
});

test("the review: the discount comes off the kept lines, the check against the total, the purchase to save", () => {
  const cat = new Catalog(index);
  const order = {
    date: "2025-03-01",
    currency: "PLN",
    items: [
      { name: "Puerto Rico: Expansion I – New Buildings", qty: 1, price: 50, tax: 0, currency: "PLN" },
      { name: "Metal coins", qty: 2, price: 25, tax: 0, currency: "PLN" },
    ],
    summary: { discount: { amount: 10 }, shipping: { amount: 15 }, total: { amount: 105 } },
  };
  const s = new Session({ cat, order, href: "https://shop.pl/o/9" });
  const t = s.totals();
  assert.deepEqual([t.kept, t.sumKept, t.ship, t.ok], [2, 90, 15, true]);
  // skipping a line: the total minus that line still checks
  s.lines[1].keep = false;
  s.lines[1].choice = "skip";
  const t2 = s.totals();
  assert.deepEqual([t2.kept, t2.lessSkipped], [1, true]);
  s.lines[1].keep = true;
  s.lines[1].choice = "extra:x";
  const { record } = s.purchase();
  assert.equal(record.order.shipping, 15);
  assert.deepEqual(
    record.lines.map((l) => [l.target.kind, l.target.id, l.paid.price]),
    [
      ["bgg", "e", 50],
      ["extra", "x", 50],
    ],
  );
  assert.deepEqual(
    record.lines.map((l) => l.paid.discount?.value),
    [5, 5],
  );
});

test("a new item without its game can't be saved; splitting a line halves its price", () => {
  const cat = new Catalog(index);
  const order = { items: [{ name: "Something odd", qty: 1, price: 40, tax: 0, currency: "PLN" }], summary: {} };
  const s = new Session({ cat, order, href: "" });
  Object.assign(s.lines[0], { keep: true, choice: "new:upgrade", baseId: "", newName: "Odd" });
  assert.deepEqual(issuesOf(s.lines[0], s.lines), ["choose its game"]);
  assert.match(s.purchase().error, /choose its game/);
  s.splitLine(0);
  assert.deepEqual(
    s.lines.map((l) => l.price),
    [20, 20],
  );
  assert.equal(s.sel, 1);
});

test("Gamefound: shipping and discount shown without tax get the page's VAT (exact) or Settings' rate", () => {
  const cat = new Catalog(index);
  const order = {
    items: [{ name: "Puerto Rico", qty: 1, price: 100, tax: 23, currency: "EUR" }],
    summary: { shipping: { amount: 10 }, tax: { amount: 25.3 }, total: { amount: 135.3 } },
  };
  const s = new Session({ cat, order, href: "" });
  assert.equal(s.o.shipTax, true);
  assert.equal(s.exactShipTax(), 2.3);
  assert.equal(s.shipGross(), 12.3);
  assert.equal(s.totals().ok, true);
  s.o.shipping = 20; // changed by hand: the page's VAT no longer applies, Settings' 23 % does
  assert.equal(s.shipGross(), 24.6);
});

test("shipping not on the page and not typed is unknown: an order captured again keeps its shipping", async () => {
  const { applyPurchase } = await import("../../extension/features/orders/purchases.js");
  const cat = new Catalog(index);
  const order = { items: [{ name: "Puerto Rico", qty: 1, price: 100, tax: 0, currency: "PLN" }], summary: {} };
  const s = new Session({ cat, order, href: "https://shop.pl/o/7" });
  assert.equal(s.purchase().record.order.shipping, null);
  s.o.shipping = 0; // typed: free shipping is a value
  assert.equal(s.purchase().record.order.shipping, 0);

  const db = { items: {}, extras: {}, bundles: {}, orders: {} };
  applyPurchase(db, { order: { url: "https://shop.pl/o/7", shipping: 12 }, lines: [] });
  applyPurchase(db, { order: { url: "https://shop.pl/o/7", shipping: null }, lines: [] });
  assert.equal(Object.values(db.orders)[0].shipping, 12);
});
