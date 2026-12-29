// @ts-check
// Games page · the filters: what each one holds, its ready choices and which games pass (pure; core/filters.js has the
// kinds and how they work, games-filters.js gives the games' facts and the words).
import { AVERAGE_PRESETS, DATE_PRESETS, LONG_AGO_PRESETS, inRange } from "../../core/filters.js";
import { STATUS_KEYS } from "./bgg-xml.js";
import { SLEEVED } from "./cards.js";

/** How something you had was sold (earnings/book.js saleOf): the Sale filter's values. */
export const SALE_HOW = ["gained", "lost", "unknown", "with", "none"];

/**
 * prices: only on tabs with prices. own: also for things that aren't a game with a row of its own (an expansion whose
 * game is in another tab, a universal upgrade).
 * @type {Record<string, import("../../core/filters.js").Def & { prices?: boolean, own?: boolean }>}
 */
export const FILTERS = {
  status: { kind: "list", values: STATUS_KEYS },
  insert: { kind: "range", feature: "inserts", picks: ["yes", "no"] },
  expansions: { kind: "range", picks: ["yes", "no"] },
  sleeves: { kind: "list", values: SLEEVED },
  bought: {
    kind: "range",
    type: "date",
    prices: true,
    own: true,
    picks: ["without", "with"],
    presets: DATE_PRESETS,
  },
  total: {
    kind: "range",
    type: "money",
    min: 0,
    step: "any",
    prices: true,
    own: true,
    picks: ["without", "with"],
    presets: AVERAGE_PRESETS,
  },
  sale: { kind: "list", values: SALE_HOW, prices: true, own: true },
  soldOn: { kind: "range", type: "date", prices: true, own: true, presets: DATE_PRESETS },
  costPerPlay: { kind: "range", type: "money", min: 0, step: "any", prices: true },
  rating: { kind: "range", type: "number", min: 1, max: 10, step: 0.1, picks: ["none"] },
  bggRating: { kind: "range", type: "number", min: 1, max: 10, step: 0.1 },
  plays: { kind: "range", type: "number", min: 0, step: 1, whole: true, presets: { never: () => ({ to: "0" }) } },
  lastPlayed: { kind: "range", type: "date", presets: LONG_AGO_PRESETS },
  players: { kind: "players", min: 1, step: 1, whole: true, hows: ["can", "recommended", "best"] },
  playTime: { kind: "range", type: "number", min: 0, step: 5, whole: true },
  weight: {
    kind: "range",
    type: "number",
    min: 1,
    max: 5,
    step: 0.1,
    presets: { light: () => ({ to: "2" }), medium: () => ({ from: "2", to: "3" }), heavy: () => ({ from: "3" }) },
  },
  mechanic: { kind: "list", search: true },
  category: { kind: "list", search: true },
  designer: { kind: "list", search: true },
  publisher: { kind: "list", search: true },
  language: { kind: "list" },
};

/** The Filters panel's categories: one is shown at a time. */
export const GROUPS = [
  { id: "buying", filters: ["bought", "total", "costPerPlay"] },
  { id: "selling", filters: ["sale", "soldOn"] },
  { id: "plays", filters: ["plays", "lastPlayed"] },
  { id: "players", filters: ["players", "playTime", "weight"] },
  { id: "ratings", filters: ["rating", "bggRating"] },
  { id: "collection", filters: ["status", "insert", "sleeves", "expansions", "language"] },
  { id: "about", filters: ["mechanic", "category", "designer", "publisher"] },
];

/** BGG's player counts of a poll hold one ("4", or "4+": more than 4). @param {string[] | undefined} counts @param {number} n */
const hasCount = (counts, n) =>
  (counts || []).some((c) => (String(c).endsWith("+") ? n > parseInt(c, 10) : Number(c) === n));

/** @param {any} it a BGG game @param {number} n @param {string} how */
export function fitsPlayers(it, n, how) {
  if (how === "best") return hasCount(it.polls?.best, n);
  if (how === "recommended") return hasCount(it.polls?.recommended, n) || hasCount(it.polls?.best, n);
  const min = it.minPlayers || it.maxPlayers;
  const max = it.maxPlayers || it.minPlayers;
  return !!max && n >= min && n <= max;
}

/** The values of a list filter a game has. @param {string} id @param {any} it @returns {string[]} */
export function valuesOf(id, it) {
  if (id === "mechanic") return it.mechanics || [];
  if (id === "category") return it.categories || [];
  if (id === "designer") return it.designers || [];
  if (id === "publisher") return it.publishers || [];
  // the edition you chose on BGG, of any copy you have
  return [...new Set((it.copies || []).flatMap((/** @type {any} */ c) => c.edition?.langs || []))];
}

/**
 * What the filters look at in a row; games-filters.js works each out only when a filter asks.
 * @typedef {{ item: any, statuses: string[], insert: boolean, sleeved: string, expansions: boolean, date: string, lacksDate: boolean,
 *   sale: { how: string, at: string } | null, lacksPrice: boolean, total: number | null, plays: number, lastPlayed: string }} Row
 */

/** @type {Record<string, (v: any, row: Row) => boolean>} (a list without one: valuesOf) */
export const TESTS = {
  status: (v, row) => row.statuses.some((s) => v.includes(s)),
  insert: (v, row) => row.insert === (v.pick === "yes"),
  sleeves: (v, row) => v.includes(row.sleeved),
  expansions: (v, row) => row.expansions === (v.pick === "yes"),
  bought: (v, row) => (v.pick ? row.lacksDate === (v.pick === "without") : inRange(row.date, v)),
  total: (v, row) => (v.pick ? row.lacksPrice === (v.pick === "without") : inRange(row.total, v)),
  sale: (v, row) => !!row.sale && v.includes(row.sale.how),
  soldOn: (v, row) => inRange(row.sale?.at || null, v),
  // a game never played has cost all of it so far
  costPerPlay: (v, row) => row.total !== null && inRange(row.total / Math.max(1, row.plays), v),
  rating: (v, row) => (v.pick ? !row.item.rating : inRange(row.item.rating || null, v)),
  bggRating: (v, row) => inRange(row.item.ratings?.average || null, v),
  plays: (v, row) => inRange(row.plays, v),
  // "not since…" is true of a game never played too
  lastPlayed: (v, row) => (row.lastPlayed ? inRange(row.lastPlayed, v) : !v.from),
  players: (v, row) => fitsPlayers(row.item, Number(v.n), v.how),
  // the longest BGG says it takes: "up to 60 minutes" leaves out a 45–90 minute game
  playTime: (v, row) => inRange(row.item.maxPlayTime || row.item.minPlayTime || null, v),
  weight: (v, row) => inRange(row.item.ratings?.weight || null, v),
};
