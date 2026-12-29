// A sale as the forms record it and the lists show it (Record a sale… on an offer and on Market › Sales, the offer's
// Listings tab): what went, a line each with how many; what it cost you, from its orders; and your collection
// following it – BGG says what became of your games, Graal has to of your own upgrades and expansions (games/pieces.js).
import { toRaw } from "../../core/vendor/reactivity.js";
import { newId } from "../../core/id.js";
import { state, priceConverter } from "../../app/state.js";
import { rs, dataVersion, bumpData, features } from "../../app/reactive-state.js";
import { itemsCost } from "../games/costs.js";
import { boughtOf, leftOf, followSale } from "../games/pieces.js";
import { persist as persistGames } from "../games/games-data.js";
import { changed, filamentOf, mainCurrency } from "./sell-data.js";
import { offerName } from "./offers.js";
import { cents, keepMaterial, materialNote, materialsCost, materialThumb, partName } from "./sale-materials.js";
import {
  copiesOf,
  copiesLeft,
  gameItem,
  isMaterial,
  onlyItem,
  partsOf,
  recordSales,
  salesOf,
  wentIn,
} from "./stock.js";

const db = () => (dataVersion.value, toRaw(state.bgg));
/** How many pieces of something can go: null, any number (it isn't in your collection). */
export const piecesLeft = (ref) => leftOf(db(), ref);
/** The picture of something that went, small ("": none, as your own entries). */
export const thumbOf = (ref) =>
  isMaterial(ref) ? materialThumb(ref) : rs.bgg.items[ref]?.thumbnail || rs.bgg.items[ref]?.image || "";

/** What a sale of these cost you, in a currency: itemsCost (`sale`: its id once recorded, `at`: its day). */
export const thingsCost = (things, currency, { sale = "", at = "" } = {}) =>
  itemsCost(db(), things, currency, priceConverter(), { sale, at });

/**
 * A sale recorded, changed or (null) removed: your collection follows it. What moved of your own entries is in the log.
 * @param {string} id @param {{ at: string, things: { ref?: string, qty: number }[], game?: string } | null} sale
 */
export function follow(id, sale) {
  followSale(rs.bgg, id, sale);
  const own = (sale?.things || []).filter((x) => x.ref && rs.bgg.extras?.[x.ref] && x.qty > 0);
  if (own.length)
    state.store
      .log(
        "sell",
        `Sold, so previously owned now: ${own.map((x) => `${x.qty} × ${rs.bgg.extras[x.ref].name}`).join(", ")}`,
        {
          sale: id,
        },
      )
      .catch(() => {});
  persistGames();
  bumpData();
}

/* ---------- an offer's sales ---------- */

/** An offer's sale among the others of your collection. */
const keyOf = (offer, sale) => `${offer.id}:${sale.id}`;

/** What went at first, by the offer's item: { <item>: how many }. A game goes with every piece of your own entries; anything else, one. */
export function firstWent(offer) {
  const copies = copiesOf(offer);
  const game = gameItem(offer);
  const all = (x) => {
    const left = x.ref ? piecesLeft(x.ref) : 1;
    if (!game || !rs.bgg.extras?.[x.ref]) return Math.min(1, left ?? 1);
    return copies === null ? Math.min(1, left) : Math.min(left, Math.max(1, Math.floor(left / copies)));
  };
  return Object.fromEntries([onlyItem(offer), ...partsOf(offer)].filter(Boolean).map((x) => [x.id, all(x)]));
}

const currencyOf = (offer) => offer.price?.currency || mainCurrency();
/** What went as a sale keeps it: the insert and sleeves kept too, with 0. @param {any} offer @param {Record<string, number>} counts by the offer's item */
function wentOf(offer, counts) {
  const went = [onlyItem(offer), ...partsOf(offer)]
    .filter((x) => x && (counts[x.id] > 0 || isMaterial(x.id)))
    .map((x) => ({ id: x.id, ref: x.ref || "", name: partName(x) || x.name, qty: counts[x.id] || 0 }));
  return went.map((x) => keepMaterial(x, refsOf(offer, went), currencyOf(offer)));
}

/** What a sale of the offer took from your collection: its game too. */
const thingsOf = (offer, went) => {
  const game = gameItem(offer);
  return [...(game?.ref ? [{ ref: game.ref, qty: 1 }] : []), ...went];
};

/** The ids of what went, in your collection: the sleeves are on those. */
const refsOf = (offer, went) =>
  thingsOf(offer, went)
    .filter((x) => x.ref && x.qty > 0)
    .map((x) => x.ref);

/**
 * The lines <g-sell-sale-parts> shows for a sale: what the offer sells (`count` copies of it, in the form recording one), then
 * what can go with it. `sale`: a recorded one, whose pieces count as still yours.
 */
export function saleLines(offer, counts, { count = 0, sale = null } = {}) {
  const only = onlyItem(offer);
  const several = copiesLeft(offer) !== 1;
  const lines = [];
  if (count && (!only || several))
    lines.push({
      id: "",
      main: true,
      on: true,
      name: offer.type === "game" || !offer.type ? offer.game : offerName(offer),
      qty: count,
      max: copiesLeft(offer),
      thumb: thumbOf((gameItem(offer) || only)?.ref || offer.bggId),
    });
  const back = Object.fromEntries((sale?.went || []).map((x) => [x.id, x.qty]));
  const main = only && !(count && several) ? [only] : [];
  for (const x of [...main, ...partsOf(offer).filter(partName)]) {
    const left = x.ref ? piecesLeft(x.ref) : 1;
    // your own entries' pieces the sale took aren't among the ones left any more
    const max = left === null ? 1 : left + (rs.bgg.extras?.[x.ref] ? back[x.id] || 0 : 0);
    const qty = counts[x.id] || 0;
    if (max || qty)
      lines.push({
        id: x.id,
        main: x === only,
        on: qty > 0,
        name: partName(x),
        qty,
        max: Math.max(max, qty),
        thumb: thumbOf(isMaterial(x.id) ? x.id : x.ref),
      });
  }
  return lines;
}

/** How many of each of the offer's items a recorded sale took. */
export const countsOf = (offer, sale) => Object.fromEntries(wentIn(offer, sale).map((x) => [x.id, x.qty]));

/**
 * What a copy sold cost you, or null: its things' cost and that of the insert and sleeves that went. An offer of several copies says it
 * only when you bought as many (else it isn't known what one cost); an insert's is its print's filament.
 */
export function copyCost(offer, went, { sale = "", at = "" } = {}) {
  const copies = copiesOf(offer);
  const things = thingsOf(offer, went).filter((x) => x.ref);
  const data = db();
  const enough = (x) => {
    const it = data.items[x.ref] || data.extras?.[x.ref];
    return !it || (copies !== null && boughtOf(data, it) >= copies);
  };
  if (copies !== 1 && offer.type !== "insert" && !things.every(enough)) return null;
  const cur = currencyOf(offer);
  if (offer.type === "insert") return cents(filamentOf(offer, cur));
  // no price for the game: its insert's and sleeves' alone isn't what it cost
  const cost = cents(thingsCost(things, cur, { sale, at }));
  return cost && cents(cost + materialsCost(went, refsOf(offer, went), cur));
}

/** What a recorded sale cost you as its orders say now; the cost it was saved with when they don't. */
export const saleCost = (offer, sale) =>
  (sale.went && copyCost(offer, wentIn(offer, sale), { sale: keyOf(offer, sale), at: sale.at })) ?? sale.paid ?? null;

/** What a sale would cost you a copy, before it's recorded. */
export const costBefore = (offer, counts, at) => copyCost(offer, wentOf(offer, counts), { at });

const followOffer = (offer, sale) =>
  follow(keyOf(offer, sale), { at: sale.at, things: thingsOf(offer, sale.went), game: gameItem(offer)?.ref || "" });

/** What of it the insert and sleeves are, in words. */
export function noteBefore(offer, counts) {
  const went = wentOf(offer, counts);
  return materialNote(went, refsOf(offer, went), currencyOf(offer));
}

/** Record copies sold (stock.js recordSales), `counts`: what went with each. */
export function sellCopies(offer, { count, at, amount, close, counts }) {
  const went = wentOf(offer, counts);
  const sales = recordSales(offer, { count, at, amount, paid: copyCost(offer, went, { at }), close, went }, () =>
    newId("s"),
  );
  for (const sale of sales) followOffer(offer, sale);
  changed(offer);
}

/** A recorded sale corrected: its day, its price, how many went of an item. */
export function correctSale(offer, sale, { at = sale.at, amount = sale.amount, item = "", qty = 0 } = {}) {
  Object.assign(sale, { at, amount });
  if (item) sale.went = wentOf(offer, { ...countsOf(offer, sale), [item]: qty });
  if (sale.went) {
    followOffer(offer, sale);
    sale.paid = saleCost(offer, sale);
  }
  changed(offer);
}

/** A sale removed: the copy is for sale again, and what went is yours again. */
export function removeSale(offer, sale) {
  offer.sales = salesOf(offer).filter((x) => x.id !== sale.id);
  follow(keyOf(offer, sale), null);
  changed(offer);
}

/** What things cost you shows: Orders & prices on, and not while privacy is. */
export const costShown = () => features().orders && !features().privacy;
