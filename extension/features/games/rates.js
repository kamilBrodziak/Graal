// @ts-check
// Exchange rates for the Games page: NBP's average rates (table A, PLN per unit; api.nbp.pl, free, no key).
// A price is converted with the rate of its purchase date; NBP has no rates on weekends and holidays, so
// a date gets the last working day before it (as Polish accounting does). Prices without a date use
// today's rate. Rates are cached in rates.json in the config folder, so each date is fetched once.
//
// rates.json: { source, days: { "2024-05-02": { EUR: 4.3323, USD: 4.0474, … } },
//               asked: { "2024-05-04": "2024-05-02" } }  (requested date -> the working day whose rates apply)
import { fetchTimeout } from "../../core/net.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

export const NBP_API = "https://api.nbp.pl/api/exchangerates";
export const ALL_CURRENCIES = [
  "PLN",
  "EUR",
  "USD",
  "GBP",
  "CHF",
  "CZK",
  "SEK",
  "NOK",
  "DKK",
  "HUF",
  "CAD",
  "AUD",
  "JPY",
  "CNY",
];

export function emptyRates() {
  return { source: "NBP, table A (average rates)", days: {}, asked: {} };
}

export const isoDay = (d = new Date()) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const validDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));

/** PLN per unit of `code` on `date` (a purchase date, or today), or null when not fetched yet. */
export function rateOn(db, code, date) {
  const c = String(code || "PLN").toUpperCase();
  if (c === "PLN") return 1;
  const eff = db?.asked?.[date] ?? (db?.days?.[date] ? date : undefined);
  return eff ? (db.days[eff]?.[c] ?? null) : null;
}

/** Dates (of prices in other currencies than PLN) whose rates aren't known yet. */
export function missingDates(db, dates) {
  return [...new Set(dates.filter(validDay))].filter((d) => !(d in (db.asked || {})) && !db.days?.[d]).sort();
}

/** Windows of [date-10, date], merged and split into NBP's 93-day maximum. */
export function windows(dates) {
  const out = [];
  for (const d of [...dates].sort()) {
    const from = addDays(d, -10);
    const last = out[out.length - 1];
    if (last && from <= addDays(last[1], 1) && (Date.parse(d) - Date.parse(last[0])) / 864e5 <= 92) last[1] = d;
    else out.push([from, d]);
  }
  return out;
}

/** Add NBP tables ([{ effectiveDate, rates: [{ code, mid }] }]) to the db. */
export function addTables(db, tables) {
  for (const t of tables || [])
    db.days[t.effectiveDate] = Object.fromEntries((t.rates || []).map((r) => [r.code, r.mid]));
}

/** For each asked date: the last working day on or before it that the db has (null when none). */
export function resolveAsked(db, dates) {
  const known = Object.keys(db.days).sort();
  for (const d of dates) {
    let eff = null;
    for (const k of known) if (k <= d) eff = k;
    // only trust it when it's within the 10 days fetched before d (else it's from another window)
    db.asked[d] = eff && (Date.parse(d) - Date.parse(eff)) / 864e5 <= 10 ? eff : null;
  }
}

/**
 * Fetch the rates for these dates from NBP and add them to the db (mutates it). Returns how many
 * requests were made. fetchFn is injectable for tests. A date NBP has nothing for is remembered as null.
 */
export async function fetchRates(db, dates, fetchFn = fetchTimeout) {
  const todo = missingDates(db, dates);
  if (!todo.length) return 0;
  let requests = 0;
  for (const [from, to] of windows(todo)) {
    const res = await fetchFn(`${NBP_API}/tables/a/${from}/${to}/?format=json`, {
      headers: { Accept: "application/json" },
    });
    requests++;
    if (res.status === 404) continue; // no table in that range (e.g. before 2002)
    if (!res.ok) throw new Error(format(labels.http, { status: res.status }));
    addTables(db, await res.json());
  }
  resolveAsked(db, todo);
  return requests;
}

/**
 * A converter: (amount, from, to, date) -> { value, exact } using the db's rate for the date (today when
 * there's no date) and the manual rates from Settings when the db has none (exact = false then).
 */
export function converter(db, fallback = {}) {
  const today = isoDay();
  const rate = (code, date) => {
    const c = String(code || "PLN").toUpperCase();
    const r = rateOn(db, c, validDay(date) ? date : today);
    return r !== null ? { r, exact: true } : { r: c === "PLN" ? 1 : Number(fallback[c]) || 1, exact: c === "PLN" };
  };
  return (amount, from, to, date) => {
    const a = Number(amount);
    if (!isFinite(a)) return { value: 0, exact: true };
    if (String(from || "PLN").toUpperCase() === String(to || "PLN").toUpperCase()) return { value: a, exact: true };
    const f = rate(from, date);
    const t = rate(to, date);
    return { value: (a * f.r) / t.r, exact: f.exact && t.exact };
  };
}
