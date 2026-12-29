// @ts-check
// Earnings · what you earned (the config folder's earnings.json): sales recorded without an offer, tips, and up to when
// PayPal's reports were read – and the figures the page shows. Sales of your offers stay with them (sell.json); here
// they're only listed beside the others.
//   { sales: { <id>: { id, at, what, name, ref, model, count, amount, paid, currency, note,
//     parts: what went with a game: [{ id, name, qty }], follows: your collection follows it (sales from before don't) } },
//     tips: { <id>: { id, at, gross, fee, net, currency, text, by, model, refunds } }, readTo, dateOrder }
//   a sale's amount and paid are for all of it (paid: what it cost you; null: not known). A tip: from PayPal (`text`:
//   what it was for, as the donor saw it; refunds: { <id>: the refund's net, below 0 }) or typed in (`by`: where it came through).
import { salesOf, partsOf, onlyItem, gameItem, wentIn } from "../sell/stock.js";
import { offerName } from "../sell/offers.js";
import { readTipName } from "../models/tips.js";
import { monthOf, yearOf, tally } from "../stats/tally.js";

/** What you can sell without an offer: an offer's types, and anything else. */
export const SALE_KINDS = ["game", "expansion", "accessories", "insert", "other"];

/** @typedef {(amount: number, from: string, to: string, date: string) => number} Convert */
/** @typedef {{ key: string, id: string, offer: string, at: string, what: string, name: string, count: number,
 *   amount: number | null, paid: number | null, currency: string, note: string,
 *   parts: string[], kept: string[], ref: string, with: string[] }} SaleRow (ref: the thing sold in bgg.json, with: the ids of what went with it; what went with a game sold, and what of its offer you kept) */

export const emptyBook = () => ({ sales: {}, tips: {}, readTo: "", dateOrder: "" });

const num = (/** @type {any} */ v) =>
  v === null || v === undefined || v === "" || !isFinite(Number(v)) ? null : Number(v);
const newest = (/** @type {{ at: string }} */ a, /** @type {{ at: string }} */ b) => b.at.localeCompare(a.at);

/**
 * Every sale, newest first: the copies your offers sold and the ones recorded without an offer.
 * @param {any[]} offers @param {Record<string, any>} sales @param {string} main your currency (an offer without one)
 * @param {(x: any) => string} [nameOf] what something that went is called ("": not shown, an insert while its part of Graal is off)
 * @param {(sale: any, offer: any) => number | null} [costOf] what a sale cost you (default: what it was saved with)
 * @returns {SaleRow[]}
 */
export function saleRows(offers, sales, main, costOf = (s) => num(s.paid), nameOf = (x) => x.name) {
  const times = (/** @type {{ name: string, qty?: number }} */ x) =>
    Number(x.qty) > 1 ? `${x.qty} × ${nameOf(x)}` : nameOf(x);
  const ofOffers = offers.flatMap((o) =>
    salesOf(o).map((s) => ({
      key: `${o.id}:${s.id}`,
      id: s.id,
      offer: o.id,
      at: String(s.at || ""),
      what: o.type || "game",
      name: offerName(o),
      count: (onlyItem(o) && wentIn(o, s)[0]?.qty) || 1,
      amount: num(s.amount),
      paid: costOf(s, o),
      currency: o.price?.currency || main,
      note: "",
      parts: wentIn(o, s)
        .filter((x) => x.id !== onlyItem(o)?.id && nameOf(x))
        .map(times),
      kept: partsOf(o)
        .filter((x) => nameOf(x) && !wentIn(o, s).some((w) => w.id === x.id))
        .map(nameOf),
      ref: gameItem(o)?.ref || onlyItem(o)?.ref || (gameItem(o) && o.bggId) || "",
      with: wentIn(o, s)
        .filter((x) => x.ref && x.id !== onlyItem(o)?.id)
        .map((x) => String(x.ref)),
    })),
  );
  const own = Object.values(sales || {}).map((s) => ({
    key: s.id,
    id: s.id,
    offer: "",
    at: String(s.at || ""),
    what: s.what || "other",
    name: s.name || "",
    count: Number(s.count) || 1,
    amount: num(s.amount),
    paid: costOf(s, null),
    currency: s.currency || main,
    note: s.note || "",
    parts: (s.parts || []).filter(nameOf).map(times),
    kept: [],
    ref: s.what === "insert" ? "" : s.ref || "",
    with: (s.parts || []).map((/** @type {any} */ x) => String(x.id)),
  }));
  return [...ofOffers, ...own].sort(newest);
}

/**
 * How a thing you had was sold, of the sales' rows, in `currency`; `kids`: what's in its row on the Games page, whose own
 * sales count too. how: "gained" | "lost" | "unknown" (its cost or price isn't known) | "with" (it went with `name`) |
 * "none" (no sale of it is recorded).
 * @param {SaleRow[]} rows @param {string} id @param {string[]} kids @param {string} currency @param {Convert} convert
 * @returns {{ how: string, at: string, sold: number | null, gain: number | null, name: string }}
 */
export function saleOf(rows, id, kids, currency, convert) {
  const out = { how: "none", at: "", sold: null, gain: null, name: "" };
  const own = rows.filter((r) => r.ref === id);
  if (!own.length) {
    const other = rows.find((r) => r.with.includes(id));
    return other ? { ...out, how: "with", at: other.at, name: other.name } : out;
  }
  const all = [...own, ...rows.filter((r) => r.ref && r.ref !== id && kids.includes(r.ref))];
  const sum = (/** @type {(r: SaleRow) => number | null} */ of) => {
    const known = all.filter((r) => of(r) !== null);
    return known.length ? known.reduce((a, r) => a + convert(of(r) ?? 0, r.currency, currency, r.at), 0) : null;
  };
  // a gain only when every sale's is known: else it'd be of some of them
  const gain = all.every((r) => gainOf(r) !== null) ? sum(gainOf) : null;
  const how = gain === null ? "unknown" : gain < 0 ? "lost" : "gained";
  return { ...out, how, at: all.reduce((a, r) => (r.at > a ? r.at : a), ""), sold: sum((r) => r.amount), gain };
}

/** What a sale gained (below 0: lost), or null while its price or its cost isn't known. @param {SaleRow} r */
export const gainOf = (r) => (r.amount === null || r.paid === null ? null : r.amount - r.paid);

/**
 * The sales' figures in `currency`: { count, sold, paid, gain, unknown }. `gain` is only of the sales whose cost is
 * known; `unknown`: how many aren't. @param {SaleRow[]} rows @param {string} currency @param {Convert} convert
 */
export function saleTotals(rows, currency, convert) {
  const out = { count: 0, sold: 0, paid: 0, gain: 0, unknown: 0 };
  for (const r of rows) {
    const to = (/** @type {number} */ v) => convert(v, r.currency, currency, r.at);
    out.count += r.count;
    out.sold += to(r.amount ?? 0);
    out.paid += to(r.paid ?? 0);
    const gain = gainOf(r);
    if (gain === null) out.unknown++;
    else out.gain += to(gain);
  }
  return out;
}

/**
 * A report's donations and refunds put in the book; ones it has are left as they are.
 * @param {any} book @param {import("./paypal.js").Report} report -> { added, known, refunds }
 */
export function addReport(book, report) {
  const out = { added: 0, known: 0, refunds: 0 };
  for (const d of report.donations) {
    if (book.tips[d.id]) out.known++;
    else {
      book.tips[d.id] = { ...d, by: "PayPal" };
      out.added++;
    }
  }
  for (const r of report.refunds) {
    const tip = book.tips[r.of];
    if (!tip || tip.currency !== r.currency || tip.refunds?.[r.id] !== undefined) continue;
    (tip.refunds ||= {})[r.id] = r.net;
    out.refunds++;
  }
  if (report.last > (book.readTo || "")) book.readTo = report.last;
  book.dateOrder = report.order;
  return out;
}

/**
 * A tip as the page lists it: what's left of it after the fee and refunds, and where it came from – the model by its
 * code (tips.js; one no model has: its name in the text), the site. `test`: a 4-character code, from trying the link out.
 * @param {any} tip @param {any[]} models
 */
export function tipRow(tip, models) {
  const from = readTipName(tip.text);
  const model = models.find((m) => (from ? m.tipCode === from.code : tip.model && m.id === tip.model)) || null;
  const back = Object.values(tip.refunds || {}).reduce((/** @type {number} */ a, v) => a + Number(v), 0);
  return {
    id: tip.id,
    at: String(tip.at || ""),
    gross: Number(tip.gross) || 0,
    fee: Number(tip.fee) || 0,
    net: Math.round(((Number(tip.net) || 0) + back) * 100) / 100,
    currency: tip.currency,
    by: tip.by || "",
    text: tip.text || "",
    refunded: back < 0,
    test: from?.test === true,
    site: from?.site || "",
    model: model?.id || "",
    name: model ? model.game || model.title : from?.name || "",
  };
}

/** @typedef {ReturnType<typeof tipRow>} TipRow */

/** The tips, newest first. @param {any} book @param {any[]} models @returns {TipRow[]} */
export const tipRows = (book, models) =>
  Object.values(book.tips || {})
    .map((t) => tipRow(t, models))
    .sort(newest);

/** The tips' figures in `currency`, without the test ones: { count, net, fees, average }.
 * @param {TipRow[]} rows @param {string} currency @param {Convert} convert */
export function tipTotals(rows, currency, convert) {
  const real = rows.filter((r) => !r.test);
  const sum = (/** @type {(r: TipRow) => number} */ of) =>
    real.reduce((a, r) => a + convert(of(r), r.currency, currency, r.at), 0);
  const net = sum((r) => r.net);
  return { count: real.length, net, fees: sum((r) => r.fee), average: real.length ? net / real.length : 0 };
}

/** The years there's something in, newest first. @param {{ at: string }[]} rows */
export const yearsOf = (rows) => [...new Set(rows.map((r) => yearOf(r.at)).filter(Boolean))].sort().reverse();
/** The rows of a year ("": all). @template {{ at: string }} T @param {T[]} rows @param {string} year @returns {T[]} */
export const inYear = (rows, year) => (year ? rows.filter((r) => yearOf(r.at) === year) : rows);
/** Amounts per year, or per month of the year picked, in time order.
 * @template {{ at: string }} T @param {T[]} rows @param {string} year @param {(r: T) => number} valueOf */
export const overTime = (rows, year, valueOf) =>
  tally(
    rows.filter((r) => r.at),
    (r) => (year ? monthOf(r.at) : yearOf(r.at)),
    valueOf,
  ).sort((a, b) => a.key.localeCompare(b.key));

/* ---------- the dates to pick for PayPal's report ---------- */

const day = (/** @type {string} */ iso, { years = 0, days = 0 }) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** PayPal's limits: a report covers up to a year, of the last seven. */
const YEARS_BACK = 7;

/**
 * The reports to ask PayPal for: `next` – from the last day read (it may have had more tips after) up to today, a year
 * each; the first time the last year –, `earlier` – the years before, newest first.
 * @param {string} readTo @param {string} today
 */
export function reportRanges(readTo, today) {
  const oldest = day(today, { years: -YEARS_BACK, days: 1 });
  const lastYear = day(today, { years: -1, days: 1 });
  let from = readTo && readTo <= today ? (readTo < oldest ? oldest : readTo) : lastYear;
  const next = [];
  while (from <= today) {
    const end = day(from, { years: 1, days: -1 });
    next.push({ from, to: end < today ? end : today });
    from = day(end, { days: 1 });
  }
  const earlier = [];
  for (let to = day(lastYear, { days: -1 }); to >= oldest; to = day(to, { years: -1 })) {
    const start = day(to, { years: -1, days: 1 });
    earlier.push({ from: start < oldest ? oldest : start, to });
  }
  return { next, earlier };
}
