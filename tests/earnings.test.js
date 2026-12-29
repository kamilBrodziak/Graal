// Earnings (features/earnings): PayPal's report read, the book of sales and tips, its figures, the dates to ask for.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { amountOf, dateIn, dateOrder, readReport } from "../extension/features/earnings/paypal.js";
import * as book from "../extension/features/earnings/book.js";
import { ownership, partsOfGame, soldRefs, unsoldFirst } from "../extension/features/earnings/things.js";
import { itemsCost } from "../extension/features/games/costs.js";
import { recordSales, copiesLeft, soldOut } from "../extension/features/sell/stock.js";
import { readTipName, tipLink } from "../extension/features/models/tips.js";

const WORDS = JSON.parse(
  fs.readFileSync(new URL("../extension/features/earnings/paypal.json", import.meta.url), "utf8"),
);
const HEAD =
  '\ufeff"Date","Time","TimeZone","Name","Type","Status","Currency","Gross","Fee","Net","From Email Address","Transaction ID","Item Title","Item ID","Reference Txn ID"';
const row = (date, type, cur, gross, fee, net, id, title = "", ref = "", status = "Completed") =>
  [date, "10:00:00", "CET", "Jan Kowalski", type, status, cur, gross, fee, net, "jan@example.com", id, title, "", ref]
    .map((x) => `"${x}"`)
    .join(",");
const report = (...rows) => [HEAD, ...rows].join("\r\n");
const TODAY = "2026-12-29";
const read = (text, opts = {}) => readReport(text, WORDS, { today: TODAY, ...opts });
const same = (a) => a;

test("amounts as each country writes them", () => {
  for (const [s, v] of [
    ["1,234.56", 1234.56],
    ["1.234,56", 1234.56],
    ["1\u00a0234,56", 1234.56],
    ["-0,38", -0.38],
    ["10,00", 10],
    ["1,000", 1000],
    ["1.000.000", 1000000],
    ["-12", -12],
    ["5", 5],
    ["", null],
  ])
    assert.equal(amountOf(s), v, s);
});

test("which way a report writes its dates", () => {
  assert.equal(dateIn("29/12/2026", "dmy"), "2026-12-29");
  assert.equal(dateIn("31/02/2026", "dmy"), "");
  assert.equal(dateOrder(["29/12/2026", "03/04/2026"], TODAY), "dmy");
  assert.equal(dateOrder(["12/29/2026", "03/04/2026"], TODAY), "mdy");
  assert.equal(dateOrder(["2026-12-29"], TODAY), "ymd");
  // one way they'd be in the future, or out of order
  assert.equal(dateOrder(["11/01/2027"], "2027-01-12"), "dmy");
  assert.equal(dateOrder(["05/01/2026", "07/01/2026", "02/02/2026"], TODAY), "dmy");
  assert.equal(dateOrder(["03/04/2026", "05/06/2026"], TODAY), null);
  assert.equal(dateOrder(["04/04/2026"], TODAY), "dmy");
  assert.equal(dateOrder(["soon"], TODAY), "");
});

test("a report's donations and refunds; nobody's name, address or transaction number is kept", async () => {
  const r = await read(
    report(
      row("26/12/2026", "Donation Payment", "EUR", "10,00", "-0,64", "9,36", "TXN-A", "My button's text"),
      row(
        "27/12/2026",
        "Donation Payment",
        "EUR",
        "5,00",
        "-0,50",
        "4,50",
        "TXN-B",
        "Example insert (Printables, k3f9ab)",
      ),
      row("27/12/2026", "Express Checkout Payment", "PLN", "-60,00", "0,00", "-60,00", "TXN-C", "A game"),
      row("28/12/2026", "Payment Refund", "EUR", "-5,00", "0,15", "-4,85", "TXN-D", "", "TXN-B"),
      row("28/12/2026", "Donation Payment", "EUR", "3,00", "0", "3,00", "TXN-E", "", "", "Pending"),
      row("29/12/2026", "Donation Payment", "EUR", "-2,00", "0", "-2,00", "TXN-F", "A cause I gave to"),
    ),
  );
  assert.deepEqual([r.donations.length, r.refunds.length, r.other, r.last], [2, 1, 3, "2026-12-29"]);
  assert.deepEqual(
    { ...r.donations[0], id: "" },
    { id: "", at: "2026-12-26", gross: 10, fee: 0.64, net: 9.36, currency: "EUR", text: "My button's text" },
  );
  assert.equal(r.refunds[0].of, r.donations[1].id);
  assert.doesNotMatch(JSON.stringify(r), /Kowalski|example\.com|TXN/);
});

test("tab-separated too; another file says which columns it hasn't; dates both ways are asked", async () => {
  const text = report(row("26/12/2026", "Donation Payment", "EUR", "10,00", "0", "10,00", "T1")).replaceAll(
    '","',
    '"\t"',
  );
  assert.equal((await read(text)).donations.length, 1);
  const other = await read("objectname,objectid\nA,1");
  assert.equal(other.error, "notReport");
  assert.ok(other.missing.includes("Gross"));
  const both = report(row("03/04/2026", "Donation Payment", "EUR", "1,00", "0", "1,00", "T2"));
  assert.deepEqual(await read(both), { ask: "03/04/2026" });
  assert.equal((await read(both, { order: "dmy" })).donations[0].at, "2026-04-03");
  assert.equal((await read(both, { order: "mdy" })).donations[0].at, "2026-03-04");
});

test("what a tip's text says is what the link wrote", () => {
  const model = { game: "Example (Big Box)", tipCode: "k3f9ab" };
  const link = tipLink("https://www.paypal.com/donate/?hosted_button_id=X", model, "makerworld");
  assert.deepEqual(readTipName(new URL(link).searchParams.get("item_name")), {
    name: "Example (Big Box) insert",
    site: "makerworld",
    code: "k3f9ab",
    test: false,
  });
  assert.equal(readTipName("Example insert (Printables, k3f9)").test, true);
  assert.equal(readTipName("Support my work (thanks)"), null);
  assert.equal(readTipName(undefined), null);
});

test("importing again adds nothing twice; a refund comes off its tip; test tips aren't counted", async () => {
  const b = book.emptyBook();
  const first = await read(
    report(
      row(
        "26/12/2026",
        "Donation Payment",
        "EUR",
        "10,00",
        "-1,00",
        "9,00",
        "A",
        "Example insert (Printables, k3f9ab)",
      ),
      row("27/12/2026", "Donation Payment", "EUR", "1,00", "-0,38", "0,62", "B", "Wingspan insert (Printables, k3f9)"),
      row("28/12/2026", "Donation Payment", "EUR", "4,00", "-0,50", "3,50", "C", "My button's text"),
    ),
  );
  assert.deepEqual(book.addReport(b, first), { added: 3, known: 0, refunds: 0 });
  assert.deepEqual(book.addReport(b, first), { added: 0, known: 3, refunds: 0 });
  assert.equal(b.readTo, "2026-12-28");
  const models = [{ id: "m", game: "New Name", tipCode: "k3f9ab" }];
  let rows = book.tipRows(b, models);
  assert.deepEqual(
    rows.map((r) => [r.name, r.model, r.site, r.test, r.net]),
    [
      ["", "", "", false, 3.5],
      ["Wingspan insert", "", "printables", true, 0.62],
      ["New Name", "m", "printables", false, 9],
    ],
  );
  assert.deepEqual(book.tipTotals(rows, "EUR", same), { count: 2, net: 12.5, fees: 1.5, average: 6.25 });
  const refund = await read(
    report(row("29/12/2026", "Payment Refund", "EUR", "-10,00", "0,50", "-9,50", "D", "", "A")),
  );
  assert.equal(book.addReport(b, refund).refunds, 1);
  assert.equal(book.addReport(b, refund).refunds, 0);
  rows = book.tipRows(b, models);
  assert.deepEqual([rows[2].net, rows[2].refunded], [-0.5, true]);
});

test("sales of offers and without one, together; the gain only where the cost is known", () => {
  const offers = [
    {
      id: "o1",
      type: "game",
      game: "A",
      price: { currency: "PLN" },
      sales: [{ id: "s1", at: "2026-02-01", amount: 200, paid: 250 }],
    },
    {
      id: "o2",
      type: "insert",
      game: "B",
      price: { currency: "PLN" },
      sales: [{ id: "s2", at: "2025-05-01", amount: 90, paid: null }],
    },
  ];
  const own = {
    x: { id: "x", at: "2026-03-01", what: "game", name: "C", count: 2, amount: 100, paid: 40, currency: "EUR" },
  };
  const rows = book.saleRows(offers, own, "PLN");
  assert.deepEqual(
    rows.map((r) => [r.name, r.offer, book.gainOf(r)]),
    [
      ["C", "", 60],
      ["A", "o1", -50],
      ["B", "o2", null],
    ],
  );
  const conv = (v, from) => (from === "EUR" ? v * 4 : v);
  assert.deepEqual(book.saleTotals(rows, "PLN", conv), { count: 4, sold: 690, paid: 410, gain: 190, unknown: 1 });
  assert.deepEqual(book.yearsOf(rows), ["2026", "2025"]);
  assert.equal(book.inYear(rows, "2025").length, 1);
  assert.deepEqual(
    book.overTime(rows, "", (r) => r.amount).map((x) => [x.key, x.value]),
    [
      ["2025", 90],
      ["2026", 300],
    ],
  );
  assert.deepEqual(
    book.overTime(book.inYear(rows, "2026"), "2026", (r) => r.amount).map((x) => x.key),
    ["2026-02", "2026-03"],
  );
});

test("copies sold together; 'that's all' ends the offer", () => {
  let n = 0;
  const id = () => `s${++n}`;
  const sale = { at: TODAY, amount: 50, paid: 10 };
  const three = { copies: 3, sales: [] };
  assert.equal(recordSales(three, { ...sale, count: 2 }, id).length, 2);
  assert.equal(copiesLeft(three), 1);
  // never more than there are
  assert.equal(recordSales(three, { ...sale, count: 5 }, id).length, 1);
  assert.equal(soldOut(three), true);
  assert.equal(new Set(three.sales.map((s) => s.id)).size, 3);
  const any = { copies: null };
  recordSales(any, { ...sale, count: 4 }, id);
  assert.equal(soldOut(any), false);
  recordSales(any, { ...sale, count: 1, close: true }, id);
  assert.deepEqual([any.copies, soldOut(any)], [5, true]);
});

test("the dates to ask PayPal for: a year each, from the last day read", () => {
  const first = book.reportRanges("", TODAY);
  assert.deepEqual(first.next, [{ from: "2025-12-30", to: TODAY }]);
  assert.equal(first.earlier.length, 6);
  assert.deepEqual(first.earlier[0], { from: "2024-12-30", to: "2025-12-29" });
  assert.equal(first.earlier.at(-1).from, "2019-12-30");
  assert.deepEqual(book.reportRanges("2026-12-20", TODAY).next, [{ from: "2026-12-20", to: TODAY }]);
  assert.deepEqual(book.reportRanges("2025-06-15", TODAY).next, [
    { from: "2025-06-15", to: "2026-06-14" },
    { from: "2026-06-15", to: TODAY },
  ]);
  assert.deepEqual(book.reportRanges(TODAY, TODAY).next, [{ from: TODAY, to: TODAY }]);
});

test("a game sold with some of its expansions: what went and what you kept", () => {
  const offer = {
    id: "o",
    type: "game",
    game: "Wingspan",
    copies: 1,
    items: [
      { id: "i1", kind: "game", name: "Wingspan" },
      { id: "i2", kind: "expansion", name: "European Expansion" },
      { id: "i3", kind: "expansion", name: "Oceania Expansion" },
    ],
  };
  recordSales(
    offer,
    { count: 1, at: "2026-05-01", amount: 200, paid: 150, went: [{ id: "i2", name: "European Expansion", qty: 1 }] },
    () => "s1",
  );
  const own = { id: "e1", at: "2026-04-01", what: "game", name: "Azul", parts: [{ id: "9", name: "Crystal Mosaic" }] };
  const rows = book.saleRows([offer], { e1: own }, "PLN");
  assert.deepEqual(rows[0].parts, ["European Expansion"]);
  assert.deepEqual(rows[0].kept, ["Oceania Expansion"]);
  assert.deepEqual(rows[1].parts, ["Crystal Mosaic"]);
  // a sale from before the counts: what was kept, by its id
  const old = { ...offer, sales: [{ id: "s1", at: "2026-05-01", amount: 200, paid: 150, without: ["i3"] }] };
  assert.deepEqual(book.saleRows([old], {}, "PLN")[0].parts, ["European Expansion"]);
  // one thing on its own has nothing going with it, but can be several pieces
  const coins = {
    id: "c",
    type: "accessories",
    game: "Wingspan",
    items: [{ id: "i1", kind: "upgrade", name: "Coins" }],
  };
  recordSales(
    coins,
    { count: 1, at: TODAY, amount: 30, paid: null, went: [{ id: "i1", name: "Coins", qty: 2 }] },
    () => "s1",
  );
  const row = book.saleRows([coins], {}, "PLN")[0];
  assert.deepEqual([row.parts, row.kept, row.count], [[], [], 2]);
});

test("a game's sale says whether its insert went: kept, sold, or – from before it was asked – sold", () => {
  const offer = {
    id: "o",
    type: "game",
    game: "Wingspan",
    items: [{ id: "i1", kind: "game", name: "Wingspan" }],
    inserts: [{ name: "Tray", model: "m1" }],
  };
  const row = (/** @type {any} */ went, /** @type {any} */ nameOf = undefined) =>
    book.saleRows(
      [{ ...offer, sales: [{ id: "s1", at: TODAY, amount: 90, paid: 80, went }] }],
      {},
      "PLN",
      undefined,
      nameOf,
    )[0];
  const insert = (/** @type {number} */ qty) => [{ id: "insert:m1", name: "Tray", qty }];
  assert.deepEqual([row(insert(1)).parts, row(insert(1)).kept], [["Tray"], []]);
  assert.deepEqual([row(insert(0)).parts, row(insert(0)).kept], [[], ["Tray"]]);
  assert.deepEqual([row([]).parts, row([]).kept], [["Tray"], []]);
  // My models turned off: as if there was none
  const off = row(insert(1), () => "");
  assert.deepEqual([off.parts, off.kept], [[], []]);
});

test("a sale of a game you no longer have: found, with the expansions that went, at what they cost", () => {
  const paid = (/** @type {number} */ price) => ({ price, currency: "PLN", date: "" });
  const exp = (/** @type {any} */ x) => ({ type: "expansion", baseIds: ["g"], inCollection: true, ...x });
  /** @type {any} */
  const db = {
    items: {
      g: { id: "g", name: "Azul", type: "game", status: { prevowned: true }, inCollection: true, paid: paid(100) },
      a: exp({ id: "a", name: "Azul: Mosaic", status: { prevowned: true }, paid: paid(40) }),
      b: exp({ id: "b", name: "Azul: Gone", status: {}, inCollection: false, paid: paid(30) }),
      c: exp({ id: "c", name: "Azul: Kept", status: { own: true }, paid: paid(20) }),
      w: exp({ id: "w", name: "Azul: Wished", status: { wishlist: true } }),
      x: exp({ id: "x", name: "Azul: Never", status: {}, inCollection: false }),
    },
    extras: {},
    bundles: { k: { id: "k", baseId: "g", items: [], paid: paid(5) } },
  };
  assert.deepEqual(
    Object.values(db.items).map((it) => ownership(db, it)),
    ["had", "had", "gone", "own", "", ""],
  );
  const parts = partsOfGame(db, "g");
  assert.deepEqual(
    parts.map((p) => [p.id, p.on]),
    [
      ["a", true],
      ["b", true],
      ["c", false],
    ],
  );
  const went = ["g", ...parts.filter((p) => p.on).map((p) => p.id)].map((ref) => ({ ref, qty: 1 }));
  assert.equal(itemsCost(db, went, "PLN", { PLN: 1 }), 175);
  // still yours: only what you own goes with it
  db.items.g.status = { own: true };
  assert.deepEqual(
    partsOfGame(db, "g").map((p) => p.id),
    ["c"],
  );
});

test("suggestions for a sale: what you had and no sale says where it went, first", () => {
  const it = (/** @type {string} */ id, /** @type {string} */ name, /** @type {string} */ how, modified = "") => ({
    id,
    name,
    how,
    copies: [{ modified }],
  });
  const found = [
    it("1", "Azul", "own"),
    it("2", "Brass", "had", "2026-01-01 10:00:00"),
    it("3", "Catan", "had"),
    it("4", "Dominion", "gone"),
    it("5", "Everdell", "had", "2026-05-01 10:00:00"),
    it("6", "Fresco", "had"),
    it("7", "Azul Mini", "had"),
  ];
  const offers = [
    { type: "game", items: [{ id: "i", kind: "game", name: "Catan", ref: "3" }], sales: [{ id: "s", at: TODAY }] },
    { type: "game", items: [{ id: "i", kind: "game", name: "Everdell", ref: "5" }], sales: [] },
  ];
  // an offer not sold yet doesn't count; a game that went with another does
  const sold = soldRefs(offers, { e1: { ref: "9", parts: [{ id: "6", name: "Fresco" }] } });
  assert.deepEqual([...sold].sort(), ["3", "6", "9"]);
  const ids = (/** @type {any[]} */ xs) => xs.map((x) => x.id);
  assert.deepEqual(ids(unsoldFirst(found, sold, "")), ["5", "2", "7", "4", "1", "3", "6"]);
  // a name typed in full stays on top
  assert.deepEqual(ids(unsoldFirst([found[0], found[6]], sold, "az")), ["7", "1"]);
  assert.deepEqual(ids(unsoldFirst([found[0], found[6]], sold, "Azul")), ["1", "7"]);
});

test("how a thing you had was sold: its sales and its expansions', what went with another, none", () => {
  const same = (/** @type {number} */ v) => v;
  const sale = (/** @type {string} */ id, /** @type {any} */ x) => ({
    id,
    at: "2026-05-01",
    what: "game",
    name: id,
    ...x,
  });
  const rows = book.saleRows(
    [],
    {
      a: sale("a", { ref: "1", name: "Azul", amount: 100, paid: 130, parts: [{ id: "x", name: "Coins", qty: 1 }] }),
      b: sale("b", { ref: "2", at: "2026-06-01", what: "expansion", amount: 50, paid: 10 }),
      c: sale("c", { ref: "3", amount: 70, paid: null }),
    },
    "PLN",
  );
  const of = (/** @type {string} */ id, /** @type {string[]} */ kids = []) => book.saleOf(rows, id, kids, "PLN", same);
  assert.deepEqual(of("1"), { how: "lost", at: "2026-05-01", sold: 100, gain: -30, name: "" });
  // its expansion sold on its own counts in its row
  assert.deepEqual(of("1", ["2"]), { how: "gained", at: "2026-06-01", sold: 150, gain: 10, name: "" });
  assert.deepEqual([of("3").how, of("3").sold, of("3").gain], ["unknown", 70, null]);
  assert.deepEqual([of("1", ["3"]).how, of("1", ["3"]).sold], ["unknown", 170]);
  assert.deepEqual([of("x").how, of("x").name], ["with", "Azul"]);
  // only its expansion was sold: the game has no sale
  assert.equal(of("9", ["2"]).how, "none");
});
