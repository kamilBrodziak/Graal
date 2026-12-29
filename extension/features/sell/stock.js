// @ts-check
// Sell offers · how many you sell and what sold: an offer has `copies` (how many you have for sale; null: as many as
// asked for – you can get or make more) and `sales`, one per copy sold: { id, at, amount, paid (what it cost you), went:
// what of the offer went, [{ id: the offer's item, ref, name, qty }] }. Sales from before `went` have `without`: ids of the
// items kept. It's sold out – off the list post, only on Market › Sales – when every copy went. Offers saved with a
// single `sold` get it as their one sale (offers.js upgradeOffer).
/** @typedef {{ id: string, ref?: string, name: string, qty: number }} Went */

/** How many copies the offer is for: a number, or null (unlimited). Offers from before copies: one. @param {any} offer */
export const copiesOf = (offer) =>
  offer?.copies === null ? null : Math.max(1, Math.floor(Number(offer?.copies ?? 1)) || 1);

/** The copies sold so far. @param {any} offer */
export const salesOf = (offer) => /** @type {any[]} */ (offer?.sales || []);

/** How many are still for sale: a number, or null (unlimited). @param {any} offer */
export function copiesLeft(offer) {
  const copies = copiesOf(offer);
  return copies === null ? null : Math.max(0, copies - salesOf(offer).length);
}

/** Whether every copy has sold. @param {any} offer */
export const soldOut = (offer) => copiesLeft(offer) === 0;

/** The latest sale, or null. @param {any} offer */
export const lastSale = (offer) =>
  salesOf(offer).reduce((a, b) => (!a || String(b.at || "") >= String(a.at || "") ? b : a), null);

/** The items an offer lists, by name. @param {any} offer @returns {any[]} */
const named = (offer) => (offer?.items || []).filter((/** @type {any} */ x) => x.name);
const isGame = (/** @type {any} */ offer) => (offer?.type || "game") === "game";

/** The one thing an offer without a game sells (an expansion, an upgrade), or null (several, an insert). @param {any} offer */
export const onlyItem = (offer) => (!isGame(offer) && named(offer).length === 1 ? named(offer)[0] : null);

/** The game an offer sells, as its item. @param {any} offer */
export const gameItem = (offer) =>
  isGame(offer) ? named(offer).find((/** @type {any} */ x) => x.kind === "game") || null : null;

/** An insert among what went with a game: its id is "insert:" and its model's (someone else's: "insert:ins:" and its own). @param {string} [id] */
export const isInsert = (id) => String(id || "").startsWith("insert:");
/** The sleeves among what went. */
export const SLEEVES = "sleeves";
/** The insert or sleeves among what went, not a thing of your collection (sale-materials.js). @param {string} [id] */
export const isMaterial = (id) => id === SLEEVES || isInsert(id);
/** The sleeves an offer has, on all of its cards. @param {any} offer @returns {any[]} */
const sleevesIn = (offer) => (offer?.sleeves?.length ? [{ id: SLEEVES, name: "Sleeves" }] : []);
/** The inserts a game's offer has. @param {any} offer @returns {any[]} */
const insertsIn = (offer) =>
  (offer?.inserts || [])
    .filter((/** @type {any} */ x) => x.name)
    .map((/** @type {any} */ x) => ({ id: `insert:${x.model || x.name}`, name: x.name }));

/** What a sale of the offer can go with or without: a game's expansions, upgrades, accessories, insert and sleeves; the sleeves of the one thing sold; the things of an offer of several. @param {any} offer */
export const partsOf = (offer) =>
  isGame(offer)
    ? [...named(offer).filter((/** @type {any} */ x) => x.kind !== "game"), ...insertsIn(offer), ...sleevesIn(offer)]
    : onlyItem(offer)
      ? sleevesIn(offer)
      : named(offer);

/**
 * What of the offer went in a sale. An insert or sleeves kept are in `went` with 0; ones it doesn't mention went (sales from
 * before they were asked about). @param {any} offer @param {any} sale @returns {Went[]}
 */
export const wentIn = (offer, sale) =>
  (sale.went && [
    ...sale.went.filter((/** @type {Went} */ x) => x.qty > 0),
    ...partsOf(offer)
      .filter((x) => isMaterial(x.id) && !sale.went.some((/** @type {Went} */ w) => w.id === x.id))
      .map((x) => ({ id: x.id, name: x.name, qty: 1 })),
  ]) ||
  [onlyItem(offer), ...partsOf(offer)]
    .filter((x) => x && !sale.without?.includes(x.id))
    .map((x) => ({ id: x.id, ref: x.ref, name: x.name, qty: 1 }));

/**
 * Copies sold together: a sale each (at most the copies left), at the price and cost of one. `close`: that was all –
 * the offer is for as many copies as it sold, so it's sold out. -> the sales recorded
 * @param {any} offer
 * @param {{ count: number, at: string, amount: number | null, paid: number | null, close?: boolean, went?: Went[] }} sale
 * @param {() => string} makeId
 * @returns {any[]}
 */
export function recordSales(offer, { count, at, amount, paid, close = false, went = [] }, makeId) {
  const left = copiesLeft(offer);
  const n = Math.min(left ?? Infinity, Math.max(1, Math.floor(Number(count)) || 1));
  offer.sales ||= [];
  const from = offer.sales.length;
  for (let i = 0; i < n; i++) offer.sales.push({ id: makeId(), at, amount, paid, went: went.map((x) => ({ ...x })) });
  if (close && offer.sales.length) offer.copies = offer.sales.length;
  return offer.sales.slice(from);
}
