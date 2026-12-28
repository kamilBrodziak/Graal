// @ts-check
// Sell offers (the config folder's sell.json: `{ offers: { <id>: offer } }`): what you sell, in the shape the sell
// template renders (template/samples.js says it), plus what Graal keeps about it – the game it's for, where its
// photos are, where it's listed and whether it sold. A new offer starts from your collection: the game, the
// expansions you own (not preordered ones) and your own upgrades, the sleeves you put on them, your inserts for it and its BGG facts.
// An expansion offer starts from the expansion (from BGG or your own), its game being the base game.
import { basesOf, expansionsOf, extrasOf, findGame, shortExpansionName } from "../games/bgg.js";
import { gameFacts } from "./facts.js";
import { OFFER_TYPES } from "./template/defaults.js";
import { copiesLeft, lastSale, salesOf, soldOut } from "./stock.js";

/** What an offer is: a game with what comes with it, an expansion alone, upgrades / accessories only, an insert only. */
export { OFFER_TYPES };
/** The item kinds an offer lists (template/render.js contents). */
export const ITEM_KINDS = ["game", "expansion", "upgrade", "accessory"];

const norm = (/** @type {string} */ s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** "1–4" from [1, 4], "2" from [2, 2], "" from null. @param {[number, number] | null} r */
const span = (r) => (!r ? "" : r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`);

/**
 * The game's facts as the offer's `about` (the template's {{players}}, {{playtime}}, {{age}}, {{year}}, {{bggUrl}},
 * {{publisher}}). @param {any} it a bgg.json item
 */
export function aboutGame(it) {
  if (!it) return {};
  const f = gameFacts(it);
  return {
    blurb: it.blurb || "",
    players: span(f.players),
    playtime: span(f.playtime),
    age: f.age ? String(f.age) : "",
    year: it.year ? String(it.year) : "",
    publisher: f.publishers[0] || "",
    bggUrl: /^\d+$/.test(String(it.id)) ? `https://boardgamegeek.com/boardgame/${it.id}` : "",
  };
}

/**
 * Sleeves on the game and the expansions offered, one line per product: [{ count, brand, size, microns }].
 * @param {{ sleeves?: { productId: string, count: any }[] }[]} items @param {any[]} products Settings › Materials
 */
export function offerSleeves(items, products) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const it of items)
    for (const r of it?.sleeves || [])
      if (Number(r.count) > 0) counts.set(r.productId, (counts.get(r.productId) || 0) + Number(r.count));
  return [...counts].flatMap(([id, count]) => {
    const p = (products || []).find((x) => x.id === id);
    if (!p) return [];
    return [
      {
        count: String(count),
        brand: p.brand || "",
        size: String(p.size || "").replace(/x/i, " × ") + (p.size ? " mm" : ""),
        microns: p.microns ? String(p.microns) : "",
      },
    ];
  });
}

/**
 * Your insert models for a game: [{ name, material, url, model, fits, allIn, sleeves, i18n }] – its Printables page,
 * else MakerWorld's; what it holds as the model says (the expansions ticked on it, or all of them), the sleeves it's
 * made for (the model's {{sleeves}}, translated where the model has it).
 * @param {any[]} models @param {{ id?: string, name: string, names?: Record<string, string> }} game
 */
export function insertsFor(models, game) {
  const names = new Set([game.name, ...Object.values(game.names || {})].map(norm));
  return (models || []).filter((m) => (m.bggId && m.bggId === game.id) || names.has(norm(m.game))).map(insertOf);
}

/** The sleeves an insert model says it's for: its Sleeves input (models from before section templates: their variable). */
const sleevesOf = (/** @type {any} */ x) => x?.inputs?.sleeves || x?.vars?.sleeves || "";

/** An insert model as an offer's insert (insertsFor says what it has). @param {any} m */
export function insertOf(m) {
  const i18n = Object.fromEntries(
    Object.entries(m.i18n || {})
      .filter(([, x]) => sleevesOf(x))
      .map(([lang, x]) => [lang, { sleeves: sleevesOf(x) }]),
  );
  return {
    name: m.title || m.game,
    material: "",
    url: m.published?.printables?.url || m.published?.makerworld?.url || "",
    model: m.id,
    fits: Object.keys(m.expansions || {}).filter((n) => m.expansions[n]),
    allIn: !!m.allIn,
    sleeves: sleevesOf(m),
    ...(Object.keys(i18n).length ? { i18n } : {}),
  };
}

/**
 * The filament the offer's inserts take, in grams (their insert models' figure: models/files.js), or 0.
 * @param {any} offer @param {any[]} models
 */
export function insertGrams(offer, models) {
  let grams = 0;
  for (const x of offer?.inserts || []) {
    const m = x.model && (models || []).find((m) => m.id === x.model);
    grams += Number(m?.stats?.filament) || 0;
  }
  return grams;
}

/** An expansion picked for an expansion offer (a bgg.json expansion or your own one) and its base game. @param {any} db @param {string} id */
function expansionAndBase(db, id) {
  const own = db.extras?.[id];
  const exp = own?.kind === "expansion" ? own : db.items[id]?.type === "expansion" ? db.items[id] : null;
  const baseId = own ? own.baseId : basesOf(exp)[0];
  return { exp, own: !!own, base: (baseId && db.items[baseId]) || null };
}

/**
 * A new offer for a game in your collection (bgg.json), as it is now: the game, its expansions you have, your own
 * expansions and upgrades for it, their sleeves, your inserts for it and its facts. `type` "accessories" offers only
 * the upgrades, "insert" only the insert (as many copies as asked for: you can print more); "expansion" is for the
 * expansion picked (`pick.bggId`: a bgg.json expansion or your own one), its game the base game. An upgrade picked
 * (`pick.bggId`: your own upgrade) makes an accessories offer of it alone, an insert model picked (`pick.model`) an
 * insert offer of it, each for its own game. Prices are yours to fill in.
 * @param {any} db bgg.json's data @param {{ bggId?: string, name: string, model?: string }} pick
 * `currency`: the price's (your first portal's currency).
 * @param {{ id: string, type?: string, models?: any[], sleeves?: any[], currency?: string, now?: string }} opts
 */
export function newOffer(
  db,
  pick,
  { id, type = "game", models = [], sleeves = [], currency = "PLN", now = new Date().toISOString() },
) {
  const picked = type === "expansion" ? expansionAndBase(db, pick.bggId || "") : null;
  const ownUpgrade = db.extras?.[pick.bggId || ""];
  const upgrade = type === "accessories" && ownUpgrade?.kind === "upgrade" ? ownUpgrade : null;
  const model = type === "insert" && pick.model ? (models || []).find((m) => m.id === pick.model) : null;
  const game = picked
    ? picked.base
    : upgrade
      ? (upgrade.baseId && db.items[upgrade.baseId]) || null
      : model
        ? findGame(db, { bggId: model.bggId, name: model.game })
        : findGame(db, { bggId: pick.bggId, name: pick.name });
  const name = game?.name || (picked || upgrade ? "" : model ? model.game || "" : pick.name);
  /** @type {{ id?: string, kind: string, name: string, ref?: string, lang?: string, note?: string, price?: number | null }[]} */
  const items = [];
  const exps = game && !picked ? expansionsOf(db, game.id).filter((e) => e.inCollection && e.status?.own) : [];
  const extras = game && !picked ? extrasOf(db, game.id) : [];
  if (picked)
    items.push({
      kind: "expansion",
      name: picked.own ? picked.exp.name : shortExpansionName(picked.exp?.name || pick.name, name),
      ref: picked.exp?.id,
    });
  if (type === "game") {
    items.push({ kind: "game", name, ref: game?.id });
    for (const e of exps) items.push({ kind: "expansion", name: shortExpansionName(e.name, name), ref: e.id });
    for (const x of extras.filter((x) => x.kind === "expansion"))
      items.push({ kind: "expansion", name: x.name, ref: x.id });
  }
  if (upgrade) items.push({ kind: "upgrade", name: upgrade.name, ref: upgrade.id });
  else if (type === "game" || type === "accessories")
    for (const x of extras.filter((x) => x.kind === "upgrade"))
      items.push({ kind: "upgrade", name: x.name, ref: x.id });
  items.forEach((x, i) => Object.assign(x, { id: `i${i + 1}` }));
  const inserts = model ? [insertOf(model)] : game && !picked ? insertsFor(models, game) : [];
  // an expansion from BGG has its own facts and page; the base game's fill in what it hasn't
  const own = picked && !picked.own ? aboutGame(picked.exp) : {};
  const about = { ...aboutGame(game), ...Object.fromEntries(Object.entries(own).filter(([, v]) => v)) };
  return {
    id,
    type,
    game: name,
    bggId: game?.id || (upgrade || model ? "" : pick.bggId || ""),
    createdAt: now,
    updatedAt: now,
    items,
    allIn: false,
    setOnly: type === "game",
    sleeves:
      type === "game"
        ? offerSleeves([game || {}, ...exps], sleeves)
        : picked
          ? offerSleeves([picked.exp || {}], sleeves)
          : [],
    inserts: type === "game" || type === "insert" ? inserts.slice(0, 1) : [],
    about,
    copies: type === "insert" ? null : 1,
    toOrder: false,
    days: null,
    price: { amount: null, sum: null, currency, negotiable: true },
    exchange: "no",
    wanted: "",
    inputs: {},
    sections: {},
    photos: { folder: "", order: [], excluded: [] },
    listings: {},
    sales: [],
    notes: "",
  };
}

/* ---------- prices: numbers in the offer's currency, words in a portal's ---------- */

/** A price as you typed it ("250 zł", "1 299,50") -> a number, or null. @param {any} v */
export function parseAmount(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  // digits and separators only; a comma before the last one or two digits is the decimal one
  const s = String(v)
    .replace(/[^\d.,]/g, "")
    .replace(/,(?=\d{1,2}$)/, ".")
    .replace(/,/g, "");
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}

/**
 * An amount as a portal's post shows it, in its language: "250 zł", "€59", "1 299,50 zł" (whole amounts without
 * decimals). @param {number} amount @param {string} currency @param {string} [lang]
 */
export function money(amount, currency, lang = "en") {
  const whole = Math.round(amount * 100) % 100 === 0;
  try {
    return new Intl.NumberFormat(lang, {
      style: "currency",
      currency,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

/**
 * The offer as a portal gets it: its prices worded in the portal's currency and language (`price.total`, `.sum`, the
 * items' and the sale's), converted when the portal takes another currency (rounded to whole units: `converted`
 * says from what). The template renders it.
 * @param {any} offer @param {{ currency: string, lang?: string, convert?: (amount: number, from: string, to: string) => number }} to
 */
export function offerFor(offer, { currency, lang = "en", convert = (a) => a }) {
  const from = offer.price?.currency || currency;
  const other = from !== currency;
  /** @param {any} v */
  const word = (v) => {
    const n = parseAmount(v);
    if (n === null) return "";
    return money(other ? Math.round(convert(n, from, currency)) : n, currency, lang);
  };
  return {
    ...offer,
    items: (offer.items || []).map((/** @type {any} */ it) => ({ ...it, price: word(it.price) })),
    price: { ...offer.price, total: word(offer.price?.amount), sum: word(offer.price?.sum) },
    sales: salesOf(offer).map((/** @type {any} */ x) => ({ ...x, price: word(x.amount) })),
    converted: other ? { from, to: currency } : null,
  };
}

/**
 * An offer saved before what it has now: prices as text ("250 zł") get numbers, in `currency` (yours); a single
 * `sold` becomes its one sale (`sales`). Changes it in place.
 * @param {any} offer @param {string} currency -> whether it changed
 */
export function upgradeOffer(offer, currency) {
  if (!offer) return false;
  let changed = false;
  const p = offer.price;
  if (p && !("amount" in p)) {
    offer.price = {
      amount: parseAmount(p.total),
      sum: parseAmount(p.sum),
      currency,
      negotiable: p.negotiable !== false,
    };
    for (const it of offer.items || []) it.price = parseAmount(it.price);
    if (offer.sold) offer.sold = { at: offer.sold.at, amount: parseAmount(offer.sold.price) };
    changed = true;
  }
  if ("sold" in offer) {
    const sold = offer.sold;
    offer.sales = sold ? [{ id: "s1", at: sold.at || "", amount: sold.amount ?? null, paid: sold.paid ?? null }] : [];
    delete offer.sold;
    changed = true;
  }
  return changed;
}

/**
 * The game's facts a fill chooses a portal's options by (facts.js gameFacts): the offer's own (you may have changed
 * them on its page), else its game's in bgg.json. @param {any} offer @param {any} [game] a bgg.json item
 */
export function factsOf(offer, game) {
  const f = gameFacts(game);
  const a = offer?.about || {};
  /** @param {any} s -> [min, max] | null */
  const range = (s) => {
    const n = (String(s || "").match(/\d+/g) || []).map(Number);
    return n.length ? /** @type {[number, number]} */ ([Math.min(...n), Math.max(...n)]) : null;
  };
  return {
    players: range(a.players) || f.players,
    playtime: range(a.playtime) || f.playtime,
    age: Number((String(a.age || "").match(/\d+/) || [])[0]) || f.age,
    publishers: a.publisher ? [a.publisher, ...f.publishers.filter((p) => p !== a.publisher)] : f.publishers,
    categories: f.categories,
  };
}

/**
 * A price to ask from what you paid: `share` % of it, rounded to 5 (under 100) or 10 – or null without a price paid.
 * @param {number} paid @param {number} share
 */
export function suggestPrice(paid, share) {
  if (!(paid > 0) || !(share > 0)) return null;
  const v = (paid * share) / 100;
  const step = v < 100 ? 5 : 10;
  return Math.max(step, Math.round(v / step) * step);
}

/**
 * What your sales brought: { count, sold, paid, diff } in `currency` (each converted at its sale's date) – every copy
 * sold, of sold-out offers and of ones still for sale; `paid` counting only the sales with a price paid recorded (and
 * `diff` only those).
 * @param {any[]} offers @param {string} currency @param {(amount: number, from: string, to: string, date: string) => number} convert
 */
export function soldStats(offers, currency, convert) {
  let sold = 0;
  let paid = 0;
  let soldWithPaid = 0;
  let count = 0;
  for (const o of offers)
    for (const sale of salesOf(o)) {
      count++;
      const from = o.price?.currency || currency;
      const at = sale.at || "";
      const amount = parseAmount(sale.amount);
      const v = amount === null ? 0 : convert(amount, from, currency, at);
      sold += v;
      const p = parseAmount(sale.paid);
      if (p !== null) {
        paid += convert(p, from, currency, at);
        soldWithPaid += v;
      }
    }
  return { count, sold, paid, diff: soldWithPaid - paid };
}

/**
 * The offer with its items' names in a language: the game's from `gameNames`, the expansions' and upgrades' from
 * `itemNames` (keyed by the English short name the offer keeps, as a model's are: models/context.js itemNames).
 * @param {any} offer @param {Record<string, string>} gameNames @param {Record<string, string>} itemNames
 */
export function localNames(offer, gameNames, itemNames) {
  return {
    ...offer,
    items: (offer.items || []).map((/** @type {any} */ it) => ({
      ...it,
      name: (it.kind === "game" ? gameNames[it.name] : itemNames[it.name]) || it.name,
    })),
    inserts: (offer.inserts || []).map((/** @type {any} */ x) => ({
      ...x,
      fits: (x.fits || []).map((/** @type {string} */ n) => itemNames[n] || n),
    })),
  };
}

/** What an offer is called on the Sell pages: its game, or an expansion offer's expansion and its game. @param {any} offer */
export function offerName(offer) {
  const exp =
    offer?.type === "expansion" ? (offer.items || []).find((/** @type {any} */ x) => x.kind === "expansion")?.name : "";
  return exp ? (offer.game ? `${exp} – ${offer.game}` : exp) : offer?.game || "";
}

/**
 * What the offers list shows of an offer: sold out, or for sale (listed on n portals, `sold` copies of it already,
 * `left` still: null = unlimited). @param {any} offer
 */
export function offerState(offer) {
  const listed = Object.values(offer?.listings || {}).filter((l) => l?.url).length;
  const sold = salesOf(offer).length;
  const out = soldOut(offer);
  return { sold: out, listed, draft: !out && !listed && !sold, sales: sold, left: copiesLeft(offer) };
}

/**
 * Offers in the order the Sell page lists them: for sale first (newest first), then sold out (latest sale first).
 * @param {Record<string, any>} offers @param {"open" | "sold" | "all"} [which]
 */
export function offersList(offers, which = "all") {
  const all = Object.values(offers || {}).filter(Boolean);
  const open = all.filter((o) => !soldOut(o)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const sold = all
    .filter((o) => soldOut(o))
    .sort((a, b) => String(lastSale(b)?.at || "").localeCompare(String(lastSale(a)?.at || "")));
  return which === "open" ? open : which === "sold" ? sold : [...open, ...sold];
}
