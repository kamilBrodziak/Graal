// Sell › Consider selling (extension/features/sell/consider.js): the score, what it's relative to, the rules, the list.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AT_LEAST,
  FACTORS,
  PRESETS,
  formulaOf,
  keepUntil,
  presetOf,
  profileOf,
  reasons,
  scored,
  shares,
  suggestCounts,
  suggestions,
  yardsticks,
} from "../extension/features/sell/consider.js";

const TODAY = "2026-12-28";
const ON = { orders: true };
const row = (id, more = {}, item = {}) => ({
  item: { id, name: `Game ${id}`, type: "game", status: { own: true }, minPlayers: 1, maxPlayers: 4, ...item },
  cost: 0,
  plays: 1,
  lastPlayed: "2024-12-28",
  bought: "",
  box: 0,
  ...more,
});
/** `n` plays spread evenly over the last two years, of other games, for `players` people. */
const plays = (n, players = 2) =>
  Array.from({ length: n }, (_, i) => ({
    gameId: `other${i % 7}`,
    date: new Date(Date.parse(TODAY) - Math.floor(((i + 0.5) * 730) / n) * 86400000).toISOString().slice(0, 10),
    players,
  }));
const only = (id) => formulaOf({ levels: Object.fromEntries(FACTORS.map((f) => [f.id, f.id === id ? "lot" : "off"])) });
const run = (rows, formula, played = plays(100), on = ON) =>
  scored(rows, profileOf(rows, played, {}, TODAY), formula, on, TODAY);
const scoreOf = (ideas, id) => ideas.find((x) => x.row.item.id === id).score;

test("two years without a play weigh more for someone who plays more", () => {
  const rows = Array.from({ length: 30 }, (_, i) => row(String(i)));
  const rare = scoreOf(run(rows, only("dust"), plays(20)), "1");
  const often = scoreOf(run(rows, only("dust"), plays(200)), "1");
  assert.ok(often > 85 && rare < 50, `${often} / ${rare}`);
  // your own idea of how often its turn should come wins: half the points after it
  assert.equal(scoreOf(run(rows, { ...only("dust"), turnMonths: 24 }, plays(20)), "1"), 50);
});

test("a game never played waits since you bought it; without a date it's in the middle", () => {
  const rows = [
    row("old", { plays: 0, lastPlayed: "", bought: "2020-01-01" }),
    row("new", { plays: 0, lastPlayed: "", bought: "2026-12-01" }),
    row("unknown", { plays: 0, lastPlayed: "" }),
  ];
  const ideas = run(rows, only("dust"));
  assert.deepEqual(
    ideas.map((x) => x.row.item.id),
    ["old", "unknown", "new"],
  );
  assert.equal(scoreOf(ideas, "unknown"), 50);
  assert.equal(ideas[1].parts[0].value, null);
});

test("ratings are read against your average", () => {
  const rated = (id, rating) => row(id, {}, { rating });
  const ideas = run([rated("a", 10), rated("b", 8), rated("c", 6), row("d")], only("rating"));
  assert.deepEqual(
    ["a", "b", "c", "d"].map((id) => scoreOf(ideas, id)),
    [0, 50, 90, 50],
  );
});

test("the more expensive of two alike games comes first; without Orders & prices money doesn't count", () => {
  const rows = [row("cheap", { cost: 100 }), row("dear", { cost: 900 })];
  assert.equal(run(rows, formulaOf(null))[0].row.item.id, "dear");
  // "more than n% of your games": the ones that cost as much aren't counted
  const same = run([...rows, row("dear2", { cost: 900 })], only("money"));
  assert.equal(same[0].parts[0].above, 1 / 3);
  const off = run(rows, formulaOf(null), plays(100), { orders: false });
  assert.equal(off[0].score, off[1].score);
  assert.ok(off[0].parts.every((p) => p.id !== "money" && p.id !== "perPlay"));
});

test("player counts: BGG's votes against the counts you play at", () => {
  const polls = (recommended) => ({ polls: { best: [], recommended }, minPlayers: 2, maxPlayers: 6 });
  const rows = [
    row("fits", {}, polls(["2"])),
    row("allows", {}, polls(["4"])),
    row("bigger", {}, { minPlayers: 3, maxPlayers: 5 }),
    row("plus", {}, polls(["1+"])),
  ];
  const ideas = run(rows, only("players"));
  assert.deepEqual(
    rows.map((r) => scoreOf(ideas, r.item.id)),
    [0, 60, 100, 0],
  );
  // a few plays say nothing
  assert.equal(scoreOf(run(rows, only("players"), plays(3)), "bigger"), 50);
});

test("the points add up to the score, a rarely played list gets no play factors", () => {
  const rows = [row("a", { cost: 200, box: 6 }, { rating: 7 }), row("b", { plays: 0, lastPlayed: "", cost: 300 })];
  const ideas = run(rows, formulaOf(null));
  for (const x of ideas) assert.equal(Math.round(x.parts.reduce((a, p) => a + p.points, 0)), x.score);
  const b = ideas.find((x) => x.row.item.id === "b");
  assert.ok(b.parts.every((p) => p.id !== "plays" && p.id !== "perPlay"));
});

test("a big box: how many of your games' boxes are smaller, ties and unknown sizes left out", () => {
  const rows = [
    row("big", { box: 9 }),
    row("same", { box: 9 }),
    row("mid", { box: 5 }),
    row("small", { box: 1 }),
    row("none"),
  ];
  const ideas = run(rows, only("box"));
  const box = (id) => ideas.find((x) => x.row.item.id === id).parts.find((p) => p.id === "box");
  assert.equal(box("big").above, 0.5);
  assert.equal(box("small").above, 0);
  assert.equal(box("none").value, null);
});

test("the most points each factor can give: 100 together, without the play ones for a game never played", () => {
  const formula = formulaOf(null);
  const most = shares(formula, ON, true);
  assert.equal(Math.round(Object.values(most).reduce((a, b) => a + b, 0)), 100);
  assert.equal(most.rating, most.plays * 4);
  assert.ok(!("box" in most), "a factor turned off");
  const never = shares(formula, ON, false);
  assert.ok(!("plays" in never) && never.rating > most.rating);
});

test("your numbers behind the points are where the points really are", () => {
  const rows = [4, 8, 9].map((rating, i) => row(String(i), { cost: 100 * (i + 1), plays: i + 1 }, { rating }));
  const y = yardsticks(profileOf(rows, plays(100, 3), {}, TODAY), formulaOf(null));
  assert.deepEqual([y.rating, y.lowest, y.cost, y.plays, y.players, y.weight], [7, 4.5, 200, 2, 3, 0]);
  assert.equal(scoreOf(run(rows, only("money")), "1"), 50);
  assert.equal(scoreOf(run(rows, only("rating")), "0"), 100);
  assert.equal(yardsticks(profileOf([], [], {}, TODAY), formulaOf(null)).players, 0);
});

test("the reasons come in the order of what counts most, the same for every game", () => {
  const levels = Object.fromEntries(FACTORS.map((f) => [f.id, "off"]));
  const formula = formulaOf({ levels: { ...levels, money: "little", perPlay: "lot", box: "lot" } });
  const small = Array.from({ length: 8 }, (_, i) => row(`s${i}`, { cost: 10 + i, box: 1 + i }));
  // one stands out by its box, the other by its cost per play
  const rows = [...small, row("box", { cost: 90, plays: 3, box: 99 }), row("cost", { cost: 95, box: 50 })];
  const ideas = run(rows, formula);
  for (const id of ["box", "cost"]) {
    const idea = ideas.find((x) => x.row.item.id === id);
    const ids = (list) => list.map((p) => p.id);
    assert.deepEqual(ids(idea.parts), ["perPlay", "box", "money"]);
    assert.deepEqual(ids(reasons(idea).sell), ["perPlay", "box", "money"]);
  }
});

test("the rules protect a game, each can be turned off", () => {
  const rows = [
    row("gem", {}, { rating: 10 }),
    row("new", { bought: "2026-10-01" }),
    row("small", { cost: 20 }),
    row("free"),
  ];
  const guards = (rules) =>
    Object.fromEntries(run(rows, formulaOf({ rules })).map((x) => [x.row.item.id, x.guards.join()]));
  assert.deepEqual(guards({ minCost: 50 }), {
    gem: "rated",
    new: "boughtMonths",
    small: "minCost",
    free: "",
  });
  const off = guards({ rated: null, boughtMonths: "" });
  assert.ok(Object.values(off).every((g) => g === ""));
});

test("too few games reach the score: the closest show, protected ones last", () => {
  const idea = (id, score, guards = []) => ({ row: row(id), score, guards, parts: [] });
  const ideas = [idea("gem", 90, ["rated"]), idea("a", 70), idea("b", 50), idea("c", 40)];
  const ids = (list) => list.map((x) => x.row.item.id);
  const r = suggestions(ideas, 60);
  assert.deepEqual([ids(r.suggested), ids(r.closest)], [["a"], ["b", "c", "gem"]]);
  assert.deepEqual(ids(suggestions(ideas, 95).suggested), []);
  const many = Array.from({ length: 9 }, (_, i) => idea(String(i), 90 - i));
  assert.equal(suggestions(many, 95).closest.length, AT_LEAST);
  assert.equal(suggestions(many, 80).closest.length, 0);
  // a protected game isn't counted
  assert.deepEqual(suggestCounts([...ideas, idea("d", 57)]), { clear: 1, worth: 2, any: 3 });
});

test("reasons name what's clearly for and against", () => {
  const part = (id, value, weight = 0.25) => ({ id, value, weight, points: 0 });
  const r = reasons({ parts: [part("dust", 0.9), part("money", 0.55), part("rating", 0.1), part("box", null)] });
  assert.deepEqual([r.sell.map((p) => p.id), r.keep?.id], [["dust"], "rating"]);
});

test("a saved formula is completed; wrong values get the defaults", () => {
  const f = formulaOf({
    levels: { dust: "off", money: "huge", rating: "toString" },
    suggest: "toString",
    turnMonths: -3,
  });
  assert.equal(f.levels.dust, "off");
  assert.equal(f.levels.money, PRESETS.balanced.money);
  assert.equal(f.levels.rating, PRESETS.balanced.rating);
  assert.equal(f.suggest, "worth");
  assert.equal(formulaOf({ suggest: "clear" }).suggest, "clear");
  assert.equal(f.turnMonths, null);
  assert.equal(presetOf(f), "");
  assert.equal(presetOf(formulaOf(null)), "balanced");
});

test("everything off, or no games at all: no error", () => {
  const off = formulaOf({ levels: Object.fromEntries(FACTORS.map((f) => [f.id, "off"])) });
  assert.equal(run([row("a")], off)[0].score, 0);
  assert.deepEqual(run([], formulaOf(null), []), []);
});

test("Keep lasts a year", () => assert.equal(keepUntil(TODAY), "2027-12-28"));
