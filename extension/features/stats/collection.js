// @ts-check
// Stats page · your collection as a whole: what you have (and had, and want), how it grew, what it's made of (BGG's
// categories, mechanics, designers, years, weight, playing time, ranks), how it fits the player counts you play at,
// your ratings against BGG's, and which games have an insert.
import { leftOf } from "../games/pieces.js";
import { tally } from "./tally.js";
import { bggMinutes } from "./play-figures.js";
import { isUnder } from "../games/family.js";

const st = (/** @type {any} */ it, /** @type {string} */ k) => !!it.status?.[k];
const isGame = (/** @type {any} */ it) => it.type !== "expansion";

/** The games you own (not expansions). @param {any} db @returns {any[]} */
export const ownedGames = (db) => Object.values(db?.items || {}).filter((it) => isGame(it) && st(it, "own"));

/**
 * How many of each: { games, expansions, extras (your upgrades and expansions you still have), preordered, prevowned, wishlist,
 * played (owned games with a play) }. A standalone game you put under another owned one (Games page) counts as an
 * expansion of it.
 * @param {any} db
 */
export function collectionCounts(db) {
  const items = Object.values(db?.items || {});
  const owned = items.filter((it) => st(it, "own"));
  const games = owned.filter((it) => isGame(it) && !isUnder(db, it, (/** @type {any} */ p) => st(p, "own")));
  const had = (/** @type {any} */ it) => st(it, "own") || st(it, "preordered") || st(it, "prevowned");
  return {
    games: games.length,
    expansions: owned.length - games.length,
    extras: Object.keys(db?.extras || {}).filter((id) => leftOf(db, id)).length,
    preordered: items.filter((it) => !st(it, "own") && st(it, "preordered")).length,
    prevowned: items.filter((it) => !st(it, "own") && !st(it, "preordered") && st(it, "prevowned")).length,
    wishlist: items.filter((it) => !had(it) && (st(it, "wishlist") || st(it, "wanttobuy"))).length,
    played: games.filter((it) => it.numplays > 0).length,
  };
}

/** The player counts the page lists (8: eight or more). */
export const PLAYER_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8];

/** A poll's player count ("4", "4+") as a number, 8 and over as 8. @param {string} v */
const countOf = (v) => Math.min(8, parseInt(v, 10) || 0);

/**
 * Your owned games per player count: [{ n, best, recommended, plays }] – BGG's voters' best and recommended counts
 * (games whose details were read) and your plays at that count.
 * @param {any[]} games @param {{ key: string, value: number }[]} playsByPlayers
 */
export function playerFit(games, playsByPlayers) {
  return PLAYER_COUNTS.map((n) => ({
    n,
    best: games.filter((g) => (g.polls?.best || []).some((/** @type {string} */ v) => countOf(v) === n)).length,
    recommended: games.filter((g) => (g.polls?.recommended || []).some((/** @type {string} */ v) => countOf(v) === n))
      .length,
    plays: playsByPlayers.filter((r) => Math.min(8, Number(r.key)) === n).reduce((a, r) => a + r.value, 0),
  }));
}

/** BGG's weight steps: [from, to). */
export const WEIGHTS = [
  [1, 1.5],
  [1.5, 2],
  [2, 2.5],
  [2.5, 3],
  [3, 3.5],
  [3.5, 4],
  [4, 5.01],
];

/**
 * Owned games and your plays per weight step: [{ from, to, games, plays }] (games with BGG's weight).
 * @param {any[]} games @param {Map<string, number>} counts plays per game id
 */
export function byWeight(games, counts) {
  return WEIGHTS.map(([from, to]) => {
    const inStep = games.filter((g) => g.ratings?.weight >= from && g.ratings.weight < to);
    return { from, to, games: inStep.length, plays: inStep.reduce((a, g) => a + (counts.get(g.id) || 0), 0) };
  });
}

/**
 * Your ratings against BGG's average (games you rated that BGG has one for): { mine, bgg (averages), games:
 * [{ item, mine, bgg, diff }] (you and BGG furthest apart first) }.
 * @param {any[]} games
 */
export function ratingsVsBgg(games) {
  const rated = games
    .filter((g) => Number(g.rating) > 0 && Number(g.ratings?.average) > 0)
    .map((g) => ({
      item: g,
      mine: Number(g.rating),
      bgg: Number(g.ratings.average),
      diff: g.rating - g.ratings.average,
    }))
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  const avg = (/** @type {number[]} */ xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : 0);
  return { mine: avg(rated.map((r) => r.mine)), bgg: avg(rated.map((r) => r.bgg)), games: rated };
}

/**
 * The most common of a BGG list among your games (categories, mechanics, designers): [{ key, value }], most first.
 * @param {any[]} games @param {"categories" | "mechanics" | "designers" | "publishers"} field @param {number} [n]
 */
export const topOf = (games, field, n = 10) => tally(games, (g) => g[field] || []).slice(0, n);

/**
 * Owned games per decade of their first release: [{ key: "1990", value }], oldest first.
 * @param {any[]} games
 */
export function byDecade(games) {
  return tally(
    games.filter((g) => Number(g.yearFirst || g.year) > 0),
    (g) => String(Math.floor(Number(g.yearFirst || g.year) / 10) * 10),
  ).sort((a, b) => a.key.localeCompare(b.key));
}

/** BGG playing time steps in minutes: [up to, label key]. */
export const PLAY_TIMES = [30, 60, 90, 120, 180, Infinity];

/**
 * Owned games per playing time (BGG's, the middle of its range): [{ upTo, value }], shortest first.
 * @param {any[]} games
 */
export function byPlayTime(games) {
  const known = games.map(bggMinutes).filter((m) => m > 0);
  return PLAY_TIMES.map((upTo, i) => ({
    upTo,
    value: known.filter((m) => m <= upTo && (i === 0 || m > PLAY_TIMES[i - 1])).length,
  }));
}

/**
 * Your games in BGG's ranking: { top100, top500, top1000, ranked, best: [{ item, rank }] (best ranked first) }.
 * @param {any[]} games @param {number} [n]
 */
export function bggRanks(games, n = 10) {
  const ranked = games
    .filter((g) => Number(g.ratings?.rank) > 0)
    .map((g) => ({ item: g, rank: Number(g.ratings.rank) }))
    .sort((a, b) => a.rank - b.rank);
  return {
    top100: ranked.filter((r) => r.rank <= 100).length,
    top500: ranked.filter((r) => r.rank <= 500).length,
    top1000: ranked.filter((r) => r.rank <= 1000).length,
    ranked: ranked.length,
    best: ranked.slice(0, n),
  };
}

/**
 * Which owned games have an insert: { with, of, missing: [{ item, plays }] (the most played ones without first) }.
 * @param {any[]} games @param {(g: any) => boolean} hasInsert @param {Map<string, number>} counts
 */
export function insertCoverage(games, hasInsert, counts) {
  const without = games.filter((g) => !hasInsert(g));
  return {
    with: games.length - without.length,
    of: games.length,
    missing: without
      .map((g) => ({ item: g, plays: counts.get(g.id) || g.numplays || 0 }))
      .sort((a, b) => b.plays - a.plays || String(a.item.name).localeCompare(String(b.item.name))),
  };
}
