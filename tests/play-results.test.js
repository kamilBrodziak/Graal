// Who won your plays (extension/features/games/play-results.js): who's who, together or against each other, a game's
// wins and scores per player.
import { test } from "node:test";
import assert from "node:assert/strict";
import { peopleOf, playKind, playResult, scoreOf, gameResults } from "../extension/features/games/play-results.js";

const COOP = { mechanics: ["Cooperative Game", "Dice Rolling"] };
const VERSUS = { mechanics: ["Auction / Bidding"] };
const who = (name, win = false, score, username = "") => ({ name, username, win, new: false, ...(score && { score }) });
const play = (players, more = {}) => ({
  quantity: 1,
  date: "2026-01-01",
  who: players,
  players: players.length,
  ...more,
});

test("people: the same person by username, or by a name that has one username elsewhere", () => {
  const plays = [
    play([who("Jan", true, "", "Tester"), who("Anna")]),
    play([who("jan"), who("Anna", false, "", "anna1")], { date: "2025-01-01" }),
    play([who("Ewa", false, "", "ewa1"), who("ewa", false, "", "ewa2"), who("Ewa"), who("")]),
  ];
  const people = peopleOf(plays, "tester");
  assert.deepEqual(people.of(who("JAN")), { id: "u:tester", name: "Jan", you: true });
  assert.equal(people.of(who("Anna")).id, "u:anna1");
  assert.equal(people.of(who("Ewa")).id, "n:ewa"); // two users have it: neither's
  assert.deepEqual(people.of(who("")), { id: "", name: "", you: false });
  assert.equal(peopleOf(plays).of(who("Jan")).you, false);
});

test("a play is together, solo or versus", () => {
  assert.equal(playKind(play([who("A"), who("B")]), COOP), "together");
  assert.equal(playKind(play([who("A", true), who("B", true)]), COOP), "together");
  assert.equal(playKind(play([who("A", true), who("B")]), COOP), "versus"); // a traitor, a competitive mode
  assert.equal(playKind(play([who("A")]), COOP), "together");
  assert.equal(playKind(play([who("A")]), VERSUS), "solo");
  assert.equal(playKind(play([who("A", true), who("B", true)]), VERSUS), "versus"); // a tie
  assert.equal(playKind(play([who("A", true), who("B", true)]), null), "together"); // not in the collection
  assert.equal(playKind(play([who("A"), who("B")]), null), "versus");
});

test("how a play ended, for you", () => {
  const me = (win) => who("Jan", win, "", "tester");
  const state = (p, item = VERSUS) => playResult(p, item, peopleOf([p], "tester")).state;
  assert.equal(state(play([me(true), who("Anna")])), "won");
  assert.equal(state(play([me(false), who("Anna", true)])), "lost");
  assert.equal(state(play([who("Ewa"), who("Anna", true)])), "winner");
  assert.equal(state(play([me(false), who("Anna")])), "none");
  assert.equal(state(play([me(false), who("Anna")]), COOP), "lost");
  assert.equal(state(play([me(true), who("Anna")], { incomplete: true })), "unfinished");
  // read before its players were kept
  assert.equal(state({ quantity: 1, players: 2, won: true }), "won");
  assert.equal(state({ quantity: 1, players: 2, won: null }), "none");
});

test("a game's wins and highest scores per player", () => {
  const plays = [
    play([who("Anna", true, "61"), who("Ewa", false, "38")]),
    play([who("Anna", false, "49"), who("Ewa", true, "52,5")], { quantity: 2 }),
    play([who("Anna", false, "0"), who("Ewa", false, "0")]), // no winner, no scores
    play([who("Anna", true, "99"), who("Ewa")], { incomplete: true }),
    play([who("Anna", true, "98"), who("Ewa")], { noWinStats: true }),
    play([who("Anna", true, "70")]),
  ];
  const r = gameResults(plays, VERSUS, peopleOf(plays));
  assert.deepEqual([r.versus, r.noWinner, r.solo, r.together.of], [3, 1, { won: 1, of: 1 }, 0]);
  assert.deepEqual(
    r.players.map((p) => [p.name, p.won, p.of]),
    [
      ["Ewa", 2, 3],
      ["Anna", 1, 3],
    ],
  );
  assert.deepEqual(r.average, { all: (61 + 38 + 49 + 52.5 + 70) / 5, winners: (61 + 52.5 + 70) / 3 });
  assert.deepEqual(
    r.scores.map((p) => [p.name, p.best, p.average, p.plays]),
    [
      ["Anna", 70, 60, 3],
      ["Ewa", 52.5, 45.25, 2],
    ],
  );
});

test("a cooperative game: won and lost together, the best score, nobody's own", () => {
  const plays = [
    play([who("Anna", true, "12"), who("Ewa", true, "12")]),
    play([who("Anna", false, "8"), who("Ewa", false, "8")]),
    play([who("Anna")]),
  ];
  const r = gameResults(plays, COOP, peopleOf(plays));
  assert.deepEqual(r.together, { won: 1, of: 3, best: 12 });
  assert.deepEqual([r.players, r.scores], [[], []]);
  assert.deepEqual(r.average, { all: 10, winners: 12 });
  assert.deepEqual(gameResults([], COOP, peopleOf([])).average, { all: null, winners: null });
});

test("a score is a number when it has one", () => {
  assert.deepEqual(["12", "12,5", "-3", "0", "", undefined, "win"].map(scoreOf), [12, 12.5, -3, 0, null, null, null]);
});
