// @ts-check
// Stats page · counting things up: totals per key (a shop, a player count, a category) and per period (years, the
// last twelve months), the shapes the page's lists and columns draw.

/**
 * Sums per key, largest first: [{ key, value, count }]. `keysOf` may give several keys (a game's categories) or none.
 * @template T
 * @param {T[]} list @param {(x: T) => string | string[] | null | undefined} keysOf @param {(x: T) => number} [valueOf]
 */
export function tally(list, keysOf, valueOf = () => 1) {
  /** @type {Map<string, { key: string, value: number, count: number }>} */
  const by = new Map();
  for (const x of list) {
    const keys = keysOf(x);
    for (const key of Array.isArray(keys) ? keys : keys === null || keys === undefined ? [] : [keys]) {
      const row = by.get(key) || by.set(key, { key, value: 0, count: 0 }).get(key);
      row.value += valueOf(x);
      row.count++;
    }
  }
  return [...by.values()].sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));
}

/** A date's month ("2026-03") and year ("2026"); "" without a date. @param {string} [date] */
export const monthOf = (date) => (/^\d{4}-\d{2}/.test(date || "") ? String(date).slice(0, 7) : "");
export const yearOf = (date) => (/^\d{4}/.test(date || "") ? String(date).slice(0, 4) : "");

/**
 * Values per year, from the first year with one to `now`'s (years without any stay, as 0): [{ key, value }].
 * @template T
 * @param {T[]} list @param {(x: T) => string} dateOf @param {(x: T) => number} [valueOf] @param {Date} [now]
 */
export function perYear(list, dateOf, valueOf = () => 1, now = new Date()) {
  const by = new Map();
  for (const x of list) {
    const y = yearOf(dateOf(x));
    if (y) by.set(y, (by.get(y) || 0) + valueOf(x));
  }
  if (!by.size) return [];
  const first = Math.min(...[...by.keys()].map(Number));
  const last = Math.max(now.getFullYear(), ...[...by.keys()].map(Number));
  const out = [];
  for (let y = first; y <= last; y++) out.push({ key: String(y), value: by.get(String(y)) || 0 });
  return out;
}

/**
 * Values in each of the last `n` months up to `now`'s, oldest first: [{ key: "2026-03", value }].
 * @template T
 * @param {T[]} list @param {(x: T) => string} dateOf @param {(x: T) => number} [valueOf] @param {Date} [now] @param {number} [n]
 */
export function perMonth(list, dateOf, valueOf = () => 1, now = new Date(), n = 12) {
  const keys = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const by = new Map(keys.map((k) => [k, 0]));
  for (const x of list) {
    const m = monthOf(dateOf(x));
    if (by.has(m)) by.set(m, by.get(m) + valueOf(x));
  }
  return keys.map((key) => ({ key, value: by.get(key) }));
}

/** Days between two dates ("2026-01-31" or Date). @param {string | Date} from @param {string | Date} to */
export const daysBetween = (from, to) => Math.floor((+new Date(to) - +new Date(from)) / 86400000);
