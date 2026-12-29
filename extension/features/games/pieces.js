// @ts-check
// How many pieces of a thing you have (three sets of the same coins), what each cost and which tab of the Games page they
// count in. BGG knows your games and its expansions: a sync moves them to Previously owned. It doesn't know your own
// upgrades and expansions (bgg.json `extras`), so a sale recorded in Graal moves those. On an item or an entry of yours:
//   qty    (entries) how many you got, typed on the Games page (else the order's `paid.qty`, its bundle's, or one)
//   sold   { <sale>: { at, n } } the pieces each recorded sale took
//   kept   (entries) the sale its game went with, without it: it stays yours. Neither sold nor kept: an entry goes with its
//          game, whatever the game's status.
import { extrasOf } from "./bgg.js";
import { lookup } from "./lookup.js";
import { purchasesOf } from "../orders/data.js";

/** @typedef {{ ref?: string, qty: number }} Thing what a sale is of: a bgg.json item's or your own entry's id, how many */

const whole = (/** @type {any} */ v) => Math.max(0, Math.floor(Number(v)) || 0);

/** What a bundle says it has of an item (0: not said). @param {any} db @param {string} kind @param {string} id */
function inBundle(db, kind, id) {
  const has = (/** @type {any} */ b) => (b?.items || []).find((/** @type {any} */ m) => m.kind === kind && m.id === id);
  const index = lookup(db);
  const b = index ? index.bundleByItem.get(`${kind}:${id}`) : Object.values(db.bundles || {}).find(has);
  return whole(has(b)?.qty);
}

/** "extra" (your own entry) or "bgg". @param {any} db @param {any} it */
export const kindIn = (db, it) => (db.extras?.[it.id] ? "extra" : "bgg");

/**
 * What you bought of an item, each time you did: [{ at, n, paid, order }], oldest first, the one its price is of last.
 * A copy BGG says you own beyond those came with the last. @param {any} db @param {any} it
 */
export function boughtTimes(db, it) {
  const kind = kindIn(db, it);
  const times = purchasesOf(db, kind, it).map(({ paid, order }) => ({
    at: String(paid?.date || ""),
    n: whole(paid?.qty) || 1,
    paid,
    order,
  }));
  const last = times[times.length - 1];
  last.n = (kind === "extra" && whole(it.qty)) || whole(last.paid?.qty) || inBundle(db, kind, it.id) || 1;
  const owned = (it.copies || [])
    .filter((/** @type {any} */ c) => c.status?.own)
    .reduce((/** @type {number} */ a, /** @type {any} */ c) => a + (whole(c.quantity) || 1), 0);
  last.n += Math.max(0, owned - times.reduce((a, t) => a + t.n, 0));
  return times;
}

/** How many of an item you got in all, sold ones too. @param {any} db @param {any} it */
export const boughtOf = (db, it) => boughtTimes(db, it).reduce((a, t) => a + t.n, 0);
/** How many of an item the recorded sales took. @param {any} it */
export const soldOf = (it) => Object.values(it.sold || {}).reduce((a, s) => a + whole(/** @type {any} */ (s).n), 0);

/**
 * How many of something are yours to sell: null when it isn't in bgg.json. A game or an expansion of BGG's: at least one
 * (a sale from before, or a copy bought again, may be news to Graal). @param {any} db @param {string} [id]
 */
export function leftOf(db, id = "") {
  const extra = db.extras?.[id];
  if (extra) return Math.max(0, boughtOf(db, extra) - soldOf(extra));
  const it = db.items?.[id];
  return it ? Math.max(1, boughtOf(db, it) - soldOf(it)) : null;
}

const OWNED = { status: { own: true }, inCollection: true };
const SOLD = { status: { prevowned: true }, inCollection: true };

/**
 * The pieces of your own entry that count in a tab (`test`: the tab's, on an item with a status): { left, gone, n }.
 * Sold ones are previously owned; the others go with their game, or are yours on their own once a sale left them with you.
 * @param {any} db @param {any} x @param {(it: any) => boolean} test
 */
export function piecesIn(db, x, test) {
  const game = x.baseId ? db.items[x.baseId] : null;
  const here = !!(game?.status?.own || game?.status?.preordered);
  const sold = soldOf(x);
  const as = here || !x.baseId || !(sold || x.kept) ? game : OWNED;
  const left = as && test(as) ? Math.max(0, boughtOf(db, x) - sold) : 0;
  const gone = sold && test(SOLD) ? sold : 0;
  return { left, gone, n: left + gone };
}

/**
 * A sale kept on what it's of, so its cost and your entries' tabs follow it: recorded, changed (its new day and things) or
 * removed (null). `game`: the game sold – your entries for it that didn't go stay yours.
 * @param {any} db @param {string} id the sale's @param {{ at: string, things: Thing[], game?: string } | null} sale
 */
export function followSale(db, id, sale) {
  const all = [...Object.values(db.items || {}), ...Object.values(db.extras || {})];
  for (const it of all) {
    if (it.kept === id) delete it.kept;
    if (!it.sold?.[id]) continue;
    delete it.sold[id];
    if (!Object.keys(it.sold).length) delete it.sold;
  }
  if (!sale) return;
  for (const { ref, qty } of sale.things) {
    const it = ref ? db.items?.[ref] || db.extras?.[ref] : null;
    if (it && qty > 0) (it.sold ||= {})[id] = { at: sale.at, n: qty };
  }
  if (sale.game) for (const x of extrasOf(db, sale.game)) if (!x.sold?.[id]) x.kept ??= id;
}

/**
 * What the pieces sold cost, and what's left did. In the order of the days: buying adds to what you hold, a sale takes its
 * share of it. So two copies held at once cost their average, and one bought again after the first was sold only what
 * it cost itself. A sale when Graal knows of nothing held (its days are off) costs the average of everything bought.
 * @param {{ at: string, n: number, value: number }[]} buys @param {{ id: string, at: string, n: number }[]} sales
 * @returns {{ left: number, of: Record<string, number> }}
 */
export function costsOf(buys, sales) {
  const days = [
    ...buys.map((b) => ({ at: b.at, buy: b, sale: null })),
    ...sales.map((s) => ({ at: s.at, buy: null, sale: s })),
  ].sort((a, b) => a.at.localeCompare(b.at) || Number(!!a.sale) - Number(!!b.sale));
  let n = 0;
  let left = 0;
  /** @type {Record<string, number>} */
  const of = {};
  for (const { buy, sale } of days) {
    if (buy) {
      n += buy.n;
      left += buy.value;
    } else if (sale && n > 0) {
      const part = Math.min(1, sale.n / n);
      of[sale.id] = left * part;
      left -= of[sale.id];
      n -= Math.min(n, sale.n);
    } else if (sale) {
      const all = buys.reduce((a, b) => a + b.n, 0) || 1;
      of[sale.id] = (buys.reduce((a, b) => a + b.value, 0) / all) * Math.min(all, sale.n);
    }
  }
  return { left, of };
}
