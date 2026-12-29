// @ts-check
// Sell › Consider selling: which of your owned games to think about selling. Every game gets a score, 0 to 100: the
// average of what speaks for selling it (FACTORS, each 0 "keep it" to 1 "sell it", 0.5 when it isn't known), weighted by
// how much each counts for you (LEVELS). It's all relative to you – your pace of play, your ratings, what your other
// games cost – so the same two years without a play weigh little for someone playing 10 times a year and a lot for
// someone playing 100. Rules (a game you rated 10, a new one…) protect a game whatever its score. A list is ranked, not
// filtered: when too few games reach your score, the closest ones show.
import { daysBetween } from "../stats/tally.js";

/**
 * @typedef {{ item: any, cost: number, plays: number, lastPlayed: string, bought: string, box: number }} Row
 * An owned game with what's bought and played with it. cost: what you paid (0: not known), box: how much room its box takes (0: not known).
 * @typedef {{ levels: Record<string, string>, rules: { rated: number | null, boughtMonths: number | null,
 *   minCost: number | null }, turnMonths: number | null, suggest: string }} Formula
 * turnMonths: a long break between plays for you (null: worked out from your plays); suggest: how strong a case it takes
 * (SUGGEST_FROM).
 * @typedef {{ id: string, value: number | null, weight: number, points: number } & Record<string, any>} Part
 * A factor of a game: value 0–1 (null: not known, counted as 0.5), points: what it adds to the score.
 * @typedef {{ row: Row, score: number, parts: Part[], guards: string[] }} Idea
 */

/** How much a factor can count. @type {Record<string, number>} */
export const LEVELS = { off: 0, little: 1, normal: 2, lot: 4 };

/** What the score is made of. orders: needs prices (Settings › Features: Orders & prices); played: only for games with
 * a play. */
export const FACTORS = [
  { id: "dust" },
  { id: "rating" },
  { id: "money", orders: true },
  { id: "players" },
  { id: "plays", played: true },
  { id: "perPlay", orders: true, played: true },
  { id: "weight" },
  { id: "box" },
];

/** Ready-made levels to start from. @type {Record<string, Record<string, string>>} */
export const PRESETS = {
  balanced: {
    dust: "lot",
    rating: "lot",
    money: "normal",
    players: "normal",
    plays: "little",
    perPlay: "little",
    weight: "little",
    box: "off",
  },
  money: {
    dust: "normal",
    rating: "normal",
    money: "lot",
    players: "little",
    plays: "off",
    perPlay: "normal",
    weight: "off",
    box: "off",
  },
  space: {
    dust: "lot",
    rating: "normal",
    money: "off",
    players: "little",
    plays: "little",
    perPlay: "off",
    weight: "off",
    box: "lot",
  },
};

export const DEFAULT_RULES = { rated: 10, boughtMonths: 12, minCost: null };
/** The score a game is suggested from; 50: as much speaks for keeping it as for selling. @type {Record<string, number>} */
export const SUGGEST_FROM = { clear: 60, worth: 55, any: 50 };
export const DEFAULT_SUGGEST = "worth";
/** At least this many games show: the closest ones fill the list up. */
export const AT_LEAST = 5;
/** Keep hides a game for so many months. */
export const KEEP_MONTHS = 12;

const MONTH = 30.44;
/** A game's turn, worked out from your plays, stays between these (months). */
const TURN = { min: 3, max: 36, unknown: 24 };
/** Your pace is that of the last two years; who you play with, of the last three. */
const PACE_DAYS = 730;
const TASTE_DAYS = 1095;
/** Fewer plays than this say nothing about how you play. */
const ENOUGH_PLAYS = 5;
/** A rating so much under your average gives all the points. */
const RATING_FALL = 2.5;

const clamp = (/** @type {number} */ v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** A number typed or saved, or null (empty, not a number, not above zero). @param {any} v */
const positive = (v) => (v !== null && v !== "" && Number(v) > 0 ? Number(v) : null);

/** The formula as saved (settings.json `sellFormula`, any part may be missing or wrong) -> a complete one.
 * @param {any} saved @returns {Formula} */
export function formulaOf(saved) {
  const rules = { ...DEFAULT_RULES, ...(saved?.rules || {}) };
  const suggest = String(saved?.suggest);
  return {
    levels: Object.fromEntries(
      FACTORS.map(({ id }) => {
        const level = saved?.levels?.[id];
        return [id, Object.hasOwn(LEVELS, String(level)) ? level : PRESETS.balanced[id]];
      }),
    ),
    rules: {
      rated: positive(rules.rated),
      boughtMonths: positive(rules.boughtMonths),
      minCost: positive(rules.minCost),
    },
    turnMonths: positive(saved?.turnMonths),
    suggest: Object.hasOwn(SUGGEST_FROM, suggest) ? suggest : DEFAULT_SUGGEST,
  };
}

/** The ready-made formula whose levels these are, or "". @param {Formula} formula */
export const presetOf = (formula) =>
  Object.keys(PRESETS).find((p) => FACTORS.every(({ id }) => PRESETS[p][id] === formula.levels[id])) || "";

/* ---------- what you're like as a player ---------- */

/** The share of a sorted list below a value, 0–1 (equal ones count half); 0.5 for the only one.
 * @param {number[]} sorted @param {number} v */
function rankIn(sorted, v) {
  const below = sorted.filter((x) => x < v).length;
  const same = sorted.filter((x) => x === v).length;
  return (below + same / 2) / (sorted.length || 1);
}

const sorted = (/** @type {number[]} */ list) => list.filter((x) => x > 0).sort((a, b) => a - b);
const perPlayOf = (/** @type {Row} */ r) => (r.cost > 0 && r.plays > 0 ? r.cost / r.plays : 0);
/** A game played three times in an evening had one turn: a play a game and day. @param {any[]} plays */
const turnsIn = (plays) => new Set(plays.map((p) => `${p.gameId}|${p.date}`)).size;

/**
 * What the factors compare a game with: { turnMonths, perYear (your pace: games' turns a year, 0: no plays), rating
 * (your average), counts (player count -> its share of your plays; null: too few), weight (what you play, by plays;
 * 0: not known), costs, boxes, plays, perPlay (your games' own, sorted) }.
 * @param {Row[]} rows your owned games @param {any[]} plays every play @param {any} items bgg.json's items
 * @param {string} today
 */
export function profileOf(rows, plays, items, today) {
  const ago = (/** @type {any} */ p) => daysBetween(p.date, today);
  const dated = plays.filter((p) => p.date && ago(p) >= 0);
  const oldest = dated.reduce((a, p) => Math.max(a, ago(p)), 0);
  // someone logging plays for a few months only: their pace is of those months (half a year at least)
  const days = clamp(oldest, PACE_DAYS / 4, PACE_DAYS);
  const recent = turnsIn(dated.filter((p) => ago(p) <= PACE_DAYS));
  // nothing in two years: the pace of all the years
  const perYear = recent ? (recent / days) * 365 : oldest ? (turnsIn(dated) / oldest) * 365 : 0;
  const turnMonths = perYear ? clamp((rows.length / perYear) * 12, TURN.min, TURN.max) : TURN.unknown;

  const late = dated.filter((p) => ago(p) <= TASTE_DAYS);
  const taste = late.length >= ENOUGH_PLAYS ? late : dated;
  const seated = taste.filter((p) => p.players > 0);
  /** @type {Map<number, number>} */
  const counts = new Map();
  for (const p of seated) counts.set(p.players, (counts.get(p.players) || 0) + 1 / seated.length);
  const weights = taste.map((p) => Number(items?.[p.gameId]?.ratings?.weight) || 0).filter((w) => w > 0);

  const ratings = rows.map((r) => Number(r.item.rating) || 0).filter((x) => x > 0);
  const mean = (/** @type {number[]} */ list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
  return {
    turnMonths: Math.round(turnMonths),
    perYear,
    rating: mean(ratings),
    counts: seated.length >= ENOUGH_PLAYS ? counts : null,
    weight: weights.length >= ENOUGH_PLAYS ? mean(weights) : 0,
    costs: sorted(rows.map((r) => r.cost)),
    boxes: sorted(rows.map((r) => r.box)),
    plays: sorted(rows.map((r) => r.plays)),
    perPlay: sorted(rows.map(perPlayOf)),
  };
}

/* ---------- the factors ---------- */

/** How well a game plays with n people, 0–1: BGG's voters recommend it (1), the box allows it (0.4), or not at all.
 * @param {any} it @param {number} n */
function suits(it, n) {
  const votes = [...(it.polls?.best || []), ...(it.polls?.recommended || [])];
  // a poll's "4+" is more than 4
  const voted = votes.some((v) => (String(v).endsWith("+") ? n > parseInt(v, 10) : Number(v) === n));
  if (voted) return 1;
  const lo = Number(it.minPlayers) || 0;
  const hi = Number(it.maxPlayers) || lo;
  if (!lo || n < lo || n > hi) return 0;
  return votes.length ? 0.4 : 1;
}

/**
 * Each factor of a game: its value and what the page says it with; value null: not known.
 * @type {Record<string, (r: Row, me: ReturnType<typeof profileOf>, turn: number, today: string) => { value: number | null } & Record<string, any>>}
 */
const MEASURES = {
  // half way after one turn missed, three quarters after two…; one never played waits since you bought it
  dust: (r, _me, turn, today) => {
    const since = r.lastPlayed || r.bought;
    if (!since) return { value: null };
    const months = Math.max(0, daysBetween(since, today)) / MONTH;
    return { value: 1 - 2 ** (-months / turn), months, played: !!r.lastPlayed };
  },
  // your average is the middle, 10 the bottom, 2.5 under your average the top
  rating: (r, me) => {
    const mine = Number(r.item.rating) || 0;
    if (!mine) return { value: null };
    const over = mine - me.rating;
    const value = over > 0 ? 0.5 - (0.5 * over) / Math.max(0.5, 10 - me.rating) : 0.5 - (0.5 * over) / RATING_FALL;
    return { value: clamp(value), mine, average: me.rating };
  },
  money: (r, me) => {
    if (!(r.cost > 0)) return { value: null };
    const above = me.costs.filter((c) => c < r.cost).length / me.costs.length;
    return { value: rankIn(me.costs, r.cost), cost: r.cost, above };
  },
  players: (r, me) => {
    const it = r.item;
    if (!me.counts || !(it.minPlayers || it.polls?.recommended?.length)) return { value: null };
    const fit = [...me.counts].reduce((a, [n, share]) => a + share * suits(it, n), 0);
    return { value: clamp(1 - fit), fit: clamp(fit) };
  },
  plays: (r, me) => (r.plays > 0 ? { value: 1 - rankIn(me.plays, r.plays), plays: r.plays } : { value: null }),
  perPlay: (r, me) => {
    const each = perPlayOf(r);
    return each ? { value: rankIn(me.perPlay, each), each } : { value: null };
  },
  weight: (r, me) => {
    const weight = Number(r.item.ratings?.weight) || 0;
    if (!weight || !me.weight) return { value: null };
    return { value: clamp(Math.abs(weight - me.weight) / 1.5), heavy: weight, usual: me.weight };
  },
  box: (r, me) => {
    if (!(r.box > 0)) return { value: null };
    return { value: rankIn(me.boxes, r.box), above: me.boxes.filter((b) => b < r.box).length / me.boxes.length };
  },
};

/** The factors that count for a game: the parts of Graal turned on, and a play where one is needed.
 * @param {Formula} formula @param {{ orders: boolean }} on @param {boolean} played */
const factorsFor = (formula, on, played) =>
  FACTORS.filter((f) => LEVELS[formula.levels[f.id]] && (on.orders || !f.orders) && (played || !f.played));

/** How much of the score each factor decides, in percent (so also its most points): { id: percent }, the ones that don't count left out.
 * @param {Formula} formula @param {{ orders: boolean }} on @param {boolean} played a game with plays, or one without */
export function shares(formula, on, played) {
  const list = factorsFor(formula, on, played);
  const all = list.reduce((a, f) => a + LEVELS[formula.levels[f.id]], 0);
  return Object.fromEntries(list.map((f) => [f.id, (LEVELS[formula.levels[f.id]] / all) * 100]));
}

/** Where each factor is neutral for you, in your numbers (0: not known): turn (months), rating (your average) and
 * lowest (the rating all for selling), cost, plays, perPlay (your middle game), players (how many you mostly play
 * with), weight (what you usually play: all for keeping).
 * @param {ReturnType<typeof profileOf>} me @param {Formula} formula */
export function yardsticks(me, formula) {
  const middle = (/** @type {number[]} */ list) => list[Math.floor(list.length / 2)] || 0;
  const [players] = [...(me.counts || [])].reduce((a, c) => (c[1] > a[1] ? c : a), [0, 0]);
  return {
    turn: formula.turnMonths || me.turnMonths,
    rating: me.rating,
    lowest: me.rating && Math.max(0, me.rating - RATING_FALL),
    cost: middle(me.costs),
    plays: middle(me.plays),
    perPlay: middle(me.perPlay),
    players,
    weight: me.weight,
  };
}

/** The rules protecting a game (ids of Formula.rules). @param {Row} r @param {Formula} formula
 * @param {{ orders: boolean }} on @param {string} today */
function guardsOf(r, { rules }, on, today) {
  const out = [];
  if (rules.rated && Number(r.item.rating) >= rules.rated) out.push("rated");
  if (on.orders && rules.boughtMonths && r.bought && daysBetween(r.bought, today) < rules.boughtMonths * MONTH)
    out.push("boughtMonths");
  if (on.orders && rules.minCost && r.cost > 0 && r.cost < rules.minCost) out.push("minCost");
  return out;
}

/* ---------- the list ---------- */

/**
 * Your games by how much speaks for selling them, highest first.
 * @param {Row[]} rows @param {ReturnType<typeof profileOf>} me @param {Formula} formula @param {{ orders: boolean }} on
 * @param {string} today @returns {Idea[]}
 */
export function scored(rows, me, formula, on, today) {
  const turn = formula.turnMonths || me.turnMonths;
  return rows
    .map((row) => {
      const most = shares(formula, on, row.plays > 0);
      // what counts most first, the same for every game; equal ones as in ⚙ What counts
      const ids = Object.keys(most).sort((a, b) => most[b] - most[a]);
      const parts = ids.map((id) => {
        const m = MEASURES[id](row, me, turn, today);
        const weight = most[id] / 100;
        return { ...m, id, weight, points: (m.value ?? 0.5) * weight * 100 };
      });
      const score = Math.round(parts.reduce((a, p) => a + p.points, 0));
      return { row, score, parts, guards: guardsOf(row, formula, on, today) };
    })
    .sort((a, b) => b.score - a.score || b.row.cost - a.row.cost || a.row.item.name.localeCompare(b.row.item.name));
}

/**
 * What the list shows: the games reaching your score, and when they are fewer than AT_LEAST the closest ones: the next
 * by score, then the ones only a rule keeps out. @param {Idea[]} ideas scored's
 * @returns {{ suggested: Idea[], closest: Idea[] }}
 */
export function suggestions(ideas, /** @type {number} */ score) {
  const free = ideas.filter((x) => !x.guards.length);
  const suggested = free.filter((x) => x.score >= score);
  const rest = [...free.slice(suggested.length), ...ideas.filter((x) => x.guards.length)];
  return { suggested, closest: rest.slice(0, Math.max(0, AT_LEAST - suggested.length)) };
}

/** How many games each choice of SUGGEST_FROM suggests. @param {Idea[]} ideas @returns {Record<string, number>} */
export const suggestCounts = (ideas) =>
  Object.fromEntries(Object.entries(SUGGEST_FROM).map(([id, from]) => [id, suggestions(ideas, from).suggested.length]));

/** How far from the middle a factor must be to be named as a reason. */
const CLEAR = 0.1;

/** What speaks most for selling a game (up to 3 factors, in the order of its parts: what counts most first), and the one thing most against it (or null).
 * @param {Idea} idea */
export function reasons({ parts }) {
  const pull = (/** @type {Part} */ p) => ((p.value ?? 0.5) - 0.5) * p.weight;
  const known = parts.filter((p) => p.value !== null && Math.abs(p.value - 0.5) >= CLEAR);
  const by = [...known].sort((a, b) => pull(b) - pull(a));
  const last = by[by.length - 1];
  const top = by.filter((p) => pull(p) > 0).slice(0, 3);
  return { sell: parts.filter((p) => top.includes(p)), keep: last && pull(last) < 0 ? last : null };
}

/* ---------- Keep ---------- */

/** The day a game kept today shows again. @param {string} today */
export function keepUntil(today) {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + KEEP_MONTHS);
  return d.toISOString().slice(0, 10);
}
