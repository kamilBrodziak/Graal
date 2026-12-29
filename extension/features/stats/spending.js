// @ts-check
// Stats page · what you spent: every price in bgg.json (games, expansions, your upgrades and expansions, bundles) as a
// purchase in one currency – each converted with the rate of its purchase date – with its discount, its shipping (its
// own and its share of the order's) and the order's shop. The page sums them per year, month, shop, currency and kind.
import { pricedKinds, orderOfItem, shippingShare, purchasesOf } from "../orders/data.js";
import { priced, effectivePrice } from "../games/costs.js";
import { tally } from "./tally.js";

/**
 * @typedef {{ key: string, kind: string, what: string, id: string, name: string, date: string, shop: string,
 *   currency: string, original: number, price: number, discount: number, shipping: number, amount: number,
 *   exact: boolean }} Purchase
 * key: the item's; of one bought before (and again since) also its order's.
 * kind: bgg / extra / bundle (the order's word); what: game / expansion / upgrade / yourExpansion / universal /
 * bundle; original: what you paid in its own currency (discount off, its own shipping on); price: that converted;
 * shipping: its own shipping and its share of the order's, converted; amount: price + the order's share.
 */

/** What an item is, as the page groups it. @param {string} kind @param {any} it */
export function whatOf(kind, it) {
  if (kind === "bundle") return "bundle";
  if (kind === "extra") return it.baseId === null ? "universal" : it.kind === "upgrade" ? "upgrade" : "yourExpansion";
  return it.type === "expansion" ? "expansion" : "game";
}

/**
 * Every priced item as a purchase – each time it was bought – in `currency`.
 * @param {any} db @param {string} currency
 * @param {(amount: number, from: string, to: string, date: string) => { value: number, exact: boolean }} conv
 * @returns {Purchase[]}
 */
export function purchases(db, currency, conv) {
  /** @type {Purchase[]} */
  const out = [];
  for (const [kind, it, p, order] of pricedKinds(db).flatMap(([kind, it]) =>
    purchasesOf(db, kind, it).map((x) => /** @type {[string, any, any, any]} */ ([kind, it, x.paid, x.order])),
  )) {
    if (!priced(p)) continue;
    const from = (p.currency || "PLN").toUpperCase();
    const date = p.date || "";
    const ep = effectivePrice(p);
    const price = conv(ep.total, from, currency, date);
    const discount = ep.discount ? conv(ep.discount, from, currency, date).value : 0;
    const own = ep.shipping ? conv(ep.shipping, from, currency, date).value : 0;
    const of = order || orderOfItem(db, kind, it.id);
    const sh = shippingShare(db, kind, it.id, of);
    const share = sh ? conv(sh.amount, sh.currency, currency, sh.date) : { value: 0, exact: true };
    out.push({
      key: `${kind}:${it.id}${order ? `@${order.id}` : ""}`,
      kind,
      what: whatOf(kind, it),
      id: it.id,
      name: it.name || "",
      date,
      shop: of?.shop || "",
      currency: from,
      original: ep.total,
      price: price.value,
      discount,
      shipping: own + share.value,
      amount: price.value + share.value,
      exact: price.exact && share.exact,
    });
  }
  return out;
}

/**
 * The totals: { total, count, average, discount, shipping, exact, dated }.
 * @param {Purchase[]} list
 */
export function spendTotals(list) {
  const total = list.reduce((a, p) => a + p.amount, 0);
  return {
    total,
    count: list.length,
    average: list.length ? total / list.length : 0,
    discount: list.reduce((a, p) => a + p.discount, 0),
    shipping: list.reduce((a, p) => a + p.shipping, 0),
    exact: list.every((p) => p.exact),
    dated: list.filter((p) => p.date).length,
  };
}

/** Spent per shop (no order: key ""), largest first. @param {Purchase[]} list */
export const byShop = (list) =>
  tally(
    list,
    (p) => p.shop,
    (p) => p.amount,
  );

/** Spent per kind of thing (game, expansion, upgrade…), largest first. @param {Purchase[]} list */
export const byKind = (list) =>
  tally(
    list,
    (p) => p.what,
    (p) => p.amount,
  );

/**
 * Paid per currency: [{ key, original (in that currency), value (converted), count }], largest first.
 * @param {Purchase[]} list
 */
export function byCurrency(list) {
  const rows = tally(
    list,
    (p) => p.currency,
    (p) => p.price,
  );
  return rows.map((r) => ({
    ...r,
    original: list.filter((p) => p.currency === r.key).reduce((a, p) => a + p.original, 0),
  }));
}

/** The biggest purchases, largest first. @param {Purchase[]} list @param {number} [n] */
export const biggest = (list, n = 10) => [...list].sort((a, b) => b.amount - a.amount).slice(0, n);
