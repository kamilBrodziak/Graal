// @ts-check
// PayPal's activity report (the CSV you download from its reports page) -> the donations in it, and the refunds of
// donations. Who paid is never taken out of it, and a transaction's number only as a fingerprint, to know a tip Graal
// already has. Everything else in the report (purchases, transfers) is only counted.
import { parseCsv } from "../games/bgg.js";
import { readTipName } from "../models/tips.js";

/**
 * @typedef {{ columns: Record<string, string[]>, required: string[], donationEvent: string, donation: string[],
 *   refund: string[], notDone: string[] }} Words paypal.json
 * @typedef {"dmy" | "mdy" | "ymd"} DateOrder
 * @typedef {{ id: string, at: string, gross: number, fee: number, net: number, currency: string, text: string }} Donation
 * @typedef {{ id: string, of: string, net: number, currency: string }} Refund
 * @typedef {{ donations: Donation[], refunds: Refund[], other: number, last: string, order: DateOrder }} Report
 */

const low = (/** @type {string | undefined} */ s) =>
  String(s ?? "")
    .trim()
    .toLowerCase();
const has = (/** @type {string | undefined} */ s, /** @type {string[]} */ words) =>
  words.some((w) => low(s).includes(w));

/** An amount as PayPal writes it in any country ("1,234.56", "1 234,56", "-0,38"), or null. @param {string | undefined} s */
export function amountOf(s) {
  const t = String(s ?? "").replace(/[^\d.,-]/g, "");
  if (!/\d/.test(t)) return null;
  const at = Math.max(t.lastIndexOf("."), t.lastIndexOf(","));
  // the last sign is the decimal one, unless three digits follow it (thousands)
  const cents = at >= 0 && t.length - at - 1 !== 3 ? t.slice(at + 1) : "";
  const whole = (cents || at === t.length - 1 ? t.slice(0, at) : t).replace(/[.,]/g, "");
  return Number(`${whole}.${cents || "0"}`);
}

/** A date read in an order: "2026-12-29", or "" when it can't be. @param {string} s @param {DateOrder} order */
export function dateIn(s, order) {
  const n = (String(s).match(/\d+/g) || []).map(Number);
  if (n.length < 3) return "";
  const [y, m, d] = order === "ymd" ? n : order === "dmy" ? [n[2], n[1], n[0]] : [n[2], n[0], n[1]];
  const year = y < 100 ? 2000 + y : y;
  const iso = `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const t = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(+t) && t.toISOString().slice(0, 10) === iso ? iso : "";
}

/**
 * Which way a report writes its dates (PayPal goes by the account's country): the only one all of them can be, none
 * after today, else the one that keeps the rows in time order. null: both could be; "": not dates.
 * @param {string[]} dates @param {string} today @returns {DateOrder | null | ""}
 */
export function dateOrder(dates, today) {
  if (!dates.length || dates.every((d) => /^\s*\d{4}\D/.test(d))) return "ymd";
  const read = (/** @type {DateOrder} */ o) => dates.map((d) => dateIn(d, o));
  // (a day ahead is still today somewhere)
  const limit = new Date(+new Date(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const can = /** @type {DateOrder[]} */ (["dmy", "mdy"]).filter((o) => read(o).every((d) => d && d <= limit));
  if (can.length < 2) return can[0] || "";
  if (read("dmy").join() === read("mdy").join()) return "dmy";
  const sorted = can.filter((o) => {
    const ds = read(o);
    return ds.every((d, i) => !i || d >= ds[i - 1]) || ds.every((d, i) => !i || d <= ds[i - 1]);
  });
  return sorted.length === 1 ? sorted[0] : null;
}

/** A transaction's number as Graal keeps it: a fingerprint it can't be read back from. @param {string} txn */
export async function fingerprint(txn) {
  const sum = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`paypal:${txn}`));
  return [...new Uint8Array(sum)]
    .slice(0, 10)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Reads a report. `order`: how it writes dates, when you said so.
 * -> the report, or what's wrong: { error: "notReport", missing: the columns it hasn't } / { error: "dates" }, or
 * { ask: a date both ways }
 * @param {string} text @param {Words} words @param {{ today: string, order?: DateOrder | "" }} opts
 * @returns {Promise<Report | { error: string, missing?: string[] } | { ask: string }>}
 */
export async function readReport(text, words, { today, order = "" }) {
  const first = String(text).split(/\r?\n/, 1)[0];
  const sep = ["\t", ";", ","].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const [head = [], ...rows] = parseCsv(text, sep);
  const names = head.map(low);
  /** @type {Record<string, number>} */
  const col = {};
  for (const [k, all] of Object.entries(words.columns)) col[k] = names.findIndex((n) => all.some((x) => low(x) === n));
  const missing = words.required.filter((k) => col[k] < 0);
  if (missing.length) return { error: "notReport", missing: missing.map((k) => words.columns[k][0]) };

  const cell = (/** @type {string[]} */ r, /** @type {string} */ k) => (col[k] < 0 ? "" : (r[col[k]] || "").trim());
  const dates = rows.map((r) => cell(r, "date")).filter(Boolean);
  const found = dateOrder(dates, today);
  if (found === "") return { error: "dates" };
  const way = found || order;
  if (!way) return { ask: dates.find((d) => dateIn(d, "dmy") !== dateIn(d, "mdy")) || dates[0] };

  /** @type {Report} */
  const out = { donations: [], refunds: [], other: 0, last: "", order: way };
  for (const r of rows) {
    const at = dateIn(cell(r, "date"), way);
    if (at > out.last) out.last = at;
    const txn = cell(r, "id");
    const gross = amountOf(cell(r, "gross"));
    const done = !has(cell(r, "status"), words.notDone);
    if (!at || !txn || gross === null || !done) {
      out.other++;
      continue;
    }
    const type = cell(r, "type");
    const title = cell(r, "title");
    const currency = cell(r, "currency").toUpperCase();
    const fee = amountOf(cell(r, "fee")) || 0;
    const net = amountOf(cell(r, "net")) ?? gross - Math.abs(fee);
    const refund = has(type, words.refund);
    const donation = cell(r, "event") === words.donationEvent || has(type, words.donation) || !!readTipName(title);
    if (!refund && donation && gross > 0) {
      out.donations.push({ id: await fingerprint(txn), at, gross, fee: Math.abs(fee), net, currency, text: title });
    } else if (refund && cell(r, "reference")) {
      out.refunds.push({ id: await fingerprint(txn), of: await fingerprint(cell(r, "reference")), net, currency });
    } else out.other++;
  }
  return out;
}
