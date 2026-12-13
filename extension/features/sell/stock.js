// @ts-check
// Sell offers · how many you sell and what sold: an offer has `copies` (how many you have for sale; null: as many as
// asked for – you can get or make more) and `sales` (one per copy sold: { id, at, amount, paid }). It's sold out –
// off the list post, on the Sold tab – when every copy went. Offers saved with a single `sold` get it as their one sale
// (offers.js upgradeOffer).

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
