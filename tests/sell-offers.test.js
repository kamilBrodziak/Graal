import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newOffer,
  offerSleeves,
  insertsFor,
  parseAmount,
  money,
  offerFor,
  upgradeOffer,
  offersList,
  offerState,
  aboutGame,
} from "../extension/features/sell/offers.js";
import { renderOffer, defaultSellTemplate } from "../extension/features/sell/template.js";

const db = () => ({
  items: {
    1: {
      id: "1",
      type: "game",
      name: "Example Game",
      inCollection: true,
      status: { own: true },
      minPlayers: 1,
      maxPlayers: 4,
      minPlayTime: 60,
      maxPlayTime: 90,
      minAge: 12,
      blurb: "Build a city.",
      year: 2021,
      publishers: ["Ex Pub"],
      sleeves: [{ productId: "s1", count: 100 }],
    },
    2: {
      id: "2",
      type: "expansion",
      name: "Example Game: Big Box",
      inCollection: true,
      baseIds: ["1"],
      status: { own: true },
      sleeves: [{ productId: "s1", count: 20 }],
    },
    4: {
      id: "4",
      type: "expansion",
      name: "Example Game: Preordered",
      inCollection: true,
      baseIds: ["1"],
      status: { preordered: true },
    },
    3: { id: "3", type: "expansion", name: "Example Game: Not Mine", inCollection: false, baseIds: ["1"], status: {} },
  },
  extras: {
    x1: { id: "x1", baseId: "1", name: "Metal coins", kind: "upgrade" },
    x2: { id: "x2", baseId: "1", name: "Fan-made Scenario", kind: "expansion" },
  },
  orders: {},
});
const SLEEVES = [{ id: "s1", brand: "Sloyca", name: "Standard CCG", size: "63.5x88", microns: 70, perPack: 100 }];
const MODELS = [
  {
    id: "m1",
    game: "example game",
    title: "Example Game Insert",
    published: { printables: { url: "https://p/1" } },
    expansions: { "Big Box": true, Preordered: false },
    vars: { sleeves: "designed for 70 micron sleeves" },
    i18n: { pl: { vars: { sleeves: "na koszulki 70 mikronów" } } },
  },
];

test("a new offer starts from your collection: the game, its expansions you have, upgrades, sleeves, your insert, facts", () => {
  const o = newOffer(
    db(),
    { bggId: "1", name: "Example Game" },
    { id: "o1", models: MODELS, sleeves: SLEEVES, now: "2026-12-10" },
  );
  assert.deepEqual(
    o.items.map((x) => [x.kind, x.name]),
    [
      ["game", "Example Game"],
      ["expansion", "Big Box"],
      ["expansion", "Fan-made Scenario"],
      ["upgrade", "Metal coins"],
    ],
  );
  assert.deepEqual(o.sleeves, [{ count: "120", brand: "Sloyca", size: "63.5 × 88 mm", microns: "70" }]);
  assert.deepEqual(o.inserts, [
    {
      name: "Example Game Insert",
      material: "",
      url: "https://p/1",
      model: "m1",
      fits: ["Big Box"],
      allIn: false,
      sleeves: "designed for 70 micron sleeves",
      i18n: { pl: { sleeves: "na koszulki 70 mikronów" } },
    },
  ]);
  assert.deepEqual([o.copies, o.toOrder, o.sales], [1, false, []]);
  assert.deepEqual(o.about, {
    blurb: "Build a city.",
    players: "1–4",
    playtime: "60–90",
    age: "12",
    year: "2021",
    publisher: "Ex Pub",
    bggUrl: "https://boardgamegeek.com/boardgame/1",
  });
  assert.equal(o.setOnly, true);
  assert.deepEqual(o.price, { amount: null, sum: null, currency: "PLN", negotiable: true });
  // the sell template renders it as it is
  const r = renderOffer({ ...o, price: { total: "250 zł" } }, defaultSellTemplate(), {
    id: "olx",
    name: "OLX",
    format: "text",
    langs: ["en"],
    fields: {},
  });
  assert.match(r.text, /Big Box/);
  assert.match(r.text, /Holds: Example Game, Big Box/);
  assert.match(r.text, /Sleeves: designed for 70 micron sleeves/);
  assert.match(r.title, /Example Game/);
});

test("an expansion offer: the expansion picked (BGG's or your own), its base game as the game, its sleeves", () => {
  const e = newOffer(
    db(),
    { bggId: "2", name: "Example Game: Big Box" },
    { id: "e", type: "expansion", sleeves: SLEEVES },
  );
  assert.deepEqual(
    [e.type, e.game, e.bggId, e.items.map((x) => [x.kind, x.name, x.ref])],
    ["expansion", "Example Game", "1", [["expansion", "Big Box", "2"]]],
  );
  assert.deepEqual([e.sleeves.map((s) => s.count), e.inserts, e.about.players], [["20"], [], "1–4"]);
  const own = newOffer(db(), { bggId: "x2", name: "Fan-made Scenario" }, { id: "f", type: "expansion" });
  assert.deepEqual([own.game, own.items[0].name, own.items[0].ref], ["Example Game", "Fan-made Scenario", "x2"]);
  const r = renderOffer({ ...e, price: { total: "90 zł" } }, defaultSellTemplate(), {
    id: "olx",
    format: "text",
    langs: ["en"],
    fields: {},
  });
  assert.equal(r.title, "Big Box – expansion to Example Game");
  assert.match(r.text, /you need the base game, Example Game/);
  assert.doesNotMatch(r.text, /Holds:/);
});

test("an accessories offer has only the upgrades; an insert offer only the insert; a game not in bgg.json by its name", () => {
  const acc = newOffer(db(), { bggId: "1", name: "Example Game" }, { id: "a", type: "accessories", models: MODELS });
  assert.deepEqual(
    acc.items.map((x) => x.kind),
    ["upgrade"],
  );
  assert.deepEqual([acc.inserts, acc.sleeves], [[], []]);
  const ins = newOffer(db(), { name: "Example Game" }, { id: "i", type: "insert", models: MODELS });
  assert.deepEqual([ins.items, ins.inserts.length, ins.bggId, ins.copies], [[], 1, "1", null]);
  const unknown = newOffer(db(), { name: "Other Game" }, { id: "u" });
  assert.deepEqual(
    [unknown.game, unknown.items, unknown.about],
    ["Other Game", [{ kind: "game", name: "Other Game", ref: undefined, id: "i1" }], {}],
  );
});

test("sleeves and inserts: unknown products left out; inserts matched by BGG id or name", () => {
  assert.deepEqual(offerSleeves([{ sleeves: [{ productId: "nope", count: 5 }] }], SLEEVES), []);
  assert.equal(insertsFor([{ id: "m", bggId: "1", game: "Renamed" }], { id: "1", name: "Example Game" }).length, 1);
  assert.deepEqual(aboutGame(null), {});
});

test("the offers list: for sale first (newest first), then sold out (latest sale first); an offer's state", () => {
  const offers = {
    a: { id: "a", createdAt: "2026-12-01" },
    b: { id: "b", createdAt: "2026-12-05", listings: { olx: { url: "u" } } },
    c: { id: "c", createdAt: "2026-11-01", sales: [{ at: "2026-12-02" }] },
    d: { id: "d", createdAt: "2026-11-02", sales: [{ at: "2026-12-08" }] },
    // three copies, one sold; unlimited, two sold: both still for sale
    e: { id: "e", createdAt: "2026-11-03", copies: 3, sales: [{ at: "2026-12-09" }] },
    f: { id: "f", createdAt: "2026-11-04", copies: null, sales: [{ at: "2026-12-09" }, { at: "2026-12-10" }] },
  };
  assert.deepEqual(
    offersList(offers).map((o) => o.id),
    ["b", "a", "f", "e", "d", "c"],
  );
  assert.deepEqual(
    offersList(offers, "sold").map((o) => o.id),
    ["d", "c"],
  );
  assert.deepEqual(offerState(offers.b), { sold: false, listed: 1, draft: false, sales: 0, left: 1 });
  assert.deepEqual(offerState(offers.a), { sold: false, listed: 0, draft: true, sales: 0, left: 1 });
  assert.deepEqual(offerState(offers.e), { sold: false, listed: 0, draft: false, sales: 1, left: 2 });
  assert.deepEqual(offerState(offers.f), { sold: false, listed: 0, draft: false, sales: 2, left: null });
  assert.deepEqual(offerState(offers.c), { sold: true, listed: 0, draft: false, sales: 1, left: 0 });
});

test("availability: copies left, unlimited, made to order – a section the template words per case", () => {
  const portal = { id: "olx", format: "text", langs: ["en"], fields: {} };
  const text = (o) =>
    renderOffer({ type: "insert", game: "G", price: { total: "60 zł" }, ...o }, defaultSellTemplate(), portal).text;
  assert.doesNotMatch(text({}), /AVAILABILITY/);
  assert.match(text({ copies: 3, sales: [{ at: "2026-12-01" }] }), /2 available/);
  assert.match(text({ copies: null }), /more on request/);
  assert.match(text({ copies: null, toOrder: true, days: 5 }), /ready to ship in 5 days/);
  assert.match(text({ toOrder: true }), /Made to order\./);
});

const spaces = (x) => (typeof x === "string" ? x.replace(/\s/g, " ") : x);

test("prices: typed text to a number; a number worded in a portal's language and currency", () => {
  assert.deepEqual(["1 299,50 zł", "250 zł", "1,299.50", "€59", "", null, "abc"].map(parseAmount), [
    1299.5,
    250,
    1299.5,
    59,
    null,
    null,
    null,
  ]);
  assert.equal(spaces(money(250, "PLN", "pl")), "250 zł");
  assert.equal(money(59.5, "EUR", "en"), "€59.50");
});

test("an offer as a portal gets it: prices worded there, converted (rounded) when the portal takes another currency", () => {
  const offer = {
    items: [{ kind: "upgrade", name: "Coins", price: 60 }],
    price: { amount: 250, sum: 300, currency: "PLN", negotiable: true },
    sales: [{ at: "2026-12-01", amount: 240 }],
  };
  const pl = offerFor(offer, { currency: "PLN", lang: "pl" });
  assert.deepEqual([pl.price.total, pl.items[0].price, pl.converted].map(spaces), ["250 zł", "60 zł", null]);
  const eur = offerFor(offer, { currency: "EUR", lang: "en", convert: (a) => a / 4.25 });
  assert.deepEqual([eur.price.total, eur.price.sum, eur.converted], ["€59", "€71", { from: "PLN", to: "EUR" }]);
  assert.equal(spaces(pl.sales[0].price), "240 zł");
  assert.equal(offer.price.total, undefined, "the offer itself isn't changed");
  const portal = { id: "olx", name: "OLX", format: "text", langs: ["pl"], fields: {} };
  assert.match(spaces(renderOffer(pl, defaultSellTemplate(), portal, { lang: "pl" }).text), /250 zł/);
});

test("an offer saved with text prices gets numbers in your currency, a sold one its sale; then it isn't changed", () => {
  const old = {
    price: { total: "250 zł", sum: "", negotiable: false },
    items: [{ price: "60 zł" }],
    sold: { at: "2026-12-01", price: "240 zł" },
  };
  assert.equal(upgradeOffer(old, "PLN"), true);
  assert.deepEqual(old.price, { amount: 250, sum: null, currency: "PLN", negotiable: false });
  assert.deepEqual(
    [old.items[0].price, old.sales, "sold" in old],
    [60, [{ id: "s1", at: "2026-12-01", amount: 240, paid: null }], false],
  );
  assert.equal(upgradeOffer(old, "PLN"), false);
  const open = { price: { amount: 10 }, sold: null };
  assert.equal(upgradeOffer(open, "PLN"), true);
  assert.deepEqual(open.sales, []);
});

test("an offer's names in each language the portal gets: the game's and the items' (inLang)", async () => {
  const { localNames } = await import("../extension/features/sell/offers.js");
  const offer = {
    game: "Example Game",
    items: [
      { kind: "game", name: "Example Game" },
      { kind: "expansion", name: "Big Box" },
    ],
    price: { total: "250 zł" },
  };
  const names = { pl: [{ "Example Game": "Przykładowa Gra" }, { "Big Box": "Duże Pudło" }] };
  const ctx = {
    inLang: (l, o) => {
      const [games, items] = names[l] || [{}, {}];
      return { offer: localNames(o, games, items), ctx: { gameNames: games } };
    },
  };
  const portal = { id: "olx", name: "OLX", format: "text", langs: ["pl", "en"], fields: {} };
  const r = renderOffer(offer, defaultSellTemplate(), portal, { ctx });
  const [pl, en] = r.blocks.map((b) => JSON.stringify(b.blocks));
  assert.match(pl, /Przykładowa Gra/);
  assert.match(pl, /Duże Pudło/);
  assert.match(en, /Big Box/);
  assert.doesNotMatch(en, /Duże Pudło/);
  assert.match(r.title, /Przykładowa Gra/);
});

test("a suggested price: a share of what you paid, rounded; what sold offers brought", async () => {
  const { suggestPrice } = await import("../extension/features/sell/offers.js");
  const { saleRows, saleTotals } = await import("../extension/features/earnings/book.js");
  assert.deepEqual(
    [suggestPrice(200, 60), suggestPrice(2344, 60), suggestPrice(0, 60), suggestPrice(null, 60), suggestPrice(3, 60)],
    [120, 1410, null, null, 5],
  );
  const offers = [
    { price: { currency: "PLN" }, sales: [{ at: "2026-12-01", amount: 250, paid: 300 }] },
    { price: { currency: "EUR" }, sales: [{ at: "2026-12-02", amount: 10, paid: null }] },
    { price: { currency: "PLN" }, sales: [] },
    // an insert sold twice, still for sale
    { price: { currency: "PLN" }, copies: null, sales: [{ amount: 60 }, { amount: 60 }] },
  ];
  const conv = (a, f) => (f === "EUR" ? a * 4 : a);
  assert.deepEqual(saleTotals(saleRows(offers, {}, "PLN"), "PLN", conv), {
    count: 4,
    sold: 410,
    paid: 300,
    gain: -50,
    unknown: 3,
  });
});

test("an offer's inserts' filament: their models' grams at the price of what each was printed with", async () => {
  const { insertFilament } = await import("../extension/features/sell/offers.js");
  const models = [
    { id: "m1", stats: { filament: 180 } },
    { id: "m2", stats: {} },
    { id: "m3", stats: { filament: 100 }, filaments: [{ id: "f1" }] },
  ];
  const settings = { filamentPerKg: 100, filaments: [{ id: "f1", price: 50 }] };
  assert.equal(
    insertFilament({ inserts: [{ model: "m1" }, { model: "m2" }, { name: "typed" }] }, models, settings),
    18,
  );
  assert.equal(insertFilament({ inserts: [{ model: "m1" }, { model: "m3" }] }, models, settings), 23);
  assert.equal(insertFilament({}, models, settings), 0);
});

test("an upgrade picked: an accessories offer of it alone; an insert model picked: an insert offer of it", () => {
  const acc = newOffer(db(), { bggId: "x1", name: "Metal coins" }, { id: "a", type: "accessories" });
  assert.deepEqual(
    [acc.game, acc.bggId, acc.items.map((x) => [x.kind, x.name, x.ref])],
    ["Example Game", "1", [["upgrade", "Metal coins", "x1"]]],
  );
  const other = { id: "m2", game: "Example Game", title: "Card holders", expansions: {} };
  const ins = newOffer(
    db(),
    { name: "Card holders", model: "m2" },
    { id: "i", type: "insert", models: [...MODELS, other] },
  );
  assert.deepEqual(
    [ins.game, ins.bggId, ins.inserts.map((x) => x.model), ins.items],
    ["Example Game", "1", ["m2"], []],
  );
});
