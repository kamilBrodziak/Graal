// @ts-check
// Section templates (the sell offer and list post templates) · what an offer – or a list post – gives its template:
// the variables (the catalog the editor offers, by id: the editor's labels name them) and their values for one portal
// in one language. A template's inputs are what you fill in on each offer (offer.inputs): the phrases ticked, personal
// pickup, your own variables.
import { BASE, tr } from "../../../core/lang.js";
import { copiesLeft, soldOut } from "../stock.js";
import { portalAsks } from "../portals.js";
import { timesPlayed } from "../auto.js";

/** @typedef {import("../../models/sections/scope.js").VarDef} VarDef @typedef {import("../../models/sections/scope.js").InputDef} InputDef */

const ITEM_FIELDS = /** @type {VarDef["fields"]} */ ([
  { id: "name", type: "text" },
  { id: "lang", type: "text" },
  { id: "note", type: "text" },
  { id: "price", type: "text" },
]);

const INSERT_FIELDS = /** @type {VarDef["fields"]} */ ([
  { id: "name", type: "text" },
  { id: "material", type: "text" },
  { id: "fits", type: "text" },
  { id: "allIn", type: "yesno" },
  { id: "for", type: "yesno" },
  { id: "sleeves", type: "text" },
  { id: "url", type: "text" },
]);

/** The carriers it's sent with (Settings › Delivery), the size its parcel takes and what that costs. @type {VarDef} */
const DELIVERIES = {
  id: "deliveries",
  type: "list",
  as: "method",
  fields: [
    { id: "name", type: "text" },
    { id: "size", type: "text" },
    { id: "price", type: "text" },
  ],
};

/** The variables every offer has (the editor's labels name them: var_<id>, field_<id>). @type {VarDef[]} */
export const OFFER_VARS = [
  { id: "game", type: "text" },
  { id: "items", type: "text" },
  { id: "type", type: "text" },
  { id: "isGame", type: "yesno" },
  { id: "isExpansion", type: "yesno" },
  { id: "isAccessories", type: "yesno" },
  { id: "isInsert", type: "yesno" },
  { id: "games", type: "list", as: "item", fields: ITEM_FIELDS },
  { id: "expansions", type: "list", as: "item", fields: ITEM_FIELDS },
  { id: "upgrades", type: "list", as: "item", fields: ITEM_FIELDS },
  { id: "accessories", type: "list", as: "item", fields: ITEM_FIELDS },
  { id: "others", type: "list", as: "item", fields: ITEM_FIELDS },
  { id: "single", type: "yesno" },
  { id: "alone", type: "text", fields: ITEM_FIELDS },
  { id: "allIn", type: "yesno" },
  { id: "setOnly", type: "yesno" },
  { id: "split", type: "yesno" },
  {
    id: "sleeves",
    type: "list",
    as: "sleeve",
    fields: [
      { id: "count", type: "text" },
      { id: "brand", type: "text" },
      { id: "size", type: "text" },
      { id: "thickness", type: "text" },
    ],
  },
  {
    id: "inserts",
    type: "list",
    as: "insert",
    fields: INSERT_FIELDS,
  },
  { id: "oneInsert", type: "yesno" },
  { id: "insert", type: "text", fields: INSERT_FIELDS },
  { id: "blurb", type: "text" },
  { id: "players", type: "text" },
  { id: "playtime", type: "text" },
  { id: "age", type: "text" },
  { id: "year", type: "text" },
  { id: "designer", type: "text" },
  { id: "publisher", type: "text" },
  { id: "bggUrl", type: "text" },
  { id: "played", type: "text" },
  { id: "plays", type: "number" },
  { id: "timesPlayed", type: "text" },
  { id: "total", type: "text" },
  { id: "sum", type: "text" },
  { id: "bundle", type: "yesno" },
  { id: "negotiable", type: "yesno" },
  { id: "copies", type: "number" },
  { id: "unlimited", type: "yesno" },
  { id: "toOrder", type: "yesno" },
  { id: "days", type: "number" },
  DELIVERIES,
  { id: "exchange", type: "text" },
  { id: "wanted", type: "text" },
  { id: "site", type: "text" },
  { id: "controlled", type: "yesno" },
  { id: "asksPrice", type: "yesno" },
  { id: "asksCondition", type: "yesno" },
  { id: "asksExchange", type: "yesno" },
];

/** The variables a list post has. @type {VarDef[]} */
export const LIST_VARS = [
  { id: "games", type: "text" },
  { id: "count", type: "number" },
  {
    id: "offers",
    type: "list",
    as: "offer",
    fields: [
      { id: "game", type: "text" },
      { id: "title", type: "text" },
      { id: "items", type: "text" },
      { id: "total", type: "text" },
      { id: "sum", type: "text" },
      { id: "url", type: "text" },
      { id: "expansions", type: "list" },
      { id: "upgrades", type: "list" },
      { id: "accessories", type: "list" },
      { id: "inserts", type: "list" },
      {
        id: "portals",
        type: "list",
        fields: [
          { id: "name", type: "text" },
          { id: "url", type: "text" },
        ],
      },
    ],
  },
  DELIVERIES,
  { id: "exchange", type: "text" },
  { id: "wanted", type: "text" },
  { id: "site", type: "text" },
  { id: "controlled", type: "yesno" },
];

/** The carriers a portal's text names: none where the portal handles sending itself. @param {any} record @param {any} portal */
const deliveriesFor = (record, portal) => (portal?.delivery === "controlled" ? [] : record.deliveries || []);

/** The portal's own variables: where it goes, whether it handles delivery, what its own form asks for. @param {any} portal */
const portalScope = (portal) => ({
  site: portal?.id || "",
  controlled: portal?.delivery === "controlled",
  asksPrice: portalAsks("price", portal),
  asksCondition: portalAsks("condition", portal),
  asksExchange: portalAsks("exchange", portal),
});

/**
 * An offer's variables for a portal, in a language. @param {any} offer (its names in the language: ctx.inLang)
 * @param {{ inputs?: InputDef[] }} template @param {{ gameNames?: Record<string, string>, sampleVars?: Record<string, string> }} ctx
 * @param {{ portal?: any, lang: string }} opts @returns {Record<string, any>}
 */
export function offerScope(offer, template, ctx, { portal = null, lang }) {
  const items = offer.items || [];
  // what comes with the game counts: with an insert or sleeves it isn't one item alone (an insert can be sold apart,
  // sleeves go with their cards)
  const count = items.length + (offer.inserts || []).length;
  const several = count > 1;
  const setOnly = offer.setOnly === true;
  const item = (/** @type {any} */ x) => ({
    name: x.name || "",
    lang: x.lang || "",
    note: x.note || "",
    price: x.price && !setOnly ? x.price : "",
  });
  const of = (/** @type {string} */ kind) => items.filter((x) => x.kind === kind).map(item);
  const single = items.length === 1 && count === 1 && !offer.sleeves?.length && !offer.allIn;
  const one = single ? items[0] : null;
  const left = copiesLeft(offer);
  const game = ctx.gameNames?.[offer.game] || offer.game || "";
  const inserts = (offer.inserts || []).map((/** @type {any} */ x) => ({
    name: x.name || "",
    material: x.material || "",
    fits: [game, ...(x.fits || [])].filter(Boolean).join(", "),
    allIn: !!x.allIn,
    // what it holds: the expansions it's for, or all of them (one or the other line)
    for: !x.allIn && !!x.fits,
    sleeves: String(tr(x, "sleeves", lang) ?? ""),
    url: x.url || "",
  }));
  const p = offer.price || {};
  const type = offer.type || "game";
  const plays = Math.max(0, Math.floor(Number(offer.plays)) || 0);
  /** @type {Record<string, any>} */
  const scope = {
    ...offer.about,
    // BGG's description is in English: a listing in another language gets only one you wrote yourself
    blurb: lang === BASE || !offer.typed || offer.typed.blurb ? offer.about?.blurb || "" : "",
    game,
    items: items
      .filter((x) => x.kind !== "game")
      .map((x) => x.name)
      .join(", "),
    type,
    isGame: type === "game",
    isExpansion: type === "expansion",
    isAccessories: type === "accessories",
    isInsert: type === "insert",
    games: of("game"),
    expansions: of("expansion"),
    upgrades: of("upgrade"),
    accessories: of("accessory"),
    others: items.filter((x) => x.kind !== "game").map(item),
    single,
    // one item alone is what the title says: a line of its own only with its edition's language or a note
    alone: one && (one.lang || one.note) ? { ...item(one), price: "" } : "",
    allIn: !!offer.allIn,
    setOnly: several && setOnly,
    split: several && offer.setOnly === false,
    sleeves: (offer.sleeves || []).map((/** @type {any} */ s) => ({
      count: s.count || "",
      brand: s.brand || "",
      size: s.size || "",
      thickness: Number(s.microns) > 0 ? `${s.microns} µm` : "",
    })),
    inserts,
    oneInsert: inserts.length === 1,
    insert: inserts.length === 1 ? inserts[0] : "",
    // what it says of its plays: exact (their number), unplayed (exactly none), rough, new; "" says nothing
    played: offer.played === "none" ? "" : offer.played === "exact" && !plays ? "unplayed" : offer.played || "",
    plays: String(plays),
    timesPlayed: timesPlayed(plays, lang),
    total: p.total || "",
    sum: p.sum || "",
    bundle: !!p.sum && p.sum !== p.total,
    negotiable: !!p.negotiable,
    copies: left === null ? "" : String(left),
    unlimited: left === null,
    toOrder: !!offer.toOrder,
    days: offer.toOrder && Number(offer.days) > 0 ? String(offer.days) : "",
    deliveries: deliveriesFor(offer, portal),
    exchange: offer.exchange || "",
    wanted: offer.exchange && offer.exchange !== "no" ? offer.wanted || "" : "",
    ...portalScope(portal),
  };
  for (const i of template.inputs || []) scope[i.id] = inputValue(i, offer, ctx);
  return scope;
}

/**
 * A list post's variables for a portal, in a language: the offers still for sale, each with what it has and the
 * portals it's listed on (not this one: the post is there). @param {any} list @param {{ inputs?: InputDef[] }} template
 * @param {{ gameNames?: Record<string, string>, portalNames?: Record<string, string>, sampleVars?: Record<string, string>,
 *   title?: (offer: any) => string }} ctx title: an offer's title as the offer template makes it for this portal
 * @param {{ portal?: any, lang: string }} opts @returns {Record<string, any>}
 */
export function listScope(list, template, ctx, { portal = null }) {
  const open = (list.offers || []).filter((/** @type {any} */ o) => !soldOut(o));
  const games = [...new Set(open.map((/** @type {any} */ o) => ctx.gameNames?.[o.game] || o.game).filter(Boolean))];
  const offers = open.map((/** @type {any} */ offer) => {
    const names = (/** @type {string} */ kind) =>
      (offer.items || []).filter((/** @type {any} */ x) => x.kind === kind).map((/** @type {any} */ x) => x.name);
    const listed = Object.entries(offer.listings || {}).filter(
      ([id, l]) => /** @type {any} */ (l)?.url && id !== portal?.id,
    );
    const game = ctx.gameNames?.[offer.game] || offer.game || "";
    return {
      game,
      title: ctx.title ? ctx.title(offer) : game,
      items: (offer.items || [])
        .filter((/** @type {any} */ x) => x.kind !== "game")
        .map((/** @type {any} */ x) => x.name)
        .join(", "),
      total: offer.price?.total || "",
      sum: offer.price?.sum || "",
      url: /** @type {any} */ (listed[0]?.[1])?.url || "",
      expansions: names("expansion"),
      upgrades: names("upgrade"),
      accessories: names("accessory"),
      inserts: (offer.inserts || []).map((/** @type {any} */ x) => x.name).filter(Boolean),
      portals: listed.map(([id, l]) => ({ name: ctx.portalNames?.[id] || id, url: /** @type {any} */ (l).url })),
    };
  });
  /** @type {Record<string, any>} */
  const scope = {
    games: games.join(", "),
    count: String(open.length),
    offers,
    deliveries: deliveriesFor(list, portal),
    exchange: list.exchange || "",
    wanted: list.exchange && list.exchange !== "no" ? list.wanted || "" : "",
    ...portalScope(portal),
  };
  for (const i of template.inputs || []) scope[i.id] = inputValue(i, list, ctx);
  return scope;
}

/** Whether a tick follows the offer (its sleeves) and wasn't set on it. @param {any} i @param {any} record */
export const inputIsAuto = (i, record) => !!i.auto && typeof record.inputs?.[i.id] !== "boolean";

/**
 * An input's value for an offer (or a list post): what it set (offer.inputs), or the input's default; your own
 * variables still empty get a made-up value on the template page (ctx.sampleVars).
 * @param {InputDef} i @param {any} record @param {{ sampleVars?: Record<string, string> }} ctx
 */
export function inputValue(i, record, ctx) {
  const own = record.inputs?.[i.id];
  let v =
    own !== undefined && own !== null
      ? own
      : i.kind === "yesno"
        ? i.auto === "sleeves"
          ? !!record.sleeves?.length && record.played !== "new"
          : !!i.default
        : (i.default ?? (i.kind === "lines" ? [] : ""));
  if (Array.isArray(v)) v = v.filter((x) => String(x ?? "").trim());
  if (i.kind !== "yesno" && !String(v ?? "").trim() && ctx.sampleVars?.[i.id]) v = ctx.sampleVars[i.id];
  return v;
}
