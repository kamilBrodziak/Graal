// @ts-check
// Games page · the filters: what each one holds, its ready choices and which games pass (pure; games-filters.js gives
// it the games' facts and the words). A filter's value, by `kind`:
//   list     an array of values: a game with any of them passes
//   range    { pick, from, to }: a choice ("without a date"), or from – to, both ends included, either may be empty
//   players  { n, how }: a player count, and whether the game can be played with it, or is recommended / best with it
// A preset (PRESETS) is a choice that fills the range in ("This year"): on for as long as the range says the same.

/**
 * kind: above. type: a range's values. whole: no fractions. search: its values are found by typing (too many to list). prices: only on tabs
 * with prices. feature: the part of Graal it belongs to (Settings › Features). own: also for things that aren't a game
 * with a row of its own (an expansion whose game is in another tab, a universal upgrade). picks / presets: the choices.
 * @type {Record<string, { kind: "list" | "range" | "players", type?: "date" | "money" | "number", min?: number, max?: number,
 *   step?: number | "any", whole?: boolean, search?: boolean, prices?: boolean, feature?: string, own?: boolean, picks?: string[], presets?: string[] }>}
 */
export const FILTERS = {
  status: { kind: "list" },
  insert: { kind: "range", feature: "inserts", picks: ["yes", "no"] },
  expansions: { kind: "range", picks: ["yes", "no"] },
  bought: {
    kind: "range",
    type: "date",
    prices: true,
    own: true,
    picks: ["without", "with"],
    presets: ["thisYear", "lastYear", "last12"],
  },
  total: {
    kind: "range",
    type: "money",
    min: 0,
    step: "any",
    prices: true,
    own: true,
    picks: ["without", "with"],
    presets: ["over", "under"],
  },
  costPerPlay: { kind: "range", type: "money", min: 0, step: "any", prices: true },
  rating: { kind: "range", type: "number", min: 1, max: 10, step: 0.1, picks: ["none"] },
  bggRating: { kind: "range", type: "number", min: 1, max: 10, step: 0.1 },
  plays: { kind: "range", type: "number", min: 0, step: 1, whole: true, presets: ["never"] },
  lastPlayed: { kind: "range", type: "date", presets: ["not6", "not12"] },
  players: { kind: "players", min: 1, step: 1, whole: true },
  playTime: { kind: "range", type: "number", min: 0, step: 5, whole: true },
  weight: { kind: "range", type: "number", min: 1, max: 5, step: 0.1, presets: ["light", "medium", "heavy"] },
  mechanic: { kind: "list", search: true },
  category: { kind: "list", search: true },
  designer: { kind: "list", search: true },
  publisher: { kind: "list", search: true },
  language: { kind: "list" },
};

/** The Filters panel's categories: one is shown at a time. */
export const GROUPS = [
  { id: "buying", filters: ["bought", "total", "costPerPlay"] },
  { id: "plays", filters: ["plays", "lastPlayed"] },
  { id: "players", filters: ["players", "playTime", "weight"] },
  { id: "ratings", filters: ["rating", "bggRating"] },
  { id: "collection", filters: ["status", "insert", "expansions", "language"] },
  { id: "about", filters: ["mechanic", "category", "designer", "publisher"] },
];

/** How a player count must suit a game. */
export const PLAYER_FITS = ["can", "recommended", "best"];

/** A filter that's off. @param {string} id @returns {any} */
export const emptyFilter = (id) =>
  ({ list: () => [], range: () => ({ pick: "", from: "", to: "" }), players: () => ({ n: "", how: "can" }) })[
    FILTERS[id].kind
  ]();

/** Every filter, off. @returns {Record<string, any>} */
export const emptyFilters = () => Object.fromEntries(Object.keys(FILTERS).map((id) => [id, emptyFilter(id)]));

/**
 * What's wrong with what was typed in a filter: { kind: "min" | "max" (outside its limits: limit) | "whole" (a
 * fraction) | "order" (from is after to), limit?, at: the fields it's about }, or null when it's fine.
 * @param {string} id @param {any} v
 * @returns {{ kind: "min" | "max" | "whole" | "order", limit?: number, at: string[] } | null}
 */
export function problemOf(id, v) {
  if (Array.isArray(v)) return null;
  const { type, min, max, whole } = FILTERS[id];
  const at = ["from", "to", "n"].filter((k) => v[k]);
  if (type !== "date") {
    const below = at.filter((k) => min !== undefined && Number(v[k]) < min);
    if (below.length) return { kind: "min", limit: min, at: below };
    const above = at.filter((k) => max !== undefined && Number(v[k]) > max);
    if (above.length) return { kind: "max", limit: max, at: above };
    const parts = at.filter((k) => whole && !Number.isInteger(Number(v[k])));
    if (parts.length) return { kind: "whole", at: parts };
  }
  const reversed = v.from && v.to && (type === "date" ? v.from > v.to : Number(v.from) > Number(v.to));
  return reversed ? { kind: "order", at: ["from", "to"] } : null;
}

/** A filter filters something: it's set, and to something possible (problemOf). @param {string} id @param {any} v */
export const isOn = (id, v) =>
  Array.isArray(v) ? v.length > 0 : !!(v.pick || v.from || v.to || v.n) && !problemOf(id, v);

/** The date `n` months before a day (the month's last day when it has no such day). @param {string} iso @param {number} n */
export function monthsBefore(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 - n, 1));
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, days));
  return first.toISOString().slice(0, 10);
}

/**
 * The range a preset stands for; null when there's none (no average without prices). now.today: "2026-05-04";
 * now.average: the tab's average total.
 * @param {string} id @param {string} preset @param {{ today: string, average: number }} now
 * @returns {{ from: string, to: string } | null}
 */
export function presetRange(id, preset, now) {
  const year = Number(now.today.slice(0, 4));
  const average = () => (now.average > 0 ? String(Math.round(now.average * 100) / 100) : "");
  /** @type {Record<string, () => { from: string, to: string }>} */
  const ranges = {
    "bought.thisYear": () => ({ from: `${year}-01-01`, to: `${year}-12-31` }),
    "bought.lastYear": () => ({ from: `${year - 1}-01-01`, to: `${year - 1}-12-31` }),
    "bought.last12": () => ({ from: monthsBefore(now.today, 12), to: "" }),
    "total.over": () => ({ from: average(), to: "" }),
    "total.under": () => ({ from: "", to: average() }),
    "plays.never": () => ({ from: "", to: "0" }),
    "lastPlayed.not6": () => ({ from: "", to: monthsBefore(now.today, 6) }),
    "lastPlayed.not12": () => ({ from: "", to: monthsBefore(now.today, 12) }),
    "weight.light": () => ({ from: "", to: "2" }),
    "weight.medium": () => ({ from: "2", to: "3" }),
    "weight.heavy": () => ({ from: "3", to: "" }),
  };
  const r = ranges[`${id}.${preset}`]?.();
  return r && (r.from || r.to) ? r : null;
}

/** A choice of a filter is the one it's on. @param {string} id @param {any} v @param {string} choice @param {{ today: string, average: number }} now */
export function isChosen(id, v, choice, now) {
  if (Array.isArray(v)) return v.includes(choice);
  if (!FILTERS[id].presets?.includes(choice)) return v.pick === choice;
  const r = presetRange(id, choice, now);
  return !!r && !v.pick && v.from === r.from && v.to === r.to;
}

/**
 * A filter's value with a choice turned on or off: a list gains or loses it, a range has one choice at a time.
 * @param {string} id @param {any} v @param {string} choice @param {boolean} on @param {{ today: string, average: number }} now
 */
export function withChoice(id, v, choice, on, now) {
  if (Array.isArray(v)) return on ? [...v.filter((x) => x !== choice), choice] : v.filter((x) => x !== choice);
  if (!on) return emptyFilter(id);
  if (FILTERS[id].presets?.includes(choice))
    return { pick: "", ...(presetRange(id, choice, now) || { from: "", to: "" }) };
  return { pick: choice, from: "", to: "" };
}

/** @param {any} value @param {any} v a range's value; a game without the value passes no range */
function inRange(value, { from, to }) {
  if (value === null || value === undefined || value === "") return false;
  // dates are ISO texts, in order as they are
  if (typeof value === "string") return (!from || value >= from) && (!to || value <= to);
  return (from === "" || value >= Number(from)) && (to === "" || value <= Number(to));
}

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
 * @typedef {{ item: any, statuses: string[], insert: boolean, expansions: boolean, date: string, lacksDate: boolean,
 *   lacksPrice: boolean, total: number | null, plays: number, lastPlayed: string }} Row
 */

/** @type {Record<string, (v: any, row: Row) => boolean>} */
const TESTS = {
  status: (v, row) => row.statuses.some((s) => v.includes(s)),
  insert: (v, row) => row.insert === (v.pick === "yes"),
  expansions: (v, row) => row.expansions === (v.pick === "yes"),
  bought: (v, row) => (v.pick ? row.lacksDate === (v.pick === "without") : inRange(row.date, v)),
  total: (v, row) => (v.pick ? row.lacksPrice === (v.pick === "without") : inRange(row.total, v)),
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

/** A row passes every filter that's on among `ids`. @param {Record<string, any>} filters @param {string[]} ids @param {Row} row */
export const passes = (filters, ids, row) =>
  ids.every((id) => {
    const v = filters[id];
    if (!isOn(id, v)) return true;
    return TESTS[id] ? TESTS[id](v, row) : valuesOf(id, row.item).some((x) => v.includes(x));
  });
