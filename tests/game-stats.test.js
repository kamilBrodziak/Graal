// Stats page (extension/features/stats): spending, cost per play, plays and the collection in numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tally, perYear, perMonth } from "../extension/features/stats/tally.js";
import { purchases, spendTotals, byShop, byKind, byCurrency } from "../extension/features/stats/spending.js";
import { valueTotals, valueRanking, toTarget, unplayed } from "../extension/features/stats/value.js";
import {
  playTotals,
  countsByGame,
  hIndex,
  dusty,
  byPlayers,
  winsByPlayers,
  byWeekday,
  newPerYear,
  lengthVsBgg,
} from "../extension/features/stats/play-figures.js";
import {
  collectionCounts,
  playerFit,
  byWeight,
  ratingsVsBgg,
  topOf,
  byPlayTime,
  bggRanks,
  insertCoverage,
} from "../extension/features/stats/collection.js";

const NOW = new Date(2026, 11, 13);
// 1 EUR = 4 PLN; exact when dated
const conv = (a, from, to, date) => ({ value: from === to ? a : from === "EUR" ? a * 4 : a / 4, exact: !!date });

test("tally sums per key, several keys per item, largest first", () => {
  const rows = tally([{ k: ["a", "b"] }, { k: "a" }, { k: null }], (x) => x.k);
  assert.deepEqual(rows, [
    { key: "a", value: 2, count: 2 },
    { key: "b", value: 1, count: 1 },
  ]);
});

test("perYear fills the years between, up to now; perMonth gives the last 12 months", () => {
  const list = [{ d: "2023-05-01", v: 2 }, { d: "2025-01-02", v: 3 }, { d: "" }];
  assert.deepEqual(
    perYear(
      list,
      (x) => x.d,
      (x) => x.v || 0,
      NOW,
    ),
    [
      { key: "2023", value: 2 },
      { key: "2024", value: 0 },
      { key: "2025", value: 3 },
      { key: "2026", value: 0 },
    ],
  );
  const months = perMonth(
    [{ d: "2026-12-01" }, { d: "2026-01-31" }, { d: "2025-12-31" }],
    (x) => x.d,
    () => 1,
    NOW,
  );
  assert.equal(months.length, 12);
  assert.deepEqual(months[0], { key: "2026-01", value: 1 });
  assert.deepEqual(months[11], { key: "2026-12", value: 1 });
});

const shopDb = () => ({
  items: {
    1: {
      id: "1",
      name: "Alpha",
      type: "game",
      status: { own: true },
      paid: { price: 100, currency: "PLN", date: "2025-03-01" },
    },
    2: {
      id: "2",
      name: "Alpha: More",
      type: "expansion",
      status: { own: true },
      paid: { price: 10, currency: "EUR", date: "2026-02-01", discount: { value: 10, kind: "%" } },
    },
    3: { id: "3", name: "Beta", type: "game", status: { own: true } },
  },
  extras: {
    x1: { id: "x1", name: "Coins", kind: "upgrade", baseId: "1", paid: { price: 20, currency: "PLN", date: "" } },
  },
  bundles: {},
  orders: {
    o1: {
      id: "o1",
      shop: "shop.example",
      date: "2025-03-01",
      currency: "PLN",
      shipping: 15,
      items: [{ kind: "bgg", id: "1" }],
    },
  },
});

test("purchases: each price converted, its discount and the order's shipping share, by shop, kind and currency", () => {
  const list = purchases(shopDb(), "PLN", conv);
  assert.equal(list.length, 3);
  const exp = list.find((p) => p.id === "2");
  assert.equal(exp.price, 36);
  assert.equal(exp.discount, 4);
  assert.equal(exp.what, "expansion");
  const game = list.find((p) => p.id === "1");
  assert.equal(game.amount, 115);
  assert.equal(game.shop, "shop.example");
  const t = spendTotals(list);
  assert.equal(t.total, 171);
  assert.equal(t.shipping, 15);
  assert.equal(t.exact, false); // the upgrade has no date
  assert.deepEqual(
    byShop(list).map((r) => [r.key, r.value]),
    [
      ["shop.example", 115],
      ["", 56],
    ],
  );
  assert.deepEqual(
    byKind(list).map((r) => r.key),
    ["game", "expansion", "upgrade"],
  );
  const eur = byCurrency(list).find((r) => r.key === "EUR");
  assert.equal(eur.original, 9);
  assert.equal(eur.value, 36);
});

const g = (id, cost, plays, minutes = 0) => ({ item: { id, name: id }, cost, plays, minutes });

test("cost per play and per hour over the played, priced games", () => {
  const v = valueTotals([g("a", 100, 10, 600), g("b", 50, 5), g("c", 80, 0), g("d", 0, 7)]);
  assert.equal(v.games, 2);
  assert.equal(v.perPlay, 10);
  assert.equal(v.hours, 10);
  assert.equal(v.perHour, 10);
});

test("value ranking, plays to a target and the unplayed shelf", () => {
  const games = [g("a", 100, 10), g("b", 90, 1), g("c", 80, 0), g("d", 0, 3)];
  assert.deepEqual(
    valueRanking(games).map((x) => x.item.id),
    ["a", "b"],
  );
  const t = toTarget(games, 20);
  assert.deepEqual(
    t.map((x) => [x.item.id, x.needed]),
    [
      ["b", 4],
      ["c", 4],
    ],
  );
  assert.deepEqual(toTarget(games, 0), []);
  const u = unplayed(games);
  assert.equal(u.count, 1);
  assert.equal(u.cost, 80);
});

const play = (id, gameId, date, more = {}) => ({
  id,
  gameId,
  date,
  quantity: 1,
  length: 0,
  players: 0,
  won: null,
  ...more,
});

test("play totals, h-index, player counts, wins, weekdays and new games per year", () => {
  const plays = [
    play("1", "a", "2025-06-02", { players: 2, won: true, length: 60, location: "Home" }),
    play("2", "a", "2026-03-04", { players: 2, won: false, quantity: 2 }),
    play("3", "b", "2026-03-04", { players: 4 }),
    play("4", "c", "2026-12-07"),
  ];
  const t = playTotals(plays, NOW);
  assert.equal(t.count, 5);
  assert.equal(t.days, 3);
  assert.equal(t.games, 3);
  assert.equal(t.won, 1);
  assert.equal(t.withYou, 2);
  assert.equal(t.thisYear, 4);
  assert.equal(t.newThisYear, 2);
  const counts = countsByGame(plays);
  assert.equal(counts.get("a"), 3);
  assert.equal(hIndex(counts).h, 1);
  assert.equal(
    hIndex(
      new Map([
        ["x", 3],
        ["y", 3],
        ["z", 2],
      ]),
    ).h,
    2,
  );
  assert.deepEqual(
    byPlayers(plays).map((r) => [r.key, r.value]),
    [
      ["2", 3],
      ["4", 1],
    ],
  );
  assert.deepEqual(winsByPlayers(plays), [{ key: "2", won: 1, of: 2 }]);
  // 2025-06-02 and 2026-12-07 are Mondays, 2026-03-04 a Wednesday
  assert.deepEqual(
    byWeekday(plays).map((d) => d.value),
    [2, 0, 3, 0, 0, 0, 0],
  );
  assert.deepEqual(newPerYear(plays), [
    { key: "2025", value: 1 },
    { key: "2026", value: 2 },
  ]);
});

test("dusty games: owned, played over a year ago; length against BGG's", () => {
  const db = {
    items: {
      a: { id: "a", type: "game", status: { own: true }, lastPlayed: "2024-01-01", minPlayTime: 30, maxPlayTime: 60 },
      b: { id: "b", type: "game", status: { own: true }, lastPlayed: "2026-11-01" },
      c: { id: "c", type: "game", status: { prevowned: true }, lastPlayed: "2020-01-01" },
    },
  };
  assert.deepEqual(
    dusty(db, NOW).map((x) => x.item.id),
    ["a"],
  );
  const l = lengthVsBgg(db, [
    play("1", "a", "2025-01-01", { length: 90 }),
    play("2", "b", "2025-01-01", { length: 30 }),
  ]);
  assert.equal(l.games.length, 1);
  assert.equal(l.games[0].ratio, 2);
  assert.equal(l.mine, 90);
  assert.equal(l.bgg, 45);
});

const item = (id, more) => ({ id, name: id, type: "game", status: { own: true }, ...more });

test("collection counts, player fit, weight, ratings, makeup, playing time, ranks and inserts", () => {
  const db = {
    items: {
      a: item("a", {
        numplays: 3,
        polls: { best: ["2"], recommended: ["2", "3"] },
        ratings: { weight: 2.2, average: 7.5, rank: 50 },
        rating: 9,
        categories: ["Economic"],
        minPlayTime: 60,
        maxPlayTime: 90,
      }),
      b: item("b", {
        polls: { best: ["8+"], recommended: [] },
        ratings: { weight: 4.8, rank: 700 },
        categories: ["Economic", "War"],
      }),
      e: { id: "e", type: "expansion", status: { own: true } },
      w: { id: "w", type: "game", status: { wishlist: true } },
      p: { id: "p", type: "game", status: { prevowned: true } },
    },
    extras: { x: { id: "x" } },
  };
  const c = collectionCounts(db);
  assert.deepEqual(c, { games: 2, expansions: 1, extras: 1, preordered: 0, prevowned: 1, wishlist: 1, played: 1 });
  const games = [db.items.a, db.items.b];
  const fit = playerFit(games, [{ key: "2", value: 5 }]);
  assert.deepEqual(fit[1], { n: 2, best: 1, recommended: 1, plays: 5 });
  assert.equal(fit[7].best, 1);
  const w = byWeight(games, new Map([["a", 3]]));
  assert.deepEqual(w[2], { from: 2, to: 2.5, games: 1, plays: 3 });
  assert.equal(w[6].games, 1);
  const r = ratingsVsBgg(games);
  assert.equal(r.games.length, 1);
  assert.equal(r.games[0].diff, 1.5);
  assert.deepEqual(topOf(games, "categories")[0], { key: "Economic", value: 2, count: 2 });
  assert.equal(byPlayTime(games).find((x) => x.upTo === 90).value, 1);
  const ranks = bggRanks(games);
  assert.deepEqual([ranks.top100, ranks.top500, ranks.top1000], [1, 1, 2]);
  const ins = insertCoverage(games, (x) => x.id === "b", new Map([["a", 3]]));
  assert.equal(ins.with, 1);
  assert.deepEqual(
    ins.missing.map((x) => [x.item.id, x.plays]),
    [["a", 3]],
  );
});
