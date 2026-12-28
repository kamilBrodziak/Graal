// The Games page's filters (features/games/filters.js): ranges, choices and presets, player counts, which rows pass.
import test from "node:test";
import assert from "node:assert/strict";
import {
  FILTERS,
  GROUPS,
  emptyFilters,
  emptyFilter,
  fitsPlayers,
  isChosen,
  isOn,
  monthsBefore,
  passes,
  presetRange,
  problemOf,
  valuesOf,
  withChoice,
} from "../extension/features/games/filters.js";

const NOW = { today: "2026-08-31", average: 123.456 };
const row = (over = {}) => ({
  item: {},
  statuses: ["own"],
  insert: false,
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
const ok = (filters, r) => passes({ ...emptyFilters(), ...filters }, Object.keys(FILTERS), row(r));
const range = (from, to) => ({ pick: "", from, to });

test("every filter is in one group of the panel, and off at first", () => {
  assert.deepEqual(GROUPS.flatMap((g) => g.filters).sort(), Object.keys(FILTERS).sort());
  for (const [id, v] of Object.entries(emptyFilters())) assert.equal(isOn(id, v), false);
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

test("plays: never, when last, and what a play has cost", () => {
  const never = withChoice("plays", emptyFilter("plays"), "never", true, NOW);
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
  const filters = { ...emptyFilters(), total: range("200", ""), plays: range("", "3") };
  assert.equal(passes(filters, ["total", "plays"], row({ total: 250, plays: 5 })), false);
  assert.equal(passes(filters, ["total"], row({ total: 250, plays: 5 })), true);
});

test("presets fill the range in, and stay on while it says the same", () => {
  assert.equal(monthsBefore("2026-08-31", 6), "2026-02-28");
  assert.equal(monthsBefore("2026-03-15", 12), "2025-03-15");
  assert.deepEqual(presetRange("bought", "lastYear", NOW), { from: "2025-01-01", to: "2025-12-31" });
  assert.deepEqual(presetRange("total", "over", NOW), { from: "123.46", to: "" });
  assert.equal(presetRange("total", "over", { ...NOW, average: 0 }), null);
  const v = withChoice("bought", emptyFilter("bought"), "thisYear", true, NOW);
  assert.equal(isChosen("bought", v, "thisYear", NOW), true);
  assert.equal(isChosen("bought", { ...v, to: "2026-06-30" }, "thisYear", NOW), false);
  const without = withChoice("bought", v, "without", true, NOW);
  assert.deepEqual(without, { pick: "without", from: "", to: "" });
  assert.equal(isOn("bought", withChoice("bought", without, "without", false, NOW)), false);
  assert.deepEqual(withChoice("mechanic", ["Drafting"], "Auction", true, NOW), ["Drafting", "Auction"]);
  assert.deepEqual(withChoice("mechanic", ["Drafting"], "Drafting", false, NOW), []);
  for (const [id, f] of Object.entries(FILTERS))
    for (const p of f.presets || []) assert.ok(presetRange(id, p, NOW), `${id}.${p}`);
});

test("what can't be is a problem, and doesn't filter", () => {
  assert.deepEqual(problemOf("plays", range("1", "0")), { kind: "order", at: ["from", "to"] });
  assert.equal(ok({ plays: range("1", "0") }, { plays: 5 }), true, "every game stays");
  assert.equal(isOn("plays", range("1", "0")), false);
  assert.equal(problemOf("plays", range("10", "9"))?.kind, "order", "numbers, not texts");
  assert.equal(problemOf("plays", range("9", "10")), null);
  assert.equal(problemOf("plays", range("3", "3")), null);
  assert.equal(problemOf("bought", range("2025-02-01", "2025-01-01"))?.kind, "order");
  assert.deepEqual(problemOf("rating", range("5", "11")), { kind: "max", limit: 10, at: ["to"] });
  assert.deepEqual(problemOf("total", range("-5", "")), { kind: "min", limit: 0, at: ["from"] });
  assert.equal(problemOf("total", range("9.99", "")), null);
  assert.deepEqual(problemOf("plays", range("", "1.5")), { kind: "whole", at: ["to"] });
  assert.equal(problemOf("players", { n: "0", how: "can" })?.kind, "min");
  assert.equal(problemOf("players", { n: "4", how: "can" }), null);
  assert.equal(problemOf("mechanic", ["Drafting"]), null);
});
