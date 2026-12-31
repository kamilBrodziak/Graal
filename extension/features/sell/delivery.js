// @ts-check
// How you send what you sell: the carriers with their parcel sizes and prices. The built-in ones are delivery.json (each
// for a country, with the day its prices are from), and a new version of Graal brings newer prices; yours (delivery.json
// in the config folder: { packing, carriers: { <id>: your changes, or a carrier of your own } }) go on top, so what you
// changed, removed or added stays. An offer takes the carriers you use, each in the smallest size its box fits with room
// for packing; what it changed itself is in `offer.delivery` ({ <carrier>: { on?, size?, price? } }).
import BUILT_IN from "./delivery.json" with { type: "json" };
import { boxOf } from "../games/bgg.js";
import { newId } from "../../core/id.js";

/**
 * @typedef {{ id: string, name: string, box?: number[], kg?: number, price: number | null }} Size  box: its sides in cm
 * @typedef {{ id: string, name: string, names: Record<string, string>, kind: string, country: string, currency: string,
 *   checked: string, kg: number, girth: number, volumetric: number, sizes: Size[], on: boolean, removed: boolean,
 *   builtIn: boolean, changed: boolean }} Carrier  kg: the most it takes; girth: around the parcel plus its longest side;
 *   volumetric: cm³ that count as a kilogram
 * @typedef {{ box: number[] | null, kg: number }} Parcel  box: null when the box's size isn't known; kg 0: its weight isn't
 */

export const CARRIER_KINDS = ["locker", "courier", "other"];
/** What makes a carrier of its own differ from the built-in one (whether you use it isn't a change). */
const OWN_KEYS = ["name", "names", "kind", "sizes", "checked", "kg"];

/** @param {any} c @returns {any} */
const complete = (c) => ({
  id: c.id,
  name: c.name || "",
  names: c.names || {},
  kind: CARRIER_KINDS.includes(c.kind) ? c.kind : "other",
  country: c.country || "",
  currency: c.currency || "PLN",
  checked: c.checked || "",
  kg: Number(c.kg) || 0,
  girth: Number(c.girth) || 0,
  volumetric: Number(c.volumetric) || 0,
  sizes: Array.isArray(c.sizes) ? c.sizes : [],
  on: !!c.on,
  removed: !!c.removed,
});

/** Every carrier: the built-in ones with your changes, then your own; the removed ones too. @param {any} own the config folder's delivery.json @returns {Carrier[]} */
export function carrierList(own) {
  const mine = own?.carriers || {};
  const ids = new Set(BUILT_IN.carriers.map((c) => c.id));
  return [
    ...BUILT_IN.carriers.map((c) => ({
      ...complete({ ...c, ...(mine[c.id] || {}), id: c.id }),
      builtIn: true,
      changed: OWN_KEYS.some((k) => mine[c.id]?.[k] !== undefined),
    })),
    ...Object.entries(mine)
      .filter(([id]) => !ids.has(id))
      .map(([id, c]) => ({ ...complete({ ...c, id }), builtIn: false, changed: false })),
  ];
}

/** Room for packing, cm on every side together. @param {any} own */
export const packingOf = (own) =>
  Number(own?.packing) >= 0 && own?.packing !== undefined ? Number(own.packing) : BUILT_IN.packing;

/** Your changes to a carrier dropped: Graal's own again (whether you use it stays). @param {any} own @param {string} id */
export function resetCarrier(own, id) {
  for (const k of OWN_KEYS) delete own?.carriers?.[id]?.[k];
}

/** A new size row's id. */
export const newSize = () => ({ id: newId("s"), name: "", box: [0, 0, 0], price: null });

/** A carrier's name in a language. @param {any} c @param {string} lang */
export const carrierName = (c, lang) => c.names?.[lang] || c.name || c.id;

/** A size's sides, smallest first: "8 × 38 × 64 cm", "" when it has none. @param {Size | null | undefined} s */
export const sizeText = (s) => {
  const sides = (s?.box || []).filter((x) => Number(x) > 0);
  return sides.length === 3 ? `${sides.join(" × ")} cm` : "";
};

/**
 * The parcel an offer makes: its game's box (an expansion offer's expansion's, when known) with room for packing, and
 * the weight of what's in it. Nothing known of the box (accessories, an insert): null. @param {any} offer @param {any} db
 * @param {number} packing @returns {Parcel}
 */
export function parcelOf(offer, db, packing) {
  const things = (offer.items || [])
    .map((/** @type {any} */ x) => ({ kind: x.kind, box: x.ref ? boxOf(db.items[x.ref]) : null }))
    .filter((/** @type {any} */ x) => x.box);
  const main = things.find((/** @type {any} */ x) => x.kind === (offer.type === "expansion" ? "expansion" : "game"));
  if (!main || !(main.box.w > 0 && main.box.l > 0 && main.box.d > 0)) return { box: null, kg: 0 };
  const kg = things.reduce((/** @type {number} */ n, /** @type {any} */ x) => n + (Number(x.box.kg) || 0), 0);
  return {
    box: [main.box.w, main.box.l, main.box.d].map((mm) => Math.round(mm + packing * 10) / 10),
    kg: Number(main.box.kg) > 0 ? Math.round(kg * 100) / 100 : 0,
  };
}

const up = (/** @type {number[]} */ xs) => [...xs].sort((a, b) => a - b);

/** Whether a parcel goes in a carrier's size (one for a weight: not while the parcel's isn't known). @param {Parcel} p @param {any} c @param {Size} s */
export function fits(p, c, s) {
  if (!p.box || (s.kg && !p.kg)) return false;
  const box = up(p.box);
  const max = (s.box || []).filter((x) => Number(x) > 0);
  if (max.length === 3 && !up(max).every((side, i) => box[i] <= side)) return false;
  if (c.girth && 2 * (box[0] + box[1]) + box[2] > c.girth) return false;
  const kg = Math.max(p.kg, c.volumetric ? (box[0] * box[1] * box[2]) / c.volumetric : 0);
  const most = Math.min(Number(s.kg) || Infinity, c.kg || Infinity);
  return kg <= most;
}

/** The smallest size a parcel fits (their order), or null. @param {Parcel} p @param {any} c */
export const sizeFor = (p, c) => c.sizes.find((/** @type {Size} */ s) => fits(p, c, s)) || null;

/**
 * The carriers as an offer has them: the ones you use, and any it takes itself.
 *   size: the one picked, else the smallest that fits (`auto`); null when the box isn't known or it's too big (`tooBig`)
 *   on: sent with it – unless it's too big or you left it out; price: the offer's own (`ownPrice`), else the size's
 * @param {any} offer @param {Carrier[]} carriers @param {Parcel} parcel
 */
export function deliveriesOf(offer, carriers, parcel) {
  const own = offer.delivery || {};
  return carriers
    .filter((c) => !c.removed && (c.on || own[c.id]?.on))
    .map((c) => {
      const st = own[c.id] || {};
      const suggested = sizeFor(parcel, c) || (c.sizes.length === 1 && !parcel.box ? c.sizes[0] : null);
      const picked = c.sizes.find((s) => s.id === st.size) || null;
      const size = picked || suggested;
      // its weight not known doesn't make it too big
      const tooBig = !!parcel.box && !sizeFor({ ...parcel, kg: parcel.kg || 0.01 }, c);
      const ownPrice = typeof st.price === "number";
      return {
        carrier: c,
        id: c.id,
        size,
        suggested,
        auto: !picked,
        tooBig,
        on: typeof st.on === "boolean" ? st.on : !tooBig || !!picked,
        ownPrice,
        price: ownPrice ? st.price : (size?.price ?? null),
      };
    });
}

/** What an offer's listing says of its deliveries (offers.js offerFor words the prices). @param {any} offer @param {Carrier[]} carriers @param {Parcel} parcel */
export const deliveriesSaid = (offer, carriers, parcel) =>
  deliveriesOf(offer, carriers, parcel)
    .filter((d) => d.on)
    .map((d) => ({
      id: d.id,
      name: d.carrier.name,
      names: d.carrier.names,
      size: d.size?.name || "",
      amount: d.price,
      currency: d.carrier.currency,
    }));

/** The carriers a list post names (a price depends on the offer). @param {Carrier[]} carriers */
export const carriersSaid = (carriers) =>
  carriers
    .filter((c) => c.on && !c.removed)
    .map((c) => ({ id: c.id, name: c.name, names: c.names, size: "", amount: null, currency: c.currency }));
