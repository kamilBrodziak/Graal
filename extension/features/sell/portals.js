// @ts-check
// Sale portals (OLX, the forum's Giełda, eBay…): what each one is – its format, languages, the fields its own form
// has (a price, the condition, exchanges) and whether it handles delivery itself. The built-in ones are
// portals.json; yours (portals.json in the config folder: { portals: { <id>: changes or a portal of your own } })
// are merged on top, per portal. Teaching a portal (how to fill in its "new offer" page) comes later: `taught` holds
// when it was taught.
import BUILT_IN from "./portals.json" with { type: "json" };
import { BASE } from "../../core/lang.js";

export const PORTAL_FORMATS = ["text", "bbcode", "html"];
/** own: the offer describes delivery (methods with prices); controlled: the portal handles it (methods per its rule) */
export const DELIVERY_MODES = ["own", "controlled"];
/** The offer's parts a portal's own form may ask for: its section is then left out there. */
export const PORTAL_FIELDS = ["price", "condition", "exchange"];

/** A portal with every field set. @param {any} p */
const complete = (p) => ({
  id: p.id,
  name: p.name || p.id,
  country: p.country || "",
  // the currency its posts show prices in; "" = your main currency (Settings › Prices)
  currency: typeof p.currency === "string" ? p.currency.toUpperCase() : "",
  url: p.url || "",
  // the address of a listing on it (a pattern: "your offer" page after publishing), so a fill records it
  listingUrl: p.listingUrl || "",
  format: PORTAL_FORMATS.includes(p.format) ? p.format : "text",
  langs: Array.isArray(p.langs) && p.langs.length ? [...p.langs] : [BASE],
  fields: Object.fromEntries(PORTAL_FIELDS.map((f) => [f, !!p.fields?.[f]])),
  delivery: DELIVERY_MODES.includes(p.delivery) ? p.delivery : "own",
  titleMax: Number(p.titleMax) || 0,
  textMax: Number(p.textMax) || 0,
  on: p.on !== false,
  taught: p.taught || null,
});

/**
 * Every portal: the built-in ones with your changes, then your own. `langs` keeps only languages you have (else
 * English). -> [{ id, name, country, url, format, langs, fields, delivery, titleMax, textMax, on, taught, builtIn }]
 * @param {any} own portals.json from the config folder @param {string[]} [have] the languages in use (core/lang.js LANGS)
 */
export function portalList(own, have) {
  const mine = own?.portals || {};
  const builtIn = BUILT_IN.portals.map((p) => ({
    ...complete({ ...p, ...(mine[p.id] || {}), id: p.id, fields: { ...p.fields, ...(mine[p.id]?.fields || {}) } }),
    builtIn: true,
  }));
  const ids = new Set(builtIn.map((p) => p.id));
  const added = Object.entries(mine)
    .filter(([id]) => !ids.has(id))
    .map(([id, p]) => ({ ...complete({ ...p, id }), builtIn: false }));
  const out = [...builtIn, ...added];
  if (!have) return out;
  for (const p of out) {
    p.langs = p.langs.filter((l) => have.includes(l));
    if (!p.langs.length) p.langs = [BASE];
  }
  return out;
}

/** The portals you sell on (switched on). @param {any} own @param {string[]} [have] */
export const activePortals = (own, have) => portalList(own, have).filter((p) => p.on);

/** The currency a portal's posts show prices in. @param {any} portal @param {string} main your main currency */
export const portalCurrency = (portal, main) => portal?.currency || main || "PLN";

/** True when it's one of the built-in portals. @param {string} id */
export const isBuiltIn = (id) => BUILT_IN.portals.some((p) => p.id === id);

/** An id for a new portal of yours, from its name ("My shop" -> "myShop", then "myShop2"). @param {any} own @param {string} name */
export function newPortalId(own, name) {
  const words = String(name || "portal")
    .normalize("NFKD")
    .replace(/[^\w\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const base =
    words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join("") || "portal";
  const taken = new Set([...BUILT_IN.portals.map((p) => p.id), ...Object.keys(own?.portals || {})]);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}${n}`;
  return id;
}

/** The section kinds a portal's own form replaces (left out of its description). */
const FIELD_OF_KIND = { price: "price", condition: "condition", exchange: "exchange" };

/** True when the portal's form asks for what this section says (so it's left out there). @param {string} kind @param {any} portal */
export const portalAsks = (kind, portal) => !!(portal && FIELD_OF_KIND[kind] && portal.fields?.[FIELD_OF_KIND[kind]]);
