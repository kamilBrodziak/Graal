import { test } from "node:test";
import assert from "node:assert/strict";
import { gameCost } from "../extension/features/games/costs.js";
import { migrateOrders, shippingShare, orderFor, addToOrder, ordersOf } from "../extension/features/orders/data.js";

const db0 = () => ({
  items: {
    g: {
      id: "g",
      name: "Game",
      type: "game",
      inCollection: true,
      paid: { price: 100, currency: "PLN", date: "2025-01-02", url: "https://shop.pl/order/1", shipping: 6 },
    },
    e: {
      id: "e",
      name: "Game: Exp",
      type: "expansion",
      inCollection: true,
      baseIds: ["g"],
      paid: { price: 50, currency: "PLN", date: "2025-01-02", url: "https://shop.pl/order/1/", shipping: 5 },
    },
    h: {
      id: "h",
      name: "Other",
      type: "game",
      inCollection: true,
      paid: { price: 80, currency: "PLN", date: "2025-03-01", shipping: 9.99 },
    },
    k: {
      id: "k",
      name: "Linked",
      type: "game",
      inCollection: true,
      paid: { price: 40, currency: "PLN", date: "2025-04-01", url: "https://other.pl/x" },
    },
  },
  extras: {
    x: {
      id: "x",
      baseId: "g",
      name: "Coins",
      kind: "upgrade",
      paid: { price: 30, currency: "PLN", url: "https://shop.pl/order/1" },
    },
  },
  bundles: {},
});

test("shipping moves from items to orders: one order per link, its shipping the sum; split equally again", () => {
  const db = db0();
  assert.ok(migrateOrders(db) > 0);
  const os = ordersOf(db);
  assert.equal(os.length, 3);
  const shop = os.find((o) => o.shop === "shop.pl");
  assert.equal(shop.shipping, 11);
  assert.deepEqual(shop.items.map((m) => m.id).sort(), ["e", "g", "x"]);
  assert.equal(os.find((o) => o.name === "Other").shipping, 9.99);
  assert.equal(os.find((o) => o.shop === "other.pl").shipping, 0);
  for (const it of [...Object.values(db.items), ...Object.values(db.extras)]) assert.equal(it.paid.shipping, undefined);
  // 11 over 3 items, cent-exact
  const shares = ["g", "e"]
    .map((id) => shippingShare(db, "bgg", id).amount)
    .concat(shippingShare(db, "extra", "x").amount);
  assert.equal(Math.round(shares.reduce((a, b) => a + b, 0) * 100) / 100, 11);
  assert.deepEqual(shares, [3.67, 3.67, 3.66]);
  // running it again changes nothing
  assert.equal(migrateOrders(db), 0);
  assert.equal(ordersOf(db).length, 3);
});

test("game totals leave shipping out unless asked; an item belongs to one order", () => {
  const db = db0();
  migrateOrders(db);
  const conv = (a) => ({ value: a, exact: true });
  assert.equal(gameCost(db, db.items.g, "PLN", conv).total, 180);
  assert.equal(gameCost(db, db.items.g, "PLN", conv, null, null, { shipping: true }).total, 191);
  // only some of the items (a sell offer of the expansion alone; of the game and its upgrade)
  assert.equal(gameCost(db, db.items.g, "PLN", conv, null, null, { only: new Set(["e"]) }).total, 50);
  assert.equal(gameCost(db, db.items.g, "PLN", conv, null, null, { only: new Set(["g", "x"]) }).total, 130);
  const o2 = orderFor(db, { url: "https://new.pl/1", date: "2025-05-05" });
  addToOrder(db, o2, "extra", "x");
  assert.equal(ordersOf(db).find((o) => o.shop === "shop.pl").items.length, 2);
  assert.equal(orderFor(db, { url: "https://new.pl/1#top" }), o2);
});

test("a capture that doesn't replace a price still fills its missing date and link and joins the order", async () => {
  const { fillPaid } = await import("../extension/features/orders/data.js");
  const db = {
    items: { d: { id: "d", name: "Dominant Species", paid: { price: 210, currency: "PLN" } } },
    extras: {},
    bundles: {},
    orders: {},
  };
  const o = orderFor(db, { url: "https://www.olx.pl/d/mojolx/zamowienia/1", date: "2024-01-03", currency: "PLN" });
  assert.equal(fillPaid(db, "bgg", db.items.d, { price: 999, date: "2024-01-03", url: o.url }, o), true);
  assert.deepEqual(
    [db.items.d.paid.price, db.items.d.paid.date, db.items.d.paid.url, db.items.d.paid.orderId],
    [210, "2024-01-03", o.url, o.id],
  );
  assert.deepEqual(o.items, [{ kind: "bgg", id: "d" }]);
  // a date it already has stays
  db.items.d.paid.date = "2023-12-30";
  fillPaid(db, "bgg", db.items.d, { date: "2024-01-03" }, o);
  assert.equal(db.items.d.paid.date, "2023-12-30");
});

test("order links: the order's parameters count (forum ?p=), tracking ones don't; merged orders are split", async () => {
  const { orderKey, splitOrders } = await import("../extension/features/orders/data.js");
  assert.notEqual(
    orderKey("https://www.gry-planszowe.pl/ucp.php?i=pm&mode=view&f=0&p=1504080"),
    orderKey("https://www.gry-planszowe.pl/ucp.php?i=pm&mode=view&f=0&p=1490001"),
  );
  assert.equal(
    orderKey(
      "https://www.amazon.pl/your-orders/order-details?orderID=406-7652242-3264301&ref=ppx_yo2ov_dt_b_fed_order_details",
    ),
    orderKey("https://amazon.pl/your-orders/order-details/?orderID=406-7652242-3264301"),
  );
  const pm = (p) => `https://www.gry-planszowe.pl/ucp.php?i=pm&mode=view&f=0&p=${p}`;
  const db = {
    items: {},
    extras: {},
    bundles: {
      a: { id: "a", name: "Wieczna Zima", paid: { price: 850, url: pm(1), date: "2023-01-17", orderId: "o1" } },
      b: { id: "b", name: "Dice Settlers", paid: { price: 210, url: pm(2), date: "2023-05-04", orderId: "o1" } },
    },
    orders: {
      o1: {
        id: "o1",
        url: pm(1),
        shop: "gry-planszowe.pl",
        date: "2023-01-17",
        currency: "PLN",
        shipping: 20,
        items: [
          { kind: "bundle", id: "a" },
          { kind: "bundle", id: "b" },
        ],
      },
    },
  };
  assert.equal(splitOrders(db), 1);
  assert.equal(ordersOf(db).length, 2);
  const other = ordersOf(db).find((o) => o.id !== "o1");
  assert.deepEqual(
    [other.items, other.date, db.bundles.b.paid.orderId === other.id],
    [[{ kind: "bundle", id: "b" }], "2023-05-04", true],
  );
  assert.equal(splitOrders(db), 0);
});

test("a captured purchase: a new price is set and joins its order; an existing price stays unless 'replace', missing date filled; a new bundle with a new upgrade", async () => {
  const { applyPurchase, gamesIndex } = await import("../extension/features/orders/purchases.js");
  const db = {
    items: {
      g: { id: "g", name: "Game", type: "game", inCollection: true },
      h: { id: "h", name: "Old", type: "game", inCollection: true, paid: { price: 50, currency: "PLN" } },
    },
    extras: {},
    bundles: {},
    orders: {},
  };
  const p = {
    order: { url: "https://shop.pl/o/1?ref=x", date: "2025-02-01", currency: "PLN", shipping: 12 },
    lines: [
      {
        target: { kind: "bgg", id: "g" },
        paid: { price: 100, currency: "PLN", date: "2025-02-01", url: "https://shop.pl/o/1" },
      },
      {
        target: { kind: "bgg", id: "h" },
        paid: { price: 999, currency: "PLN", date: "2025-02-01", url: "https://shop.pl/o/1" },
      },
      {
        target: {
          kind: "new",
          type: "bundle",
          name: "Big box",
          baseId: "g",
          items: [
            { kind: "bgg", id: "g", variant: "Polish" },
            { kind: "new", name: "Coins", type: "upgrade", variant: "Metal" },
          ],
        },
        paid: { price: 300, currency: "PLN" },
      },
    ],
  };
  assert.equal(applyPurchase(db, p), 3);
  const [o] = ordersOf(db);
  assert.deepEqual([o.shipping, o.items.length, db.items.g.paid.orderId === o.id], [12, 3, true]);
  assert.deepEqual([db.items.h.paid.price, db.items.h.paid.date], [50, "2025-02-01"]);
  const b = Object.values(db.bundles)[0];
  assert.equal(db.extras[b.items[1].id].name, "Coins");
  // a bundle's products keep their variant on the item (paid.variant), the bundle lists just { kind, id }
  assert.deepEqual(b.items, [
    { kind: "bgg", id: "g" },
    { kind: "extra", id: b.items[1].id },
  ]);
  assert.deepEqual([db.items.g.paid.variant, db.extras[b.items[1].id].paid.variant], ["Polish", "Metal"]);
  const idx = gamesIndex(db, { currencies: ["PLN"], currency: "PLN" }, []);
  // everything in the order has its link (the bundle too: the order's link is copied to its items)
  assert.deepEqual(idx.bought.map((x) => x.id).sort(), [b.id, "g", "h"].sort());
  // bought already (in the order and the bundle): a bundle's "＋ add an item" doesn't start with it
  assert.equal(idx.items.find((x) => x.id === "g").ordered, true);
  // a bundle's items: the order editor lists them under a line saved to the bundle
  assert.deepEqual(idx.bundles[0].items, b.items);

  // the order edited on the Orders page: the bundle's contents are its items, edited and saved back
  const { Catalog } = await import("../extension/features/orders/capture/catalog.js");
  const { readingOfOrder, appSession } = await import("../extension/features/orders/review.js");
  const s = appSession(new Catalog(idx), readingOfOrder(db, o));
  const line = s.lines.find((l) => l.choice === `bundle:${b.id}`);
  assert.deepEqual(
    line.contents.map((r) => r.choice),
    ["bgg:g", `extra:${b.items[1].id}`],
  );
  line.contents.splice(1, 1);
  line.contents.push({ text: "", choice: "new:expansion", name: "Promo pack", match: { matches: [] }, extras: [] });
  const { record } = s.purchase();
  applyPurchase(db, { ...record, order: { ...record.order, id: o.id } });
  const [, made] = db.bundles[b.id].items;
  assert.equal(db.bundles[b.id].items[0].id, "g");
  assert.deepEqual(
    [db.extras[made.id].name, db.extras[made.id].kind, db.extras[made.id].baseId],
    ["Promo pack", "expansion", "g"],
  );
});

test("orders are the one place for a purchase's link, date and currency: items' copies follow; consistent at last", async () => {
  const { syncPaid, forgetItem, ownOrders } = await import("../extension/features/orders/data.js");
  const db = {
    items: {
      a: { id: "a", name: "A", paid: { price: 10, currency: "PLN", date: "2024-11-16", url: "https://s.pl/o/1" } },
      b: { id: "b", name: "B", paid: { price: 20, currency: "PLN", date: "2024-11-16", url: "https://s.pl/o/1" } },
      c: { id: "c", name: "C", paid: { price: 5, currency: "PLN", date: "2024-12-01", url: "https://s.pl/o/1" } },
      d: { id: "d", name: "D", paid: { price: 7, currency: "PLN", date: "2022-12-09" } },
      e: { id: "e", name: "E", paid: { variant: "Gamefound Edition" } },
    },
    extras: {},
    bundles: {},
    orders: {
      o1: {
        id: "o1",
        url: "https://s.pl/o/1?ref=x",
        shop: "s.pl",
        date: "2023-02-04",
        currency: "PLN",
        shipping: 30,
        items: [
          { kind: "bgg", id: "a" },
          { kind: "bgg", id: "b" },
          { kind: "bgg", id: "c" },
        ],
      },
    },
  };
  const log = ownOrders(db);
  // the order takes its items' most common date; the one that still differs gets its own order with the link
  assert.equal(db.orders.o1.date, "2024-11-16");
  assert.deepEqual(
    db.orders.o1.items.map((m) => m.id),
    ["a", "b"],
  );
  const oc = ordersOf(db).find((o) => o.items.some((m) => m.id === "c"));
  assert.deepEqual([oc.date, oc.url, oc.shipping], ["2024-12-01", "https://s.pl/o/1", 0]);
  // a priced item in no order: its own, named after it; an unpriced one (a variant only) gets none
  const od = ordersOf(db).find((o) => o.items.some((m) => m.id === "d"));
  assert.deepEqual([od.date, od.name, od.url], ["2022-12-09", "D", ""]);
  assert.equal(db.items.e.paid.orderId, undefined);
  assert.equal(log.length, 3);
  assert.deepEqual(ownOrders(db), []); // safe to run again
  // the copies follow the order
  db.orders.o1.date = "2024-11-17";
  db.orders.o1.url = "https://s.pl/o/1b";
  assert.equal(syncPaid(db), 2);
  assert.deepEqual([db.items.a.paid.date, db.items.b.paid.url], ["2024-11-17", "https://s.pl/o/1b"]);
  assert.equal(syncPaid(db), 0);
  // an item removed in the app leaves its order; its orderId goes with the next sync
  assert.deepEqual(
    forgetItem(db, "bgg", "b").map((o) => o.id),
    ["o1"],
  );
  assert.equal(syncPaid(db), 1);
  assert.equal(db.items.b.paid.orderId, undefined);
});

test("variants saved on bundle members move onto their items (yours wins); the members keep { kind, id }", async () => {
  const { bundleVariantsToItems, resolveBundleNewItems } = await import("../extension/features/orders/purchases.js");
  const db = {
    items: { g: { id: "g", name: "Game" }, e: { id: "e", name: "Exp", paid: { variant: "Mine" } } },
    extras: {},
    bundles: {
      b: {
        id: "b",
        baseId: "g",
        name: "Box",
        items: [
          { kind: "bgg", id: "g", variant: "Polish" },
          { kind: "bgg", id: "e", variant: "German" },
          { kind: "new", name: "Coins", type: "upgrade", variant: "Metal" },
        ],
      },
    },
  };
  assert.deepEqual(bundleVariantsToItems(db), ["Game: Polish"]);
  assert.deepEqual([db.items.g.paid, db.items.e.paid], [{ variant: "Polish" }, { variant: "Mine" }]);
  resolveBundleNewItems(db);
  const coins = Object.values(db.extras)[0];
  assert.deepEqual(db.bundles.b.items, [
    { kind: "bgg", id: "g" },
    { kind: "bgg", id: "e" },
    { kind: "extra", id: coins.id },
  ]);
  assert.equal(coins.paid.variant, "Metal");
  assert.equal(bundleVariantsToItems(db), false, "nothing left: safe to run again");
});

test("mixed currencies saved: an item's own currency and the shipping's stay with the order; read back the same", async () => {
  const { applyPurchase } = await import("../extension/features/orders/purchases.js");
  const { readingOfOrder, appSession } = await import("../extension/features/orders/review.js");
  const { Catalog } = await import("../extension/features/orders/capture/catalog.js");
  const { orderProblems } = await import("../extension/features/games/problems.js");
  const db = {
    items: {
      g: { id: "g", name: "Game", type: "game", inCollection: true },
      e: { id: "e", name: "Game: More", type: "expansion", baseIds: ["g"], inCollection: true },
    },
    extras: {},
    bundles: {},
    orders: {},
  };
  applyPurchase(db, {
    order: { url: "https://shop.pl/o/9", date: "2025-03-01", currency: "PLN", shipping: 5, shippingCurrency: "EUR" },
    lines: [
      { target: { kind: "bgg", id: "g" }, paid: { price: 100, currency: "PLN" } },
      { target: { kind: "bgg", id: "e" }, paid: { price: 20, currency: "EUR" } },
    ],
  });
  const o = ordersOf(db)[0];
  assert.deepEqual(
    [o.shippingCurrency, o.items],
    [
      "EUR",
      [
        { kind: "bgg", id: "g" },
        { kind: "bgg", id: "e", currency: "EUR" },
      ],
    ],
  );
  // syncPaid (every save) keeps the item's own currency
  assert.equal(db.items.e.paid.currency, "EUR");
  assert.equal(shippingShare(db, "bgg", "g").currency, "EUR");
  assert.equal(
    orderProblems(db, o).some((x) => /currency/i.test(x)),
    false,
  );
  // opened in the order editor: mixed currencies on, each as saved
  const cat = new Catalog({
    items: Object.values(db.items),
    extras: [],
    bundles: [],
    langs: [],
    rates: { PLN: 1, EUR: 4 },
  });
  const s = appSession(cat, readingOfOrder(db, o));
  assert.deepEqual([s.mixed, s.o.shipCur, s.lines.map((l) => s.curOf(l))], [true, "EUR", ["PLN", "EUR"]]);
});

test("a bundle with expansions of two games goes with the one you have, not BGG's first", async () => {
  const { gamesIndex, bundlesToYourGames } = await import("../extension/features/orders/purchases.js");
  const { Catalog } = await import("../extension/features/orders/capture/catalog.js");
  const { dataProblems } = await import("../extension/features/games/problems.js");
  const exp = (id) => ({ id, name: `Promo ${id}`, type: "expansion", inCollection: true, baseIds: ["old", "new"] });
  const items = [
    { kind: "bgg", id: "new" },
    { kind: "bgg", id: "e1" },
    { kind: "bgg", id: "e2" },
  ];
  const make = () => ({
    items: {
      new: { id: "new", name: "Island: Collector's Edition", type: "game", inCollection: true },
      e1: exp("e1"),
      e2: exp("e2"),
    },
    extras: {},
    bundles: { b: { id: "b", name: "All-in", baseId: "old", items } },
    orders: {},
  });
  const db = make();
  // capturing: the bundle's game is yours
  const cat = new Catalog(gamesIndex(db, {}, []));
  assert.equal(cat.bundleGame({ contents: items.map((m) => ({ choice: `${m.kind}:${m.id}` })) }), "new");
  // one saved with the other game: moved to yours, once
  assert.deepEqual(bundlesToYourGames(db), ["All-in: Island: Collector's Edition"]);
  assert.equal(db.bundles.b.baseId, "new");
  assert.equal(bundlesToYourGames(db), false);
  // the same from the Problems tab
  const other = make();
  const [problem, ...rest] = dataProblems(other);
  assert.deepEqual([problem.kind, rest.length], ["bundle-without-game", 0]);
  problem.fix.apply(other);
  assert.deepEqual([other.bundles.b.baseId, dataProblems(other)], ["new", []]);
  // nothing in it is of a game you have: left for you
  const none = make();
  none.items.new.inCollection = false;
  assert.equal(bundlesToYourGames(none), false);
  assert.equal(dataProblems(none)[0].fix, undefined);
});
