// @ts-check
// Filters of a page with a list: what a filter can hold, its ready choices, what's wrong with what was typed, which
// rows pass, and saved sets of filters read back (pure; app/page-filters.js gives them their words and the page's
// data). A page defines its own (`defs`: id -> Def). A filter's value, by `kind`:
//   list     an array of values: a row with any of them passes
//   range    { pick, from, to }: a choice ("Without date") or a preset ("This year"), or from – to, both ends
//            included, either may be empty
//   players  { n, how }: a player count, and how well a game suits it
// A preset is kept by its name, never by the range it stands for: "This year" is always the current year, in a saved
// set too.

/**
 * What presets are worked out from: today ("2026-05-04") and the average amount of the page's list (0: none).
 * @typedef {{ today: string, average?: number }} Now
 */
/**
 * type: a range's values. whole: no fractions. picks: a range's choices that aren't a range; presets: the ones that are
 * (null: it can't be said now, no average without prices). values: the only ones a list can have (else: whatever the
 * data has). search: a list's values are found by typing (too many to list). hows: how a player count can suit.
 * feature: the part of Graal it belongs to (Settings › Features).
 * @typedef {{ kind: "list" | "range" | "players", type?: "date" | "money" | "number", min?: number, max?: number,
 *   step?: number | "any", whole?: boolean, search?: boolean, picks?: string[], values?: string[], hows?: string[],
 *   presets?: Record<string, (now: Now) => { from?: string, to?: string } | null>, feature?: string }} Def
 */

/** The date `n` months before a day (the month's last day when it has no such day). @param {string} iso @param {number} n */
export function monthsBefore(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 - n, 1));
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, days));
  return first.toISOString().slice(0, 10);
}

/** @param {(year: number) => number} f */
const wholeYear = (f) => (/** @type {Now} */ now) => {
  const y = f(Number(now.today.slice(0, 4)));
  return { from: `${y}-01-01`, to: `${y}-12-31` };
};
/** Presets of a date something happened on. */
export const DATE_PRESETS = {
  thisYear: wholeYear((y) => y),
  lastYear: wholeYear((y) => y - 1),
  last12: (/** @type {Now} */ now) => ({ from: monthsBefore(now.today, 12) }),
};
/** Presets of a date something last happened on: long ago. */
export const LONG_AGO_PRESETS = {
  not6: (/** @type {Now} */ now) => ({ to: monthsBefore(now.today, 6) }),
  not12: (/** @type {Now} */ now) => ({ to: monthsBefore(now.today, 12) }),
};
const average = (/** @type {Now} */ now) => String(Math.round((now.average || 0) * 100) / 100);
/** Presets of an amount compared with the list's average. */
export const AVERAGE_PRESETS = {
  over: (/** @type {Now} */ now) => (now.average ? { from: average(now) } : null),
  under: (/** @type {Now} */ now) => (now.average ? { to: average(now) } : null),
};

/** A filter that's off. @param {Def} def @returns {any} */
export const emptyFilter = (def) =>
  ({
    list: () => [],
    range: () => ({ pick: "", from: "", to: "" }),
    players: () => ({ n: "", how: def.hows?.[0] || "" }),
  })[def.kind]();

/** Every filter, off. @param {Record<string, Def>} defs @returns {Record<string, any>} */
export const emptyFilters = (defs) => Object.fromEntries(Object.entries(defs).map(([id, d]) => [id, emptyFilter(d)]));

/** A choice filling the range in ("This year"). @param {Def} def @param {string} choice */
export const isPreset = (def, choice) => !!choice && Object.hasOwn(def.presets || {}, choice);

/**
 * A filter's value with a preset turned into its range now; the others as they are.
 * @param {Def} def @param {any} v @param {Now} now
 */
export function resolved(def, v, now) {
  if (Array.isArray(v) || !isPreset(def, v.pick)) return v;
  return { pick: "", from: "", to: "", ...def.presets?.[v.pick](now) };
}

/**
 * What's wrong with what was typed in a filter: { kind: "min" | "max" (outside its limits: limit) | "whole" (a
 * fraction) | "order" (from is after to), limit?, at: the fields it's about }, or null when it's fine.
 * @param {Def} def @param {any} v
 * @returns {{ kind: "min" | "max" | "whole" | "order", limit?: number, at: string[] } | null}
 */
export function problemOf(def, v) {
  if (Array.isArray(v)) return null;
  const { type, min, max, whole } = def;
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

/** A filter filters something: it's set, and to something possible. @param {Def} def @param {any} v @param {Now} now */
export function isOn(def, v, now) {
  if (Array.isArray(v)) return v.length > 0;
  const r = resolved(def, v, now);
  return !!(r.pick || r.from || r.to || r.n) && !problemOf(def, r);
}

/** A choice of a filter is the one it's on. @param {any} v @param {string} choice */
export const isChosen = (v, choice) => (Array.isArray(v) ? v.includes(choice) : v.pick === choice);

/**
 * A filter's value with a choice turned on or off: a list gains or loses it, a range has one choice at a time.
 * @param {Def} def @param {any} v @param {string} choice @param {boolean} on
 */
export function withChoice(def, v, choice, on) {
  if (Array.isArray(v)) return on ? [...v.filter((x) => x !== choice), choice] : v.filter((x) => x !== choice);
  return on ? { pick: choice, from: "", to: "" } : emptyFilter(def);
}

/** @param {any} value @param {any} v a range's value; a row without the value passes no range */
export function inRange(value, { from, to }) {
  if (value === null || value === undefined || value === "") return false;
  // dates are ISO texts, in order as they are
  if (typeof value === "string") return (!from || value >= from) && (!to || value <= to);
  return (from === "" || value >= Number(from)) && (to === "" || value <= Number(to));
}

/**
 * The test a row must pass: every filter that's on among `ids`. tests: a filter's own test, (its value, the row) ->
 * passes; a list without one looks in valuesOf(id, row).
 * @template Row
 * @param {{ defs: Record<string, Def>, tests: Record<string, (v: any, row: Row) => boolean>,
 *   valuesOf?: (id: string, row: Row) => string[] }} page
 * @param {Record<string, any>} filters @param {string[]} ids @param {Now} now
 * @returns {(row: Row) => boolean}
 */
export function matcher({ defs, tests, valuesOf = () => [] }, filters, ids, now) {
  const on = ids
    .filter((id) => isOn(defs[id], filters[id], now))
    .map((id) => ({ id, v: resolved(defs[id], filters[id], now) }));
  return (row) =>
    on.every(({ id, v }) => (tests[id] ? tests[id](v, row) : valuesOf(id, row).some((x) => v.includes(x))));
}

/* ---------- saved sets ---------- */

const text = (/** @type {any} */ x) => (typeof x === "string" ? x : typeof x === "number" ? String(x) : "");

/** A saved filter's value as the filter is today; null when it can't have it any more. @param {Def} def @param {any} v */
function readValue(def, v) {
  if (def.kind === "list") {
    const list = (Array.isArray(v) ? v : []).filter(
      (x) => typeof x === "string" && (!def.values || def.values.includes(x)),
    );
    return list.length ? list : null;
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  if (def.kind === "players") {
    const out = { n: text(v.n), how: v.how };
    return out.n && isFinite(Number(out.n)) && def.hows?.includes(out.how) && !problemOf(def, out) ? out : null;
  }
  if (v.pick) return def.picks?.includes(v.pick) || isPreset(def, v.pick) ? { pick: v.pick, from: "", to: "" } : null;
  const out = { pick: "", from: text(v.from), to: text(v.to) };
  const ends = [out.from, out.to].filter(Boolean);
  const right = (/** @type {string} */ x) =>
    def.type === "date" ? /^\d{4}-\d\d-\d\d$/.test(x) : !!def.type && isFinite(Number(x));
  return ends.length && ends.every(right) && !problemOf(def, out) ? out : null;
}

/**
 * A saved set's filters as the page has them today: a filter that's gone (or renamed), a choice it no longer has and
 * a value it can't have are left out, the rest stay.
 * @param {Record<string, Def>} defs @param {any} saved id -> value @returns {Record<string, any>}
 */
export function readFilters(defs, saved) {
  /** @type {Record<string, any>} */
  const out = {};
  if (!saved || typeof saved !== "object") return out;
  // in the page's order, whatever the file's
  for (const [id, def] of Object.entries(defs)) {
    const v = Object.hasOwn(saved, id) ? readValue(def, saved[id]) : null;
    if (v) out[id] = v;
  }
  return out;
}
