// A game's family (extension/features/games/family.js): a standalone game put under another counts with it, and an
// expansion BGG lists for several of your games counts under one of them only.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parentOf,
  standalonesOf,
  isUnder,
  canPutUnder,
  homeOf,
  otherBases,
  countedExpansions,
  needsNoSleeves,
} from "../extension/features/games/family.js";
import { gameCost } from "../extension/features/games/costs.js";
import { indexed } from "../extension/features/games/lookup.js";
import { collectionCounts } from "../extension/features/stats/collection.js";

const paid = (price) => ({ price, currency: "PLN", date: "2026-01-10" });
const game = (id, name, year, more = {}) => ({
  id,
  name,
  type: "game",
  year,
  status: { own: true },
  inCollection: true,
  paid: paid(100),
  ...more,
});
const exp = (id, name, baseIds, more = {}) => ({
  id,
  name,
  type: "expansion",
  status: { own: true },
  inCollection: true,
  baseIds,
  paid: paid(10),
  ...more,
});

const db = () => ({
  items: {
    base: game("base", "Bone Quest", 2017),
    under: game("under", "Bone Quest: Undersea", 2018),
    broken: game("broken", "Bone Quest: Unbroken", 2020),
    shared: exp("shared", "Bone Quest: Splice", ["base", "under", "broken"]),
    baseOnly: exp("baseOnly", "Bone Quest: Gear", ["base"]),
    underOnly: exp("underOnly", "Bone Quest: Deep Pack", ["under"]),
  },
  extras: {},
  bundles: {},
  orders: {},
});
const total = (d, id, opts = {}) => gameCost(d, d.items[id], "PLN", { PLN: 1 }, null, null, opts).total;

test("a shared expansion counts once, under the oldest of its games, while no game is put under another", () => {
  const d = db();
  assert.equal(homeOf(d, d.items.shared), "base");
  assert.deepEqual(
    otherBases(d, d.items.shared, "base").map((g) => g.id),
    ["under", "broken"],
  );
  assert.equal(total(d, "base"), 100 + 10 + 10, "base game, the shared and its own expansion");
  assert.equal(total(d, "under"), 100 + 10, "Undersea and its own expansion, not the shared one again");
  assert.equal(total(d, "broken"), 100);
  // one of the games isn't counted here (another tab): the shared expansion goes to one that is
  const here = (g) => g.id !== "base";
  assert.equal(homeOf(d, d.items.shared, here), "under");
});

test("a standalone put under its base game: its row is the base game's, its price and expansions in its total", () => {
  const d = db();
  d.items.under.myBaseId = "base";
  assert.equal(parentOf(d, d.items.under)?.id, "base");
  assert.ok(isUnder(d, d.items.under));
  assert.deepEqual(
    standalonesOf(d, "base").map((g) => g.id),
    ["under"],
  );
  assert.deepEqual(
    indexed(d, () => standalonesOf(d, "base").map((g) => g.id)),
    ["under"],
    "the same with the draw's index",
  );
  assert.deepEqual(
    countedExpansions(d, "base").map((e) => e.id),
    ["shared", "baseOnly"],
  );
  assert.deepEqual(
    countedExpansions(d, "under").map((e) => e.id),
    ["underOnly"],
    "an expansion only for Undersea stays Undersea's (shown under it)",
  );
  const c = gameCost(d, d.items.base, "PLN", { PLN: 1 });
  assert.equal(c.total, 100 + 10 + 10 + 100 + 10);
  assert.deepEqual(
    c.parts.map((p) => p.kind),
    ["game", "expansion", "expansion", "standalone", "expansion"],
  );
  // not counted here (another tab): Undersea has its own row there and the base game's total leaves it out
  const here = (g) => g.id !== "under";
  assert.ok(!isUnder(d, d.items.under, (g) => g.id !== "base"));
  assert.equal(total(d, "base", { here }), 100 + 10 + 10);
});

test("one level only: a game under another, or with one under it, can't be put under one", () => {
  const d = db();
  d.items.under.myBaseId = "base";
  assert.ok(!canPutUnder(d, d.items.base), "it has a game under it");
  assert.ok(!canPutUnder(d, d.items.under), "it's under one");
  assert.ok(canPutUnder(d, d.items.broken));
  d.items.base.myBaseId = "broken";
  assert.equal(parentOf(d, d.items.under), null, "a parent under another game isn't one: Undersea has its own row");
  assert.equal(parentOf(d, d.items.base)?.id, "broken");
  d.items.broken.myBaseId = "broken";
  assert.equal(parentOf(d, d.items.broken), null, "not under itself");
});

test("Stats: a standalone put under an owned game counts as its expansion, not as a game", () => {
  const d = db();
  assert.equal(collectionCounts(d).games, 3);
  d.items.under.myBaseId = "base";
  d.items.broken.myBaseId = "base";
  const c = collectionCounts(d);
  assert.equal(c.games, 1);
  assert.equal(c.expansions, 5);
});

test("a game that needs no sleeves: its expansions and the games put under it need none either", () => {
  const db = {
    items: {
      1: { id: "1", type: "game", inCollection: true, noSleeves: true },
      2: { id: "2", type: "game", inCollection: true, myBaseId: "1" },
      3: { id: "3", type: "expansion", inCollection: true, baseIds: ["1"] },
      4: { id: "4", type: "expansion", inCollection: true, baseIds: ["2"] },
      5: { id: "5", type: "game", inCollection: true },
      6: { id: "6", type: "expansion", inCollection: true, baseIds: ["5"], noSleeves: true },
    },
  };
  const none = Object.values(db.items).filter((it) => needsNoSleeves(db, it));
  assert.deepEqual(
    none.map((it) => it.id),
    ["1", "2", "3", "4", "6"],
  );
});
