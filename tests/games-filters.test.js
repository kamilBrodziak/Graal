// The Games page's filters (core/filters.js, features/games/filters.js): ranges, choices and presets, player counts,
// which rows pass. Saved sets and the other pages' filters: filters.test.js.
import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyFilter,
  emptyFilters,
  isChosen,
  isOn,
  matcher,
  monthsBefore,
  problemOf,
  resolved,
  withChoice,
} from "../extension/core/filters.js";
import { FILTERS, GROUPS, TESTS, fitsPlayers, valuesOf } from "../extension/features/games/filters.js";

const NOW = { today: "2026-08-31", average: 123.456 };
const row = (over = {}) => ({
  item: {},
  statuses: ["own"],
  insert: false,
  sleeved: "unknown",
  expansions: false,
  date: "",
  lacksDate: false,
  lacksPrice: false,
  total: null,
  plays: 0,
  lastPlayed: "",
  ...over,
});
/** The row passes with these filters on (the others off). */
const ok = (filters, r) => passes(filters, Object.keys(FILTERS), row(r));
const passes = (filters, ids, r) =>
  matcher({ defs: FILTERS, tests: TESTS, valuesOf: (id, x) => valuesOf(id, x.item) }, all(filters), ids, NOW)(r);
const all = (filters = {}) => ({ ...emptyFilters(FILTERS), ...filters });
const range = (from, to) => ({ pick: "", from, to });

test("every filter is in one group of the panel, and off at first", () => {
  assert.deepEqual(GROUPS.flatMap((g) => g.filters).sort(), Object.keys(FILTERS).sort());
  for (const [id, v] of Object.entries(all())) assert.equal(isOn(FILTERS[id], v, NOW), false);
  assert.equal(ok({}, {}), true);
});

test("a price, date or rating over, under and between; a game without one passes no range", () => {
  assert.equal(ok({ total: range("100", "") }, { total: 100 }), true);
  assert.equal(ok({ total: range("100", "") }, { total: 99.99 }), false);
  assert.equal(ok({ total: range("", "100") }, { total: 40 }), true);
  assert.equal(ok({ total: range("50", "100") }, { total: 120 }), false);
  assert.equal(ok({ total: range("", "100") }, { total: null }), false);
  assert.equal(ok({ bought: range("", "2024-12-31") }, { date: "2024-12-31" }), true);
  assert.equal(ok({ bought: range("2025-01-01", "2025-12-31") }, { date: "2024-12-31" }), false);
  assert.equal(ok({ bought: range("", "2024-12-31") }, { date: "" }), false);
  assert.equal(ok({ rating: range("7.5", "") }, { item: { rating: 8 } }), true);
  assert.equal(ok({ rating: range("", "7.5") }, { item: { rating: null } }), false);
  assert.equal(ok({ bggRating: range("7", "8") }, { item: { ratings: { average: 7.95 } } }), true);
});

test("choices: without a date or price, not rated, an insert, expansions", () => {
  const pick = (p) => ({ pick: p, from: "", to: "" });
  assert.equal(ok({ bought: pick("without") }, { lacksDate: true }), true);
  assert.equal(ok({ total: pick("with") }, { lacksPrice: true }), false);
  assert.equal(ok({ rating: pick("none") }, { item: {} }), true);
  assert.equal(ok({ rating: pick("none") }, { item: { rating: 6 } }), false);
  assert.equal(ok({ insert: pick("no") }, { insert: true }), false);
  assert.equal(ok({ expansions: pick("yes") }, { expansions: true }), true);
});

test("sleeves: any of the picked states", () => {
  assert.equal(ok({ sleeves: ["none", "partly"] }, { sleeved: "partly" }), true);
  assert.equal(ok({ sleeves: ["none", "partly"] }, { sleeved: "noCards" }), false);
});

test("plays: never, when last, and what a play has cost", () => {
  const never = withChoice(FILTERS.plays, emptyFilter(FILTERS.plays), "never", true);
  assert.equal(ok({ plays: never }, { plays: 0 }), true);
  assert.equal(ok({ plays: never }, { plays: 1 }), false);
  // "not since" is true of a game never played; "played after" isn't
  assert.equal(ok({ lastPlayed: range("", "2026-01-01") }, { lastPlayed: "" }), true);
  assert.equal(ok({ lastPlayed: range("", "2026-01-01") }, { lastPlayed: "2026-02-01" }), false);
  assert.equal(ok({ lastPlayed: range("2026-01-01", "") }, { lastPlayed: "" }), false);
  assert.equal(ok({ costPerPlay: range("50", "") }, { total: 200, plays: 4 }), true);
  assert.equal(ok({ costPerPlay: range("51", "") }, { total: 200, plays: 4 }), false);
  assert.equal(ok({ costPerPlay: range("200", "") }, { total: 200, plays: 0 }), true);
  assert.equal(ok({ costPerPlay: range("", "50") }, { total: null }), false);
});

test("player counts: can be played, recommended, best (BGG's poll, 4+ too)", () => {
  const it = { minPlayers: 2, maxPlayers: 4, polls: { best: ["3"], recommended: ["2", "4+"] } };
  assert.equal(fitsPlayers(it, 4, "can"), true);
  assert.equal(fitsPlayers(it, 5, "can"), false);
  assert.equal(fitsPlayers(it, 3, "best"), true);
  assert.equal(fitsPlayers(it, 2, "best"), false);
  assert.equal(fitsPlayers(it, 3, "recommended"), true, "best counts as recommended");
  assert.equal(fitsPlayers(it, 4, "recommended"), false);
  assert.equal(fitsPlayers(it, 5, "recommended"), true);
  assert.equal(fitsPlayers({ maxPlayers: 4 }, 4, "can"), true);
  assert.equal(fitsPlayers({}, 2, "can"), false);
  assert.equal(ok({ players: { n: "", how: "best" } }, {}), true, "no count: off");
});

test("play time by the longest time, weight, and lists where any value will do", () => {
  const item = {
    minPlayTime: 45,
    maxPlayTime: 90,
    ratings: { weight: 2.4 },
    mechanics: ["Drafting", "Set Collection"],
    copies: [{ edition: { langs: ["Polish", "English"] } }, { edition: null }, { edition: { langs: ["Polish"] } }],
  };
  assert.equal(ok({ playTime: range("", "60") }, { item }), false);
  assert.equal(ok({ playTime: range("", "90") }, { item }), true);
  assert.equal(ok({ weight: range("2", "3") }, { item }), true);
  assert.equal(ok({ mechanic: ["Drafting", "Auction"] }, { item }), true);
  assert.equal(ok({ mechanic: ["Auction"] }, { item }), false);
  assert.equal(ok({ designer: ["Jan Kowalski"] }, { item }), false);
  assert.deepEqual(valuesOf("language", item), ["Polish", "English"]);
  assert.equal(ok({ status: ["fortrade"] }, { item }), false);
});

test("filters combine: a row must pass each one that counts on the tab", () => {
  const filters = { total: range("200", ""), plays: range("", "3") };
  assert.equal(passes(filters, ["total", "plays"], row({ total: 250, plays: 5 })), false);
  assert.equal(passes(filters, ["total"], row({ total: 250, plays: 5 })), true);
});

test("a preset is kept by its name and stands for a range of now", () => {
  assert.equal(monthsBefore("2026-08-31", 6), "2026-02-28");
  assert.equal(monthsBefore("2026-03-15", 12), "2025-03-15");
  const { bought, total, mechanic } = FILTERS;
  const last = withChoice(bought, emptyFilter(bought), "lastYear", true);
  assert.deepEqual(last, { pick: "lastYear", from: "", to: "" });
  assert.deepEqual(resolved(bought, last, NOW), range("2025-01-01", "2025-12-31"));
  assert.deepEqual(resolved(bought, last, { today: "2027-01-01" }), range("2026-01-01", "2026-12-31"));
  assert.equal(ok({ bought: last }, { date: "2025-06-01" }), true);
  assert.equal(ok({ bought: last }, { date: "2026-06-01" }), false);
  assert.equal(isChosen(last, "lastYear"), true);
  const over = withChoice(total, emptyFilter(total), "over", true);
  assert.deepEqual(resolved(total, over, NOW), range("123.46", ""));
  assert.equal(isOn(total, over, { ...NOW, average: 0 }), false, "no average: off");
  const without = withChoice(bought, last, "without", true);
  assert.deepEqual(without, { pick: "without", from: "", to: "" });
  assert.equal(isOn(bought, withChoice(bought, without, "without", false), NOW), false);
  assert.deepEqual(withChoice(mechanic, ["Drafting"], "Auction", true), ["Drafting", "Auction"]);
  assert.deepEqual(withChoice(mechanic, ["Drafting"], "Drafting", false), []);
  for (const [id, def] of Object.entries(FILTERS))
    for (const p of Object.keys(def.presets || {}))
      assert.equal(isOn(def, withChoice(def, emptyFilter(def), p, true), NOW), true, `${id}.${p}`);
});

test("what can't be is a problem, and doesn't filter", () => {
  assert.deepEqual(problemOf(FILTERS.plays, range("1", "0")), { kind: "order", at: ["from", "to"] });
  assert.equal(ok({ plays: range("1", "0") }, { plays: 5 }), true, "every game stays");
  assert.equal(isOn(FILTERS.plays, range("1", "0"), NOW), false);
  assert.equal(problemOf(FILTERS.plays, range("10", "9"))?.kind, "order", "numbers, not texts");
  assert.equal(problemOf(FILTERS.plays, range("9", "10")), null);
  assert.equal(problemOf(FILTERS.plays, range("3", "3")), null);
  assert.equal(problemOf(FILTERS.bought, range("2025-02-01", "2025-01-01"))?.kind, "order");
  assert.deepEqual(problemOf(FILTERS.rating, range("5", "11")), { kind: "max", limit: 10, at: ["to"] });
  assert.deepEqual(problemOf(FILTERS.total, range("-5", "")), { kind: "min", limit: 0, at: ["from"] });
  assert.equal(problemOf(FILTERS.total, range("9.99", "")), null);
  assert.deepEqual(problemOf(FILTERS.plays, range("", "1.5")), { kind: "whole", at: ["to"] });
  assert.equal(problemOf(FILTERS.players, { n: "0", how: "can" })?.kind, "min");
  assert.equal(problemOf(FILTERS.players, { n: "4", how: "can" }), null);
  assert.equal(problemOf(FILTERS.mechanic, ["Drafting"]), null);
});
