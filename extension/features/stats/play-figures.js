// @ts-check
// Stats page · your plays as a whole (Sync reads them from BGG: games/plays.js): how many and when, the games you
// keep coming back to (the h-index, 5 / 10 / 25 / 100 plays), the ones gathering dust, wins, player counts,
// places, weekdays, and how long a play takes against what BGG says.
import { tally, yearOf, daysBetween } from "./tally.js";

const q = (/** @type {any} */ p) => p.quantity || 1;

/** The plays kept in bgg.json, as a list. @param {any} db @returns {any[]} */
export const playList = (db) => Object.values(db?.plays?.items || {});

/** game id -> how many times you played it. @param {any[]} plays */
export function countsByGame(plays) {
  /** @type {Map<string, number>} */
  const by = new Map();
  for (const p of plays) by.set(p.gameId, (by.get(p.gameId) || 0) + q(p));
  return by;
}

/** game id -> the minutes logged in its plays. @param {any[]} plays */
export function minutesByGame(plays) {
  /** @type {Map<string, number>} */
  const by = new Map();
  for (const p of plays) if (p.length) by.set(p.gameId, (by.get(p.gameId) || 0) + p.length * q(p));
  return by;
}

/** game id -> the first day you played it. @param {any[]} plays */
export function firstPlays(plays) {
  /** @type {Map<string, string>} */
  const by = new Map();
  for (const p of plays) if (p.date && (!by.has(p.gameId) || p.date < by.get(p.gameId))) by.set(p.gameId, p.date);
  return by;
}

/**
 * The totals: { count, days, minutes, games (different ones), won, withYou, thisYear, newThisYear }.
 * @param {any[]} plays @param {Date} [now]
 */
export function playTotals(plays, now = new Date()) {
  const year = String(now.getFullYear());
  const mine = plays.filter((p) => p.won !== null && p.won !== undefined);
  return {
    count: plays.reduce((a, p) => a + q(p), 0),
    days: new Set(plays.map((p) => p.date).filter(Boolean)).size,
    minutes: plays.reduce((a, p) => a + (p.length || 0) * q(p), 0),
    games: new Set(plays.map((p) => p.gameId)).size,
    won: mine.filter((p) => p.won).length,
    withYou: mine.length,
    thisYear: plays.filter((p) => yearOf(p.date) === year).reduce((a, p) => a + q(p), 0),
    newThisYear: [...firstPlays(plays).values()].filter((d) => yearOf(d) === year).length,
  };
}

/** How many times a play counts (its quantity), for perYear / perMonth. @param {any} p */
export const playWeight = q;

/**
 * The h-index (h games played at least h times each) and how many games reached each milestone.
 * @param {Map<string, number>} counts @param {number[]} [steps]
 */
export function hIndex(counts, steps = [5, 10, 25, 100]) {
  const sorted = [...counts.values()].sort((a, b) => b - a);
  let h = 0;
  while (h < sorted.length && sorted[h] >= h + 1) h++;
  return { h, steps: steps.map((n) => ({ n, games: sorted.filter((c) => c >= n).length })) };
}

/** The games you played most: [{ id, count }], most first. @param {Map<string, number>} counts @param {number} [n] */
export const mostPlayed = (counts, n = 10) =>
  [...counts]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);

/**
 * The games you own (not expansions) that you haven't played for `days` days, longest first: [{ item, last, days }]
 * (never played ones are the unplayed shelf, not here).
 * @param {any} db @param {Date} [now] @param {number} [days]
 */
export function dusty(db, now = new Date(), days = 365) {
  return Object.values(db?.items || {})
    .filter((it) => it.type !== "expansion" && it.status?.own && it.lastPlayed)
    .map((it) => ({ item: it, last: it.lastPlayed, days: daysBetween(it.lastPlayed, now) }))
    .filter((x) => x.days >= days)
    .sort((a, b) => b.days - a.days);
}

/** Plays per player count: [{ key: "3", value, count }], largest first. @param {any[]} plays */
export const byPlayers = (plays) =>
  tally(
    plays.filter((p) => p.players > 0),
    (p) => String(p.players),
    q,
  ).sort((a, b) => Number(a.key) - Number(b.key));

/**
 * Your wins per player count (only plays you're in): [{ key, won, of }] by player count.
 * @param {any[]} plays
 */
export function winsByPlayers(plays) {
  /** @type {Map<string, { key: string, won: number, of: number }>} */
  const by = new Map();
  for (const p of plays) {
    if (p.won === null || p.won === undefined || !(p.players > 0)) continue;
    const key = String(p.players);
    const row = by.get(key) || by.set(key, { key, won: 0, of: 0 }).get(key);
    row.of++;
    if (p.won) row.won++;
  }
  return [...by.values()].sort((a, b) => Number(a.key) - Number(b.key));
}

/** Plays per place (no place logged: left out), most first. @param {any[]} plays */
export const byLocation = (plays) =>
  tally(
    plays.filter((p) => p.location),
    (p) => String(p.location).trim(),
    q,
  );

/** Plays per weekday, Monday first: [{ key: 0..6, value }]. @param {any[]} plays */
export function byWeekday(plays) {
  const days = [0, 0, 0, 0, 0, 0, 0];
  for (const p of plays) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(p.date || "")) continue;
    days[(new Date(`${p.date.slice(0, 10)}T12:00`).getDay() + 6) % 7] += q(p);
  }
  return days.map((value, key) => ({ key, value }));
}

/**
 * New games each year (the first time you played them): [{ key: year, value }] by year.
 * @param {any[]} plays
 */
export function newPerYear(plays) {
  const by = new Map();
  for (const d of firstPlays(plays).values()) {
    const y = yearOf(d);
    if (y) by.set(y, (by.get(y) || 0) + 1);
  }
  return [...by].map(([key, value]) => ({ key, value })).sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * How long a play of a game takes you against BGG's playing time (games with time logged and BGG's known):
 * { games: [{ item, mine, bgg, ratio }] (furthest from BGG's first), mine, bgg (minutes per play, over them all) }.
 * @param {any} db @param {any[]} plays
 */
export function lengthVsBgg(db, plays) {
  /** @type {Map<string, { minutes: number, plays: number }>} */
  const by = new Map();
  for (const p of plays) {
    if (!(p.length > 0)) continue;
    const row = by.get(p.gameId) || by.set(p.gameId, { minutes: 0, plays: 0 }).get(p.gameId);
    row.minutes += p.length;
    row.plays += q(p);
  }
  const games = [];
  for (const [id, row] of by) {
    const it = db?.items?.[id];
    const bgg = it ? bggMinutes(it) : 0;
    if (!bgg) continue;
    const mine = row.minutes / row.plays;
    games.push({ item: it, mine, bgg, ratio: mine / bgg, plays: row.plays });
  }
  games.sort((a, b) => Math.abs(Math.log(b.ratio)) - Math.abs(Math.log(a.ratio)));
  const n = games.reduce((a, g) => a + g.plays, 0);
  return {
    games,
    mine: n ? games.reduce((a, g) => a + g.mine * g.plays, 0) / n : 0,
    bgg: n ? games.reduce((a, g) => a + g.bgg * g.plays, 0) / n : 0,
  };
}

/** BGG's playing time of a game in minutes: the middle of its range (0: not known). @param {any} it */
export function bggMinutes(it) {
  const lo = Number(it.minPlayTime) || 0;
  const hi = Number(it.maxPlayTime) || 0;
  return lo && hi ? (lo + hi) / 2 : lo || hi;
}
