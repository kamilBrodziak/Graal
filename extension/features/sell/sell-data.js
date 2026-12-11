// The Sell page (#/sell) and an offer's page (#/sell/<id>): your offers (sell.json, features/sell/offers.js) as the
// components read and change them, what the preview renders with, and where an offer's photos are.
import { reactive, toRaw } from "../../core/vendor/reactivity.js";
import { autosave } from "../../core/data/autosave.js";
import { newId } from "../../core/id.js";
import { LANGS, BASE } from "../../core/lang.js";
import { state, saveSell, latestSellTemplate, gameNames, priceConverter } from "../../app/state.js";
import { rs, dataVersion } from "../../app/reactive-state.js";
import { search as searchItems } from "../games/bgg.js";
import { gameCost } from "../games/costs.js";
import { allItems } from "../games/games-data.js";
import { newOffer, offersList, offerFor, money } from "./offers.js";
import { activePortals, portalList, portalCurrency } from "./portals.js";

/** The offer page's tabs (its rail). */
export const OFFER_TABS = ["contents", "price", "description", "photos", "listings"];

/** What the pages show: the list's tab, the offer open and its tab, the preview's portal and language. */
export const sv = reactive({ tab: "open", id: "", otab: "contents", pv: "", lang: "" });

export const persist = autosave(() => saveSell(), { delay: 300, what: "sell" });

const have = () => LANGS.map((l) => l.id);
/** Every portal (Settings › Portals), the ones off too. */
export const allPortals = () => portalList(rs.portals, have());
/** The portals you sell on: the preview's tabs, the offer's listings. */
export const portals = () => activePortals(rs.portals, have());

/** Your offers, reactive. */
export const offers = () => rs.sell.offers;
/** The offers the list shows on its tab. */
export const shownOffers = (which = sv.tab) => offersList(offers(), which);
/** The offer open on its page, or null. */
export const current = () => offers()[sv.id] || null;

/** An offer was changed: it's saved, and its "last changed" moves. */
export function changed(offer = current()) {
  if (!offer) return;
  offer.updatedAt = new Date().toISOString();
  persist();
}

/** Games in your collection for "New offer" (not expansions): the ones you want to sell (BGG "fortrade") first,
 * then by name. */
export const findGames = (q) =>
  searchItems(
    allItems().filter((x) => x.type !== "expansion" && x.inCollection),
    q,
    { limit: 200 },
  )
    .sort((a, b) => Number(!!b.status?.fortrade) - Number(!!a.status?.fortrade) || a.name.localeCompare(b.name))
    .slice(0, 10);

/** A new offer for a game (a bgg.json item, or a name you typed), saved. -> its id */
export function createOffer(pick, type = "game") {
  const id = newId("o");
  const offer = newOffer(
    toRaw(state.bgg),
    { bggId: pick.id || "", name: pick.name },
    {
      id,
      type,
      models: state.models,
      sleeves: state.settings.sleeves || [],
      // the first portal you sell on decides it
      currency: portalCurrency(portals()[0], mainCurrency()),
    },
  );
  offers()[id] = offer;
  persist();
  return id;
}

/** Delete an offer (sell.json keeps no copy: a backup does). */
export function removeOffer(id) {
  delete offers()[id];
  persist();
}

/** Your main currency (Settings › Prices). */
export const mainCurrency = () => state.settings.currency || "PLN";
/** The currencies you use (Settings › Prices). */
export const currencies = () => state.settings.currencies || [mainCurrency()];

/** An amount in the app's words ("250 zł"), or "". @param {any} amount @param {string} currency @param {string} lang */
export const moneyText = (amount, currency, lang) =>
  amount === null || amount === undefined || amount === "" ? "" : money(Number(amount), currency, lang);

/** What you paid for the game with what the offer has from your collection, in the offer's currency (a hint beside
 * its price), or "". */
export function paidHint(offer, lang) {
  dataVersion.value;
  const db = toRaw(state.bgg);
  const game = offer?.bggId && db.items[offer.bggId];
  if (!game) return "";
  const cur = offer.price?.currency || mainCurrency();
  const refs = new Set((offer.items || []).map((x) => x.ref).filter(Boolean));
  const cost = gameCost(db, game, cur, priceConverter(), null, (e) => refs.has(e.id));
  return cost.total ? moneyText(Math.round(cost.total), cur, lang) : "";
}

/**
 * An offer, or the list post (a list template), as a portal gets it: its prices worded in the portal's currency and
 * language (converted at today's rate when the offer's currency is another).
 */
export function asPortalGets(thing, template, portal, lang) {
  const conv = priceConverter();
  const to = { currency: portalCurrency(portal, mainCurrency()), lang, convert: (a, f, t) => conv(a, f, t).value };
  if (template.kind === "list") return { ...thing, offers: thing.offers.map((o) => offerFor(o, to)) };
  // read through the reactive offer: the preview follows your changes
  return offerFor(thing, to);
}

/** The language the preview shows for a portal: the one picked if the portal gets it, else its first. */
export const langFor = (portal) => (portal?.langs.includes(sv.lang) ? sv.lang : portal?.langs[0] || BASE);

/** What an offer (or the list post) renders with: game names in the language, the offer template, portal names. */
export const renderCtx = (lang) => ({
  gameNames: gameNames(lang),
  offerTemplate: latestSellTemplate("sell"),
  portalNames: Object.fromEntries(allPortals().map((p) => [p.id, p.name])),
});

/** The list post of your offers still for sale (the list template renders it). */
export const listPost = () => ({ offers: shownOffers("open"), sections: {} });
