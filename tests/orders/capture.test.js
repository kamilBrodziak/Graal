// The capture panel's logic without its page: what each line is (catalog.js) and the review's money (session.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Catalog, similar, issuesOf } from "../../extension/features/orders/capture/catalog.js";
import { Session } from "../../extension/features/orders/capture/session.js";
import { chooseAs, issuesOfLine, pickerResults } from "../../extension/features/orders/review.js";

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

test("a bundle you have is saved to again only when it's for the listed products' game and not just one shared word", () => {
  const own = (name, baseId) => ({ id: "b1", name, baseId, names: {}, items: [] });
  const line = {
    name: "All-in Bundle",
    qty: 1,
    price: 400,
    tax: 0,
    bundle: true,
    members: ["Puerto Rico Core Box", "Puerto Rico: Expansion I – New Buildings"],
  };
  // your "All-In!" is another game's (and shares only "all"): a new bundle of Puerto Rico
  const other = new Catalog({ ...index, bundles: [own("All-In!", "k")] }).lineFrom(line);
  assert.deepEqual([other.choice, other.baseId], ["new:bundle", "g"]);
  // the same name, another game's bundle: still not it
  assert.equal(new Catalog({ ...index, bundles: [own("All-in Bundle", "k")] }).lineFrom(line).choice, "new:bundle");
  // the same name, this game's bundle: saved to again
  assert.equal(new Catalog({ ...index, bundles: [own("All-in Bundle", "g")] }).lineFrom(line).choice, "bundle:b1");
});

test("a pledge page's project (its title) is the order's game: a bundle's, a new upgrade's, the session's", () => {
  const cat = new Catalog(index);
  assert.equal(cat.gameOfProject("Nucleum"), "k");
  assert.equal(cat.gameOfProject("Some Unknown Project"), "");
  // the products would say Puerto Rico; the page says Nucleum
  const b = cat.lineFrom(
    {
      name: "All-in Bundle",
      qty: 1,
      price: 400,
      tax: 0,
      bundle: true,
      members: ["Puerto Rico Core Box", "Puerto Rico Big Box"],
    },
    { game: "k" },
  );
  assert.deepEqual([b.choice, b.baseId], ["new:bundle", "k"]);
  const s = new Session({
    cat,
    order: { items: [{ name: "Deluxe Dice Tray", qty: 1, price: 20, tax: 0 }], summary: {}, project: "Nucleum" },
    href: "https://gamefound.com/x",
  });
  assert.equal(s.game, "k");
  s.addBundle();
  assert.equal(s.lines.at(-1).baseId, "k");
});

test("a pledge's lines nothing in the collection is like are new items of its game, kept; its bundle needs no fixing before it's opened", () => {
  const cat = new Catalog(index);
  const s = new Session({
    cat,
    order: {
      items: [
        { name: "Zzz Shiny Thing", qty: 1, price: 10, tax: 0 },
        {
          name: "Deluxe Pledge",
          qty: 1,
          price: 70,
          tax: 0,
          bundle: true,
          members: ["Nucleum- Standard Edition", "Token Bags"],
        },
      ],
      summary: {},
      project: "Nucleum",
    },
    href: "https://gamefound.com/x",
  });
  const [thing, pledge] = s.lines;
  assert.deepEqual(
    [thing.keep, thing.choice, thing.baseId, thing.newName],
    [true, "new:upgrade", "k", "Zzz Shiny Thing"],
  );
  assert.equal(pledge.contents, undefined);
  assert.deepEqual(issuesOfLine(pledge, s.lines, cat), []);
  // the standard edition is the game itself, not an upgrade beside it
  assert.deepEqual(
    pledge.contents.map((r) => r.choice),
    ["bgg:k", "new:upgrade"],
  );
  // without an order's game nothing says what it is: skipped
  assert.equal(cat.lineFrom({ name: "Zzz Shiny Thing", qty: 1, price: 10, tax: 0 }).keep, false);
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
  assert.equal(record.order.discount, 10); // the order's: its items keep their full price
  assert.deepEqual(
    record.lines.map((l) => l.paid.discount),
    [undefined, undefined],
  );
});

test("a new item without its game can't be saved", () => {
  const cat = new Catalog(index);
  const order = { items: [{ name: "Something odd", qty: 1, price: 40, tax: 0, currency: "PLN" }], summary: {} };
  const s = new Session({ cat, order, href: "" });
  Object.assign(s.lines[0], { keep: true, choice: "new:upgrade", baseId: "", newName: "Odd" });
  assert.deepEqual(issuesOf(s.lines[0], s.lines), ["choose its game"]);
  assert.match(s.purchase().error, /choose its game/);
});

test("+ Add a bundle: lines dragged in keep their price hidden, taken out they're as they were; its game is its items'", () => {
  const cat = new Catalog(index);
  const order = {
    items: [
      { name: "Puerto Rico", qty: 1, price: 100, tax: 0, currency: "PLN" },
      { name: "Puerto Rico: Expansion I – New Buildings", qty: 2, price: 50, tax: 5, currency: "PLN" },
    ],
    summary: {},
  };
  const s = new Session({ cat, order, href: "" });
  s.addBundle();
  const bundle = s.lines[2];
  assert.equal(bundle.choice, "new:bundle");
  assert.deepEqual(issuesOfLine(bundle, s.lines, cat), [{ kind: "bundleName" }, { kind: "bundleItems" }]);
  s.moveIntoBundle(1, 2);
  s.moveIntoBundle(0, 1);
  assert.equal(s.lines.length, 1);
  assert.deepEqual(
    bundle.contents.map((r) => [r.choice, r.qty]),
    [
      ["bgg:e", 2],
      ["bgg:g", 1],
    ],
  );
  assert.equal(cat.bundleGame(bundle), "g");
  Object.assign(bundle, { newName: "Big box", price: 120 });
  assert.deepEqual(issuesOfLine(bundle, s.lines, cat), []);
  const { record } = s.purchase();
  assert.deepEqual(
    [record.lines[0].target.type, record.lines[0].target.baseId, record.lines[0].target.items],
    [
      "bundle",
      "g",
      [
        { kind: "bgg", id: "e", qty: 2 },
        { kind: "bgg", id: "g" },
      ],
    ],
  );
  // the expansion out again: its own line, its price and tax back
  s.takeOut(0, 0);
  assert.deepEqual([s.lines[1].choice, s.lines[1].price, s.lines[1].tax, s.lines[1].qty], ["bgg:e", 50, 5, 2]);
  // a new item in a bundle is for its own game (the bundle's when it names none)
  bundle.contents.push({ text: "", choice: "new:upgrade", name: "Coins", baseId: "", qty: 1, extras: [] });
  assert.deepEqual(cat.bundleItems(bundle)[1], { kind: "new", type: "upgrade", name: "Coins", baseId: "g" });
});

test("mixed currencies: each line, the shipping and the discount in their own; totals in the order's at your rates", () => {
  const cat = new Catalog({ ...index, rates: { PLN: 1, EUR: 4 } });
  const order = {
    currency: "PLN",
    items: [
      { name: "Puerto Rico", qty: 1, price: 100, tax: 0, currency: "PLN" },
      { name: "Nucleum", qty: 1, price: 50, tax: 0, currency: "PLN" },
    ],
    summary: { shipping: { amount: 5 }, total: { amount: 320 } },
  };
  const s = new Session({ cat, order, href: "" });
  s.lines[1].cur = "EUR";
  assert.equal(s.totals().counted, 155); // not mixed: the line's own currency is ignored
  s.mixed = true;
  s.o.shipCur = "EUR";
  const t = s.totals();
  assert.deepEqual([t.counted, t.ok, t.converted], [320, true, true]);
  assert.equal(s.lines[1].alloc.price, 50);
  const { record } = s.purchase();
  assert.deepEqual(
    record.lines.map((l) => l.paid.currency),
    ["PLN", "EUR"],
  );
  assert.deepEqual([record.order.shipping, record.order.shippingCurrency], [5, "EUR"]);
  // the discount in euro: split by what each cost, each line's share in its own currency
  Object.assign(s.o, { discCur: "EUR", discount: 10 });
  s.totals();
  assert.deepEqual([s.lines[0].alloc.discount, s.lines[1].alloc.discount], [13.33, 6.67]);
  s.setMixed(false);
  assert.deepEqual([s.lines[1].cur, s.o.shipCur, s.totals().converted], [undefined, "", false]);
});

test("Saves as search: nothing until you type; grouped by game, at most three, the context game first", () => {
  const items = [
    { id: "o", name: "A Feast for Odin", type: "game", inCollection: true },
    { id: "n", name: "A Feast for Odin: The Norwegians", type: "expansion", baseIds: ["o"], inCollection: true },
    { id: "a", name: "Ark Nova", type: "game", inCollection: true },
    { id: "c", name: "Cascadia", type: "game", inCollection: true },
    { id: "b", name: "Brass", type: "game", inCollection: true },
  ];
  const extras = [
    { id: "x", name: "Metal coins", kind: "upgrade", baseId: "o", names: {} },
    { id: "s", name: "Sleeves", kind: "upgrade", baseId: null, names: {} },
  ];
  const cat = new Catalog({ ...index, items, extras });
  assert.deepEqual(pickerResults(cat, ""), []);
  const odin = pickerResults(cat, "odin");
  assert.deepEqual(
    odin.map((g) => [g.name, g.rows.map((r) => `${r.name} (${r.type})`)]),
    [["A Feast for Odin", ["The Norwegians (expansion)", "Metal coins (upgrade)"]]],
  );
  // "odin coins": the game's name finds its own upgrades
  assert.deepEqual(
    pickerResults(cat, "odin coins").map((g) => g.rows.map((r) => r.value)),
    [["extra:x"]],
  );
  assert.equal(pickerResults(cat, "a").filter((g) => g.game).length, 3);
  assert.equal(pickerResults(cat, "a", "b")[0].name, "Brass");
  assert.deepEqual(pickerResults(cat, "sleev").at(-1).rows, [{ value: "extra:s", name: "Sleeves", type: "universal" }]);
});

test("+ Add a line: nothing chosen yet (it can't be saved), its search open; the page read again keeps it", () => {
  const cat = new Catalog(index);
  const order = { items: [{ name: "Puerto Rico", qty: 1, price: 100, tax: 0, currency: "PLN" }], summary: {} };
  const s = new Session({ cat, order, href: "" });
  s.addLine();
  const mine = s.lines[1];
  assert.deepEqual([mine.choice, mine.keep, mine.searching, mine.added, s.sel], ["search", true, true, true, 1]);
  assert.deepEqual(issuesOf(mine, s.lines), ["choose what it is"]);
  assert.deepEqual(issuesOfLine(mine, s.lines), [{ kind: "item" }]);
  Object.assign(mine, { name: "Forum deal", price: 30 });
  assert.match(s.purchase().error, /choose what it is/);
  const again = new Session({ cat, order, href: "" });
  again.keepAdded(s);
  assert.deepEqual(
    again.lines.map((l) => l.name),
    ["Puerto Rico", "Forum deal"],
  );
});

test("a section taught as not the order: its lines go, your changes and your own lines stay", () => {
  const cat = new Catalog(index);
  const order = {
    items: [
      { name: "Puerto Rico", qty: 1, price: 100, tax: 0, currency: "PLN", section: "Your cart" },
      { name: "Nucleum", qty: 1, price: 200, tax: 0, currency: "PLN", section: "Polecane:" },
    ],
    summary: {},
  };
  const s = new Session({ cat, order, href: "" });
  s.lines[0].price = 90;
  s.addLine();
  s.dropSection("polecane");
  assert.deepEqual(
    s.lines.map((l) => [l.name, l.price]),
    [
      ["Puerto Rico", 90],
      ["", 0],
    ],
  );
});

test("Saves as a new upgrade / expansion after one of your items: that item's game is chosen", () => {
  const cat = new Catalog(index);
  const l = { choice: "bgg:k", keep: true, baseId: "" };
  chooseAs(cat, l, "new:upgrade");
  assert.deepEqual([l.choice, l.baseId], ["new:upgrade", "k"]);
  const e = { choice: "bgg:e", keep: true, baseId: "" };
  chooseAs(cat, e, "new:expansion");
  assert.equal(e.baseId, "g");
  const x = { choice: "extra:x", keep: true, baseId: "" };
  chooseAs(cat, x, "new:universal");
  assert.equal(x.baseId, "");
});

test("＋ add an item in a bundle: the game in no order yet, then its expansions in no order, then its search", () => {
  const items = [
    { id: "b", name: "Brass", type: "game", inCollection: true },
    { id: "b1", name: "Brass: First", type: "expansion", baseIds: ["b"], inCollection: true },
    { id: "b2", name: "Brass: Second", type: "expansion", baseIds: ["b"], inCollection: true },
    { id: "b3", name: "Brass: Not yours", type: "expansion", baseIds: ["b"], inCollection: false },
  ];
  const fill = (cat) => {
    const l = { keep: true, choice: "new:bundle", baseId: "b", contents: [] };
    const got = [];
    for (let k = 0; k < 4; k++) {
      const choice = cat.nextBundleItem(l, [l]);
      l.contents.push({ choice });
      got.push(choice);
    }
    return got;
  };
  assert.deepEqual(fill(new Catalog({ ...index, items })), ["bgg:b", "bgg:b1", "bgg:b2", "search"]);
  // the game in an order: its expansions first
  const ordered = items.map((it) => (it.id === "b" ? { ...it, ordered: true } : it));
  assert.deepEqual(fill(new Catalog({ ...index, items: ordered })), ["bgg:b1", "bgg:b2", "search", "search"]);
  // an expansion another line of this order saves isn't offered again
  const cat = new Catalog({ ...index, items: ordered });
  const l = { keep: true, choice: "new:bundle", baseId: "b", contents: [] };
  assert.equal(cat.nextBundleItem(l, [l, { keep: true, choice: "bgg:b1" }]), "bgg:b2");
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

test("a bundle / an order is for one game: its upgrades are that game's, named without the game or its initials", () => {
  const tes = {
    id: "t",
    name: "The Elder Scrolls: Betrayal of the Second Era",
    type: "game",
    inCollection: true,
    names: {},
  };
  const otherHealth = { id: "oh", name: "Premium Health", kind: "upgrade", baseId: "k", names: {} };
  const cat = new Catalog({ ...index, items: [...index.items, tes], extras: [...index.extras, otherHealth] });
  // the game's name and its initials ("BoTSE", any case) go; an expansion only when the name says so
  assert.deepEqual(cat.newItem("The Elder Scrolls: BoTSE Premium Health", "t"), {
    choice: "new:upgrade",
    name: "Premium Health",
  });
  assert.deepEqual(cat.newItem("The Elder Scrolls: BotSE Valenwood Content Add-on", "t"), {
    choice: "new:expansion",
    name: "Valenwood Content Add-on",
  });
  // a bundle's "Premium Health" (surely another game's upgrade of that name) is a new one of the bundle's game
  assert.equal(cat.match("Premium Health").matches[0]?.id, "oh");
  const row = cat.contentRow("Premium Health", "t");
  assert.deepEqual([row.choice, row.name], ["new:upgrade", "Premium Health"]);
  assert.equal(cat.contentRow("The Elder Scrolls: BoTSE Premium Health", "t").name, "Premium Health");
  // ...or the bundle game's own one, when you have it
  const ownHealth = { id: "th", name: "Premium Health", kind: "upgrade", baseId: "t", names: {} };
  const withOwn = new Catalog({ ...index, items: [...index.items, tes], extras: [otherHealth, ownHealth] });
  assert.equal(withOwn.contentRow("Premium Health", "t").choice, "extra:th");
  assert.equal(withOwn.contentRow("The Elder Scrolls: BoTSE Premium Health", "t").choice, "extra:th");
  // an add-on line of an order for that game (its page names it): a new upgrade of it, named short
  const line = cat.lineFrom(
    { name: "The Elder Scrolls: BoTSE Blacksmith Pack", qty: 3, price: 15, tax: 0 },
    { game: "t" },
  );
  assert.deepEqual([line.choice, line.baseId, line.newName], ["new:upgrade", "t", "Blacksmith Pack"]);
});
