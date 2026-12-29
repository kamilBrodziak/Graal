// What you earned (Market › Sales, Models › Tips) · what the pages' components share: the year picked, the sales and tips as rows (earnings.json and
// sell.json's sales), their figures in your main currency, recording and removing them, and reading
// PayPal's reports. The logic is in book.js and paypal.js.
import { reactive, toRaw } from "../../core/vendor/reactivity.js";
import { autosave } from "../../core/data/autosave.js";
import { newId } from "../../core/id.js";
import { state, saveEarnings, priceConverter, ensureRates, isoToday } from "../../app/state.js";
import { rs, dataVersion, bumpData, features, priv } from "../../app/reactive-state.js";
import { currentLanguage } from "../../core/ui/component/labels.js";
import { filamentCost, formatMoney } from "../games/costs.js";
import { leftOf } from "../games/pieces.js";
import { saleCost, thingsCost, follow } from "../sell/sale-data.js";
import {
  cents,
  insertParts,
  keepMaterial,
  materialNote,
  materialsCost,
  partName,
  sleevesPart,
} from "../sell/sale-materials.js";
import { search as searchItems } from "../games/bgg.js";
import { offers, offerShown, shownOffers, findGames } from "../sell/sell-data.js";
import { insertGrams } from "../sell/offers.js";
import { readReport } from "./paypal.js";
import { ownership, partsOfGame, soldRefs, unsoldFirst } from "./things.js";
import { saleRows, saleTotals, tipRows, addReport, inYear, overTime } from "./book.js";

const WORDS = await (await fetch(new URL("./paypal.json", import.meta.url))).json();

/** year: the one shown ("": all) */
export const view = reactive({ year: "" });

export const persist = autosave(() => saveEarnings(), { delay: 300, what: "earnings" });

export const currency = () => rs.settings.currency || "PLN";
export const currencies = () => rs.settings.currencies || [currency()];
/** An amount as the page shows it: hidden while privacy is on. */
export const money = (amount, cur = currency(), sign = false) =>
  priv(`${sign && amount > 0 ? "+" : ""}${formatMoney(amount, cur)}`);
/** What things cost you shows with Orders & prices on (and not while privacy is). */
export const showCost = () => features().orders;

/** Amounts into another currency, at the day's rate. */
export function convert(amount, from, to, date) {
  dataVersion.value;
  return priceConverter()(amount, from, to, date).value;
}

/** The exchange rates of the days shown, when some of it isn't in your currency. */
export async function ratesFor(rows) {
  const dates = rows.filter((r) => r.at && r.currency !== currency()).map((r) => r.at);
  if (dates.length && (await ensureRates(dates).catch(() => 0))) bumpData();
}

/* ---------- sales ---------- */

/** Every sale: your offers' and the ones recorded here. */
export const sales = () =>
  saleRows(
    Object.values(offers()).filter(offerShown),
    rs.earnings.sales,
    currency(),
    (s, offer) => (offer ? saleCost(offer, s) : ownCost(s)),
    partName,
  );
/** What a sale without an offer took from your collection. */
const thingsOf = (sale) => [
  { ref: sale.ref, qty: sale.count },
  ...(sale.parts || []).map((x) => ({ ref: x.id, qty: x.qty || 1 })),
];
/** The ids of it, in your collection: the sleeves are on those. */
const refsOf = (sale) => thingsOf(sale).map((x) => x.ref);
/** What it cost you as its orders say now; the cost it was saved with when they don't. */
const ownCost = (sale) => (sale.follows && sale.what !== "insert" ? costOf(sale) : null) ?? sale.paid ?? null;
/** Their figures in your main currency (Stats › Spending shows them too): book.js saleTotals. */
export const saleFigures = (rows = sales()) => saleTotals(rows, currency(), convert);

/** The offers a sale can be recorded for. */
export const openOffers = () => shownOffers("open");

/** A sale recorded without an offer, to change in the form. */
export const saleById = (id) => rs.earnings.sales[id] || null;

export function saveSale(sale) {
  const id = sale.id || newId("e");
  const parts = (sale.parts || []).map((x) => keepMaterial(x, refsOf(sale), sale.currency));
  rs.earnings.sales[id] = { ...sale, parts, id, follows: true };
  follow(id, { at: sale.at, things: thingsOf(sale), game: sale.what === "game" ? sale.ref : "" });
  persist();
  ratesFor([sale]);
}

export function removeSale(id) {
  delete rs.earnings.sales[id];
  follow(id, null);
  persist();
}

/** What may have gone with a game (things.js, its insert, sleeves) or an expansion (its sleeves): [{ id, name, on, qty, take }]. */
export function partsOf(what, ref) {
  dataVersion.value;
  if (what === "expansion") return sleevesPart([ref]);
  if (what !== "game") return [];
  const parts = partsOfGame(toRaw(state.bgg), ref);
  return [...parts, ...insertParts(ref), ...sleevesPart([ref, ...parts.map((x) => x.id)])];
}

/**
 * What a sale without an offer can be of, by name: games and expansions you own or had (`how`: things.js ownership; the
 * ones you had without a sale first), your upgrades, your insert models.
 */
export function findThings(q, type) {
  if (type !== "game" && type !== "expansion") return findGames(q, type);
  dataVersion.value;
  const db = toRaw(state.bgg);
  const mine = Object.values(db.items)
    .filter((it) => (it.type === "expansion") === (type === "expansion"))
    .map((it) => ({ ...it, how: ownership(db, it) }))
    .filter((it) => it.how);
  const own =
    type === "expansion"
      ? Object.values(db.extras || {}).filter((x) => x.kind === "expansion" && leftOf(db, x.id))
      : [];
  const sold = soldRefs(Object.values(offers()), rs.earnings.sales);
  return unsoldFirst(searchItems([...mine, ...own], q, { limit: Infinity }), sold, q).slice(0, 10);
}

/**
 * What a sale typed in cost you, in its currency, or null: its thing's and its parts' cost from their orders by its day,
 * and the insert's and sleeves' that went; an insert's filament for each one. @param {any} sale the form's draft
 */
export function costOf(sale) {
  if (!sale.ref) return null;
  if (sale.what !== "insert") {
    // no price for the game: its insert's and sleeves' alone isn't what it cost
    const cost = cents(thingsCost(thingsOf(sale), sale.currency, { sale: sale.id || "", at: sale.at }));
    return cost && cents(cost + materialsCost(sale.parts || [], refsOf(sale), sale.currency));
  }
  const grams = insertGrams({ inserts: [{ model: sale.ref }] }, state.models);
  return cents(
    convert((filamentCost(grams, rs.settings.filamentPerKg) || 0) * sale.count, currency(), sale.currency, ""),
  );
}

/** What of it the insert and sleeves are, in words. */
export const costNote = (sale) => materialNote(sale.parts || [], refsOf(sale), sale.currency);

/* ---------- tips ---------- */

/** Every tip, each with the model it came from. */
export function tips() {
  dataVersion.value;
  return tipRows(rs.earnings, state.models);
}

/** A tip typed in (one that didn't come through PayPal). */
export function addTip({ at, amount, currency: cur, by, model }) {
  const id = newId("t");
  rs.earnings.tips[id] = { id, at, gross: amount, fee: 0, net: amount, currency: cur, text: "", by, model };
  persist();
  ratesFor([{ at, currency: cur }]);
}

export function removeTip(id) {
  delete rs.earnings.tips[id];
  persist();
}

/**
 * Reads a report's file into the tips.
 * -> { added, known, refunds, other } | { error, missing? } | { ask: a date both ways: read it again with `order` }
 */
export async function importReport(file, order = "") {
  const report = await readReport(await file.text(), WORDS, {
    today: isoToday(),
    order: order || rs.earnings.dateOrder || "",
  });
  if (!("donations" in report)) return report;
  const done = addReport(rs.earnings, report);
  persist();
  ratesFor(report.donations);
  return { ...done, other: report.other };
}

/* ---------- both pages ---------- */

/** The rows of the year picked (all, when it has none on this page). */
export const ofYear = (rows) => inYear(rows, yearIn(rows));
export const yearIn = (rows) => (inYear(rows, view.year).length ? view.year : "");

/** Bars over time (<g-bar-list> rows): a year each, or the picked year's months. */
export const timeBars = (rows, valueOf) =>
  overTime(rows, yearIn(rows), valueOf).map((r) => ({
    key: r.key,
    name: r.key.length > 4 ? monthName(r.key) : r.key,
    value: Math.max(0, r.value),
    text: money(r.value),
  }));

const monthName = (key) =>
  new Date(`${key}-01T00:00:00`).toLocaleDateString(currentLanguage(), { month: "long", year: "numeric" });
