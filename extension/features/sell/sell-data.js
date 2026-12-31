// The Sell page (#/sell) and an offer's page (#/sell/<id>): your offers (sell.json, features/sell/offers.js) as the
// components read and change them, what the preview renders with, and where an offer's photos are. With Models turned
// off (Settings › Features) insert offers and an offer's inserts are as if they weren't there (kept in sell.json); with
// Orders & prices off – or privacy on – nothing says what you paid.
import { reactive, toRaw } from "../../core/vendor/reactivity.js";
import { autosave } from "../../core/data/autosave.js";
import { newId } from "../../core/id.js";
import { LANGS, BASE } from "../../core/lang.js";
import {
  state,
  saveSell,
  sellTemplate,
  gameNames,
  itemNames,
  priceConverter,
  thumbUrl,
  modelDir,
} from "../../app/state.js";
import { currentLanguage } from "../../core/ui/component/labels.js";
import { orderPhotos, photosIn } from "../models/files.js";
import { renderSell } from "./sections/render.js";
import { fillJob } from "./fill.js";
import { askPortalAccess, storeFillFiles, sendFill } from "./fill-sync.js";
import { teachStatus } from "./teaching.js";
import { rs, dataVersion, features, priv } from "../../app/reactive-state.js";
import { search as searchItems, expansionsOf } from "../games/bgg.js";
import { itemsCost, formatMoney } from "../games/costs.js";
import { leftOf } from "../games/pieces.js";
import { allItems } from "../games/games-data.js";
import {
  newOffer,
  offersList,
  offerFor,
  localNames,
  suggestPrice,
  factsOf,
  insertFilament,
  insertsFor,
} from "./offers.js";
import { autoOf, refreshOffer, type as typeOver, untype, usualInputs } from "./auto.js";
import { offerScope } from "./sections/scope.js";
import { offerAt } from "./sections/filled.js";
import { activePortals, portalList, portalCurrency } from "./portals.js";
import { carrierList, packingOf, parcelOf, deliveriesOf, deliveriesSaid, carriersSaid } from "./delivery.js";

/** The offer page's tabs (its rail). */
export const OFFER_TABS = ["offer", "description", "photos"];

/** What the pages show: the list's tab, the offer open and its tab, the preview's portal and language. */
/** sec: the section of the offer you're on (outlined in the preview, which scrolls to it); fields: the sections showing their fields */
export const sv = reactive({ tab: "open", id: "", otab: "offer", pv: "", lang: "", sec: "", fields: {} });

export const persist = autosave(() => saveSell(), { delay: 300, what: "sell" });

const have = () => LANGS.map((l) => l.id);
/** Every portal (Settings › Portals), the ones off too. */
export const allPortals = () => portalList(rs.portals, have());
/** The portals you sell on: the preview's tabs, the offer's listings. */
export const portals = () => activePortals(rs.portals, have());

/** Every carrier (Settings › Delivery), the ones you don't use and the removed ones too. */
export const carriers = () => carrierList(rs.delivery);
/** The parcel an offer makes: its box with room for packing. */
export const parcel = (offer) => {
  dataVersion.value;
  return parcelOf(offer, toRaw(state.bgg), packingOf(rs.delivery));
};
/** How an offer is sent: the carriers you use, each with its size and price for this offer. */
export const deliveries = (offer) => deliveriesOf(offer, carriers(), parcel(offer));

/** Your offers, reactive. */
export const offers = () => rs.sell.offers;
/** An offer of the parts turned on: an insert offer only with Models. */
export const offerShown = (o) => !!o && (o.type !== "insert" || features().myModels);
/** An offer as the parts turned on have it: without its inserts while Models is turned off. */
const inParts = (o) => (features().myModels ? o : { ...o, inserts: [] });
/** Your offers of the parts turned on: still for sale, sold out or all. */
export const shownOffers = (which = "open") => offersList(offers(), which).filter(offerShown);
/** The offer open on its page, or null. */
export const current = () => (offerShown(offers()[sv.id]) ? offers()[sv.id] : null);

/** An offer was changed: it's saved, and its "last changed" moves. */
export function changed(offer = current()) {
  if (!offer) return;
  offer.updatedAt = new Date().toISOString();
  persist();
}

/** A game's names to search by (its own and its translations), keyed apart from an item's own. */
const gameNamesOf = (game) =>
  game ? Object.fromEntries([game.name, ...Object.values(game.names || {})].map((n, i) => [`game${i}`, n])) : {};

/** What "New offer" searches for an offer type: games you own (the ones you want to sell – BGG
 * "fortrade" – first), expansions you own (BGG's) and your own ones, your upgrades (not
 * the ones you sold) or your insert models. */
export const findGames = (q, type = "game") => {
  // an upgrade or an insert model is found by its game's name too (in any language it has): "SETI" finds SETI's
  if (type === "accessories")
    return searchItems(
      Object.values(rs.bgg.extras || {})
        .filter((x) => x.kind === "upgrade" && leftOf(rs.bgg, x.id))
        .map((x) => ({ ...x, names: { ...x.names, ...gameNamesOf(rs.bgg.items[x.baseId]) } })),
      q,
      { limit: 10 },
    );
  if (type === "insert")
    return searchItems(
      (features().myModels ? state.models : []).map((m) => ({
        id: m.id,
        model: m.id,
        name: m.title || m.game,
        game: m.game,
        names: { game: m.game || "" },
      })),
      q,
      { limit: 10 },
    );
  const exp = type === "expansion";
  const own = exp
    ? Object.values(rs.bgg.extras || {}).filter((x) => x.kind === "expansion" && leftOf(rs.bgg, x.id))
    : [];
  // only what you own: a wishlist or preordered game isn't yours to sell
  return searchItems([...allItems().filter((x) => (x.type === "expansion") === exp && x.status?.own), ...own], q, {
    limit: 200,
  })
    .sort((a, b) => Number(!!b.status?.fortrade) - Number(!!a.status?.fortrade) || a.name.localeCompare(b.name))
    .slice(0, 10);
};

/** A new offer for a game (a bgg.json item, or a name you typed), saved. -> its id */
export function createOffer(pick, type = "game") {
  const id = newId("o");
  const offer = newOffer(
    toRaw(state.bgg),
    { bggId: pick.model ? "" : pick.id || "", name: pick.name, model: pick.model },
    {
      id,
      type,
      models: features().myModels ? state.models : [],
      sleeves: state.settings.sleeves || [],
      // the first portal you sell on decides it
      currency: portalCurrency(portals()[0], mainCurrency()),
    },
  );
  refreshOffer(offer, toRaw(state.bgg), state.settings.sleeves || []);
  // how you're paid and pickup, as on your latest offer
  const last = offersList(toRaw(state.sell.offers)).sort((a, b) => String(b.createdAt).localeCompare(a.createdAt))[0];
  offer.inputs = usualInputs(last, sellTemplate("sell"));
  offers()[id] = offer;
  persist();
  return id;
}

/**
 * The offer's contents started again from your collection for its type (after you changed it): what it sells, its
 * sleeves and inserts, how many copies, the facts – as a new offer of that type would have them. An expansion offer
 * takes the expansion the offer lists, else the first one of the game you own. Its price, photos, listings, sales,
 * description settings and notes stay.
 */
export function restartOffer(offer) {
  const db = toRaw(state.bgg);
  const type = offer.type || "game";
  /** @type {{ bggId: string, name: string, model?: string }} */
  let pick = { bggId: offer.bggId || "", name: offer.game || "" };
  // an insert offer: the insert model it has
  if (type === "insert" && offer.inserts?.[0]?.model) pick.model = offer.inserts[0].model;
  if (type === "expansion") {
    const listed = (offer.items || []).find((x) => x.kind === "expansion" && x.ref)?.ref;
    const owned = offer.bggId ? expansionsOf(db, offer.bggId).find((e) => e.inCollection && e.status?.own)?.id : "";
    pick = { bggId: listed || owned || "", name: offer.game || "" };
  }
  const fresh = newOffer(db, pick, {
    id: offer.id,
    type,
    models: features().myModels ? state.models : [],
    sleeves: state.settings.sleeves || [],
    currency: offer.price?.currency || mainCurrency(),
  });
  // an expansion not found: the game stays what it was
  if (type === "expansion" && !fresh.game) Object.assign(fresh, { game: offer.game, bggId: offer.bggId });
  for (const k of ["game", "bggId", "items", "allIn", "setOnly", "sleeves", "inserts", "copies", "about"])
    offer[k] = fresh[k];
  // what you said of its plays stays
  offer.typed = Object.fromEntries(Object.entries(offer.typed || {}).filter(([k]) => ["played", "plays"].includes(k)));
  refreshOffer(offer, toRaw(state.bgg), state.settings.sleeves || []);
  changed(offer);
}

/** Your offers not sold out brought up to date with your collection (auto.js: all you didn't type yourself). */
export function refreshOffers() {
  let any = false;
  for (const o of Object.values(offers()))
    if (refreshOffer(o, toRaw(state.bgg), state.settings.sleeves || [])) any = true;
  if (any) persist.quiet();
}

/** You changed one of the values that follow your collection (auto.js): it stays as you typed it. */
export function typed(offer, key) {
  typeOver(offer, key);
  changed(offer);
}

/** Values of an offer follow your collection again. */
export function backToAuto(offer, ...keys) {
  untype(offer, keys, toRaw(state.bgg), state.settings.sleeves || []);
  changed(offer);
}

/** The plays logged of what the offer sells. */
export const playsLogged = (offer) => {
  dataVersion.value;
  return autoOf(offer, toRaw(state.bgg), []).plays;
};

/** Offers you deleted (sell.json `trash`), newest first. */
export const trashed = () =>
  Object.values(rs.sell.trash || {})
    .filter(offerShown)
    .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));

/** Delete an offer: it moves to the trash (Sell › Trash brings it back; nothing is deleted for good). */
export function removeOffer(id) {
  const offer = offers()[id];
  if (!offer) return;
  (rs.sell.trash ||= {})[id] = { ...toRaw(offer), deletedAt: new Date().toISOString() };
  delete offers()[id];
  persist();
}

/** An offer from the trash back among your offers. */
export function restoreOffer(id) {
  const offer = rs.sell.trash?.[id];
  if (!offer) return;
  const { deletedAt: _deletedAt, ...back } = toRaw(offer);
  offers()[id] = back;
  delete rs.sell.trash[id];
  persist();
}

/* ---------- the cover: an offer's first photo, small, in the config folder's thumbs/ (sell-<id>.jpg) ---------- */

const coverId = (offer) => `sell-${offer.id}`;
/** Cover pictures shown: thumb id -> object URL ("" while loading or none). */
const covers = reactive(new Map());

/** The offer's cover picture (an object URL), or "" (no photos yet). */
export function coverOf(offer) {
  if (!offer?.photos?.cover) return "";
  const id = coverId(offer);
  if (!covers.has(id)) {
    covers.set(id, "");
    thumbUrl(id).then((u) => covers.set(id, u));
  }
  return covers.get(id);
}

/** The offer's first photo became its cover: saved small, shown everywhere. */
export async function setCover(offer, blob, name) {
  const id = coverId(offer);
  await state.store.saveThumb(id, blob);
  const old = state.thumbUrls.get(id);
  if (old) URL.revokeObjectURL(old);
  state.thumbUrls.delete(id);
  covers.delete(id);
  offer.photos.cover = name;
  persist.quiet();
}

/** Your main currency (Settings › Prices). */
export const mainCurrency = () => state.settings.currency || "PLN";
/** The currencies you use (Settings › Prices). */
export const currencies = () => state.settings.currencies || [mainCurrency()];

/** An amount in the app's words ("250 zł"), or "". @param {any} amount @param {string} currency @param {string} lang */
export const moneyText = (amount, currency) =>
  amount === null || amount === undefined || amount === "" ? "" : formatMoney(Number(amount), currency);

/**
 * What the offer cost you, in its currency, or null (nothing priced): what you paid for what it has from your
 * collection (the game, expansions, upgrades it lists) and the filament of its inserts (their models' grams × the price
 * of their filament, Settings › Materials; with Models turned on). Whole units, cents under 100 (an insert's few złoty).
 */
export function paidAmount(offer) {
  dataVersion.value;
  if (!offer) return null;
  const cur = offer.price?.currency || mainCurrency();
  const conv = priceConverter();
  const things = (offer.items || []).filter((x) => x.ref).map(({ ref }) => ({ ref }));
  const total = itemsCost(toRaw(state.bgg), things, cur, conv) + filamentOf(offer, cur);
  if (!total) return null;
  return total < 100 ? Math.round(total * 100) / 100 : Math.round(total);
}

/** The filament of an offer's inserts, in a currency (0 while Models is turned off). */
export function filamentOf(offer, currency) {
  const filament = features().myModels ? insertFilament(toRaw(offer), state.models, state.settings) : 0;
  return filament ? priceConverter()(filament, mainCurrency(), currency).value : 0;
}

/** What you paid, in words ("2 344 PLN": a hint beside the price), or "". */
export const paidHint = (offer) =>
  features().orders ? priv(moneyText(paidAmount(offer), offer?.price?.currency || mainCurrency())) : "";

/** The price to ask: Settings › Prices' share of what you paid (null without a price paid). */
export const suggestedPrice = (offer) => {
  const f = features();
  // it'd tell what you paid; an insert's cost is only its filament: a share of it is no price
  if (!f.orders || f.privacy || offer?.type === "insert") return null;
  return suggestPrice(paidAmount(offer), Number(state.settings.sellShare) || 60);
};

/**
 * An offer, or the list post (a list template), as a portal gets it: its prices worded in the portal's currency and
 * language (converted at today's rate when the offer's currency is another).
 */
export function asPortalGets(thing, template, portal, lang) {
  const conv = priceConverter();
  const to = { currency: portalCurrency(portal, mainCurrency()), lang, convert: (a, f, t) => conv(a, f, t).value };
  if (template.kind === "list")
    return {
      ...thing,
      offers: thing.offers.map((o) => offerFor(inParts(o), to)),
      deliveries: offerFor({ deliveries: carriersSaid(carriers()) }, to).deliveries,
    };
  // read through the reactive offer: the preview follows your changes
  return offerFor({ ...inParts(thing), deliveries: deliveriesSaid(thing, carriers(), parcel(thing)) }, to);
}

/** Where an offer's text is shown and edited (sections/filled.js): the preview's portal, in the language it shows. */
export function placeOf(portal, lang) {
  const template = toRaw(sellTemplate("sell"));
  return offerAt(template, portal?.id || "", lang, (offer) => {
    const got = portal ? asPortalGets(offer, template, portal, lang) : offer;
    const x = renderCtx(lang).inLang(lang, got);
    return offerScope(x.offer, template, x.ctx, { portal, lang });
  });
}

/** What of your collection the offer could sell too: the game's own things and your inserts for it that it doesn't list. */
export function couldAdd(offer) {
  dataVersion.value;
  const db = toRaw(state.bgg);
  if (!offer.bggId || !db.items[offer.bggId]) return [];
  const models = features().myModels ? state.models : [];
  const all = newOffer(db, { bggId: offer.bggId, name: offer.game }, { id: "", models, sleeves: [] }).items;
  const listed = new Set((offer.items || []).map((x) => x.ref));
  const inserts = insertsFor(models, db.items[offer.bggId]);
  return [
    ...all.filter((x) => x.ref && !listed.has(x.ref)).map((x) => ({ key: x.ref, kind: x.kind, name: x.name, item: x })),
    ...inserts
      .filter((x) => !(offer.inserts || []).some((y) => y.model === x.model))
      .map((x) => ({ key: `insert:${x.model}`, kind: "insert", name: x.name, insert: x })),
  ];
}

/** An offer's own choice for a carrier (delivery.js: on, size, price); undefined goes back to what's suggested. */
export function setDelivery(offer, id, change) {
  const st = { ...(offer.delivery?.[id] || {}), ...change };
  for (const k of Object.keys(st)) if (st[k] === undefined) delete st[k];
  offer.delivery = { ...(offer.delivery || {}), [id]: st };
  changed(offer);
}

/** The language the preview shows for a portal: the one picked if the portal gets it, else its first. */
export const langFor = (portal) => (portal?.langs.includes(sv.lang) ? sv.lang : portal?.langs[0] || BASE);

/**
 * What an offer (or the list post) renders with: game names in the language, the offer template, portal names – and,
 * per language the portal gets, the offer's item names in it (`inLang`: sections/render.js renderSell).
 */
export function renderCtx(lang) {
  const ctx = {
    gameNames: gameNames(lang),
    offerTemplate: sellTemplate("sell"),
    portalNames: Object.fromEntries(allPortals().map((p) => [p.id, p.name])),
  };
  const local = (o, l, games) => localNames(o, games, itemNames(o.game, o.bggId, l));
  ctx.inLang = (l, thing) => {
    const games = gameNames(l);
    const c = { ...ctx, gameNames: games };
    if (thing.offers) return { ctx: c, offer: { ...thing, offers: thing.offers.map((o) => local(o, l, games)) } };
    return { ctx: c, offer: local(thing, l, games) };
  };
  return ctx;
}

/** The list post of your offers still for sale (the list template renders it). */
export const listPost = () => ({ offers: shownOffers("open"), sections: {} });

/* ---------- putting an offer (or the list post) up on a portal: the fill (fill.js, fill-sync.js) ---------- */

/** The offer's photos to upload, in your order (the ones left out skipped; an edited one's copy). Throws "NeedsPermission" when the folder
 * needs a click (the Photos tab's Allow). */
export async function photoFilesOf(offer) {
  const ph = toRaw(offer.photos || {});
  if (!ph.folder) return [];
  const dir = await modelDir(ph);
  const out = [];
  for (const p of orderPhotos(await photosIn(dir, ph.edits), ph.order, ph.excluded))
    if (!p.excluded) out.push(await p.handle.getFile());
  return out;
}

/** The offer's price in a portal's currency (converted at today's rate, rounded), or null. */
function priceIn(offer, portal) {
  const amount = offer.price?.amount;
  if (amount === null || amount === undefined || amount === "") return null;
  const from = offer.price.currency || mainCurrency();
  const to = portalCurrency(portal, mainCurrency());
  return from === to ? Number(amount) : Math.round(priceConverter()(Number(amount), from, to).value);
}

/** The bgg.json item whose facts a fill chooses a portal's options by: the game's, an expansion's own (BGG's), none for
 * accessories or an insert. */
function factsItem(offer) {
  const db = toRaw(state.bgg);
  if (offer.type === "expansion") {
    const ref = (offer.items || []).find((x) => x.kind === "expansion")?.ref;
    return (ref && db.items[ref]) || (offer.bggId && db.items[offer.bggId]) || null;
  }
  return offer.type === "game" || !offer.type ? (offer.bggId && db.items[offer.bggId]) || null : null;
}

/** Whether a portal's condition is "new": still in shrink, or an insert made for the buyer (a new print). */
const isNew = (offer) => offer.type === "insert" || offer.played === "new";

/**
 * Put an offer – or, with `list`, the list post of the offers still for sale – up on a portal: its "new offer" page
 * opens in a new tab with the fill panel, which fills the taught form screen by screen; you check it and publish it
 * yourself. Call it from your click (Chrome asks for access to the portal first).
 * -> "opened" | "notTaught" | "noUrl" | "refused" | "photosNeedOk"
 */
export async function startFill(offer, portal, { list = false } = {}) {
  if (teachStatus(portal).state === "none") return "notTaught";
  const access = await askPortalAccess(portal.taught?.url || portal.url);
  if (access !== "ok") return access;
  const lang = portal.langs[0];
  const template = sellTemplate(list ? "list" : "sell");
  const thing = list ? listPost() : offer;
  const r = renderSell(asPortalGets(thing, template, portal, lang), template, portal, { lang, ctx: renderCtx(lang) });
  let files = [];
  if (!list)
    try {
      files = await photoFilesOf(offer);
    } catch (e) {
      if (e.name === "NeedsPermission") return "photosNeedOk";
      throw e;
    }
  await storeFillFiles(files);
  const game = list ? null : factsItem(offer);
  const job = fillJob(
    toRaw(portal),
    {
      title: r.title,
      text: r.text,
      format: r.format,
      price: list ? null : priceIn(offer, portal),
      isNew: !list && isNew(offer),
      // a game's facts only for a game or an expansion (an insert has no players or play time)
      facts: factsOf(list || !game ? {} : toRaw(offer), game),
      type: list ? "list" : offer.type || "game",
    },
    { offerId: list ? "list" : offer.id, photos: files.length, lang: currentLanguage() },
  );
  await sendFill(job);
  return "opened";
}
