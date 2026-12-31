// @ts-check
// Prices on the Games page: what you paid for games, expansions and upgrades, in your currencies.
// Converted with a converter from ./rates.js (NBP rate of the purchase date), or fixed rates from
// Settings (how many PLN one unit costs) when no rate is known.
import { extrasOf } from "./bgg.js";
import { countedExpansions, standalonesOf } from "./family.js";
import { shippingShare } from "../orders/data.js";
import { lookup } from "./lookup.js";
import { boughtTimes, costsOf, kindIn, leftOf, soldOf } from "./pieces.js";

export const CURRENCIES = ["PLN", "EUR", "USD"]; // the default set; Settings › Currencies picks yours
// rates on 2026-11-26 (rounded); editable in Settings
export const DEFAULT_RATES = { PLN: 1, EUR: 4.25, USD: 3.65 };

/** amount in `from` -> `to`. Unknown currencies count as PLN. */
export function convert(amount, from, to, rates = DEFAULT_RATES) {
  const r = { ...DEFAULT_RATES, ...rates };
  const a = Number(amount);
  if (!isFinite(a)) return 0;
  return (a * (r[String(from || "PLN").toUpperCase()] || 1)) / (r[String(to || "PLN").toUpperCase()] || 1);
}

export const priced = (paid) =>
  !!paid && paid.price !== null && paid.price !== undefined && paid.price !== "" && isFinite(Number(paid.price));

export function formatMoney(amount, currency) {
  const n = Math.round(Number(amount) * 100) / 100;
  return `${n.toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} ${currency}`;
}

/** conv: a converter from ./rates.js ((amount, from, to, date) -> { value, exact }), or plain rates (PLN per unit). */
const asConv = (conv) =>
  typeof conv === "function" ? conv : (a, f, t) => ({ value: convert(a, f, t, conv), exact: false });

/** What a purchase cost in a currency, with its share of its order's shipping when asked: { value, exact }. */
function valueOf(db, kind, id, paid, order, currency, c, shipping) {
  const r = c(effectivePrice(paid).total, paid.currency, currency, paid.date);
  const sh = shipping && shippingShare(db, kind, id, order || undefined);
  if (!sh) return r;
  const s = c(sh.amount, sh.currency, currency, sh.date);
  return { value: r.value + s.value, exact: r.exact && s.exact };
}

/**
 * What an item (or a bundle) cost each time it was bought: { total, left (what the pieces you still have cost), of (what
 * each recorded sale took), exact }, or null with no price. `sale`: one to work out as well, `without`: one not to count;
 * `more`: what else is part of its price ([{ at, value }]).
 */
export function spentOn(db, kind, it, currency, conv, { shipping = false, sale = null, without = "", more = [] } = {}) {
  const c = asConv(conv);
  let exact = true;
  const times = kind === "bundle" ? [{ at: "", n: 1, paid: it.paid, order: null }] : boughtTimes(db, it);
  if (!more.length && !times.some((t) => priced(t.paid))) return null;
  const buys = times.map(({ at, n, paid, order }) => {
    if (!priced(paid)) return { at, n, value: 0 };
    const v = valueOf(db, kind, it.id, paid, order, currency, c, shipping);
    exact = exact && v.exact;
    return { at, n, value: v.value };
  });
  const sales = Object.entries(it.sold || {})
    .filter(([id]) => id !== without)
    .map(([id, s]) => ({ id, at: String(s.at || ""), n: Number(s.n) || 1 }));
  const all = [...buys, ...more.map((x) => ({ n: 0, ...x }))];
  const { left, of } = costsOf(all, sale ? [...sales, sale] : sales);
  return { total: all.reduce((a, b) => a + b.value, 0), left, of, exact };
}

/**
 * What an item adds to a tab's total: all it cost, or – once some of it was sold – what the pieces counting there did
 * (`pieces`: { left, gone }; an item of BGG's is where BGG says: what you have of it while you own it).
 */
export function countedCost(db, kind, it, currency, c, { shipping = false, pieces = undefined } = {}) {
  const s = spentOn(db, kind, it, currency, c, { shipping });
  if (!s) return null;
  const { total, left, exact } = s;
  if (pieces) return { value: (pieces.left ? left : 0) + (pieces.gone ? total - left : 0), exact };
  // sold, and not bought again: BGG hasn't heard of the sale yet
  const some = !!it.sold && !!it.status?.own && left > 0.005;
  return { value: some ? left : total, exact };
}

/**
 * What a game cost with everything bought for it: the game, its expansions in your collection (any kept
 * status; an expansion of several games counts under one: family.js homeOf), your own expansions / upgrades, and the
 * games put under it with all of theirs, each converted with the rate of its purchase date. `opts.only`: just
 * these items (ids: what a sell offer has of it) – a bundle then counts only with the game itself. `opts.here`: which
 * games count (default: in your collection and passing `expansionFilter`). `opts.pieces`: how many of an entry of yours
 * count, { left, gone, n } (the others are in another tab: pieces.js piecesIn); default all.
 * { total, parts: [{ name, kind, amount, exact }], count, exact }
 */
export function gameCost(db, game, currency, conv, materials = null, expansionFilter = null, opts = {}) {
  if (!game) return { total: 0, parts: [], count: 0, exact: true };
  const c = asConv(conv);
  const parts = [];
  // materials = { currency, sleeves: products, filamentPerKg(game), insertGrams(game), insertPrice(game) } (Settings ›
  // Materials; insertPrice: a bought insert's { amount, currency, date })
  const mat = (amount, kind, name) => {
    if (!amount) return;
    const r = c(amount, materials.currency, currency, "");
    parts.push({ name, kind, amount: r.value, exact: r.exact });
  };
  // what it really cost (discount, VAT), converted with the rate of its purchase date; `opts.shipping`: with its share
  // of its order's
  const add = (it, kind, pieces) => {
    const as = kind === "game" || kind === "expansion" ? kindIn(db, it) : kind === "bundle" ? "bundle" : "extra";
    const r = countedCost(db, as, it, currency, c, { shipping: opts.shipping, pieces });
    if (r) parts.push({ name: it.name, kind, amount: r.value, exact: r.exact });
  };
  const want = (it) => !opts.only || opts.only.has(it.id);
  const here = opts.here || ((g) => !!g.inCollection && (!expansionFilter || expansionFilter(g)));
  if (want(game)) add(game, "game");
  // expansionFilter: only those in the same Games tab (each item counts in its own status's tab)
  const exps = countedExpansions(db, game.id, here).filter((e) => (!expansionFilter || expansionFilter(e)) && want(e));
  for (const e of exps) add(e, "expansion");
  for (const x of extrasOf(db, game.id).filter(want)) {
    const pieces = opts.pieces?.(x);
    if (!pieces || pieces.n) add(x, x.kind, pieces);
  }
  // bundles bought for this game (one price for the game and / or expansions and upgrades)
  if (want(game)) for (const b of bundlesOf(db, game.id)) add(b, "bundle");
  if (materials) {
    mat(
      sleevesCost([...(game.sleeves || []), ...exps.flatMap((e) => e.sleeves || [])], materials.sleeves),
      "sleeves",
      "Sleeves",
    );
    mat(filamentCost(materials.insertGrams?.(game), materials.filamentPerKg?.(game)), "insert", "Insert");
    const bought = materials.insertPrice?.(game);
    if (bought && Number(bought.amount) > 0) {
      const r = c(Number(bought.amount), bought.currency, currency, bought.date || "");
      parts.push({ name: "Insert", kind: "insert", amount: r.value, exact: r.exact });
    }
  }
  // standalone games put under this one: everything bought for each is part of this total
  if (!opts.under)
    for (const s of standalonesOf(db, game.id).filter(here))
      for (const p of gameCost(db, s, currency, c, materials, expansionFilter, { ...opts, here, under: true }).parts)
        parts.push(p.kind === "game" ? { ...p, kind: "standalone" } : p);
  return {
    total: parts.reduce((s, p) => s + p.amount, 0),
    parts,
    count: parts.length,
    exact: parts.every((p) => p.exact),
  };
}

/**
 * What a sale's things cost ({ ref: a bgg.json item's or your own entry's id, qty: how many, default all you still have }),
 * sold on `at` (default: today): of the purchases before it, less what the other sales took (pieces.js costsOf); a
 * bundle counts with the game it's listed under. `sale`: its id when it's recorded. In `currency`, at each purchase's
 * date; 0 with nothing priced.
 */
export function itemsCost(db, things, currency, conv, { sale = "", at = "9999" } = {}) {
  const c = asConv(conv);
  let sum = 0;
  for (const { ref, qty } of things) {
    const it = db.items[ref] || db.extras?.[ref];
    if (!it) continue;
    const more = bundlesOf(db, ref)
      .filter((b) => priced(b.paid))
      .map((b) => ({
        at: String(b.paid.date || ""),
        value: valueOf(db, "bundle", b.id, b.paid, null, currency, c).value,
      }));
    const n = qty ?? Math.max(1, leftOf(db, ref) || soldOf(it));
    const id = sale || "new";
    const s = spentOn(db, kindIn(db, it), it, currency, c, { more, without: sale, sale: { id, at: at || "9999", n } });
    sum += s?.of[id] || 0;
  }
  return sum;
}

/**
 * Tiles for a list of games: the most expensive (with everything), the average and the total. Unpriced games
 * are left out of the average. opts.expansionFilter: which expansions count with their game; opts.loose:
 * things counted on their own (their game is in another tab) – in the total, not in the average / top: { it, pieces:
 * of your own entry } each.
 */
export function costStats(db, games, currency, conv, materials = null, opts = {}) {
  const costs = games
    .filter(Boolean)
    .map((g) => ({ g, ...gameCost(db, g, currency, conv, materials, opts.expansionFilter, opts) }))
    .filter((c) => c.count);
  const c = asConv(conv);
  const loose = (opts.loose || [])
    .map(({ it, pieces }) => countedCost(db, kindIn(db, it), it, currency, c, { shipping: opts.shipping, pieces }))
    .filter(Boolean)
    .map((r) => r.value);
  const gamesTotal = costs.reduce((s, x) => s + x.total, 0);
  const top = costs.reduce((best, x) => (!best || x.total > best.total ? x : best), null);
  return {
    total: gamesTotal + loose.reduce((s, v) => s + v, 0),
    average: costs.length ? gamesTotal / costs.length : 0,
    priced: costs.length,
    loose: loose.length,
    top: top ? { game: top.g, total: top.total } : null,
  };
}

/* ---------- what a purchase really cost: discount and shipping ---------- */

/**
 * paid = { price, currency, date, url, discount: { value, kind: "amount" | "%" }, orderDiscount, shipping }
 * orderDiscount: its share of its order's discount (a copy: orders/data.js syncPaid works it out).
 * The price is what you paid for it, tax included (a shop that adds tax on top: add it to the price).
 * -> { total, price, discount, shipping, extras: bool } in the price's currency; the discount comes off the price.
 */
export function effectivePrice(paid) {
  const num = (v) => (v === null || v === undefined || v === "" || !isFinite(Number(v)) ? 0 : Number(v));
  const price = num(paid?.price);
  const d = paid?.discount;
  const own = Math.max(0, d?.kind === "%" ? (price * num(d.value)) / 100 : num(d?.value));
  const discount = Math.min(price, own + Math.max(0, num(paid?.orderDiscount)));
  const shipping = Math.max(0, num(paid?.shipping));
  const total = Math.round((price - discount + shipping) * 100) / 100;
  return { total, price, discount, shipping, extras: !!(discount || shipping) };
}

/** Prices saved with the old "VAT added on top" setting: fold the VAT into price and shipping. Returns true when changed. */
export function foldVat(paid) {
  if (!paid || paid.vat === undefined) return false;
  const rate = paid.vat === "incl" || paid.vat === null ? 0 : Number(paid.vat) || 0;
  if (rate && priced(paid)) paid.price = Math.round(Number(paid.price) * (100 + rate)) / 100;
  if (rate && paid.vatShipping !== false && Number(paid.shipping))
    paid.shipping = Math.round(Number(paid.shipping) * (100 + rate)) / 100;
  delete paid.vat;
  delete paid.vatShipping;
  return true;
}

/* ---------- materials: sleeves and the insert's filament (Settings › Materials, in your main currency) ---------- */

// Sloyca, 100 per pack, 70 microns thick; the user's prices (26 Nov 2026)
export const DEFAULT_SLEEVES = [
  ["Mini American", "41x63", 8.45],
  ["Mini European", "44x68", 7.94],
  ["Mini Special", "51x76", 8.52],
  ["Standard American", "56x87", 9.35],
  ["Wyrmspan", "57x57", 9.35],
  ["Universal", "58x88", 10.9],
  ["Standard CCG", "63.5x88", 8.95],
  ["Standard CCG Max", "66x91", 9.95],
  ["Square", "70x70", 8.95],
  ["Magnum Silver", "70x110", 11.29],
  ["Tarot", "70x120", 11.44],
  ["Square Big", "80x80", 8.95],
  ["Magnum Gold", "80x120", 11.35],
  ["Talisman", "103x128", 13.99],
  ["Kings", "101.5x153", 15.05],
].map(([name, size, packPrice]) => ({
  id: `sloyca-${size}`,
  brand: "Sloyca",
  name,
  size,
  microns: 70,
  perPack: 100,
  packPrice,
}));

/** A sleeve product as one line: brand, name, size (mm) and thickness ("Sloyca Standard CCG 63.5x88 · 70 µm"). */
export const sleeveLabel = (p) =>
  p
    ? `${p.brand ? `${p.brand} ` : ""}${p.name ? `${p.name} ` : ""}${p.size || ""}${Number(p.microns) > 0 ? ` · ${p.microns} µm` : ""}`.trim()
    : "?";

/** Sleeves for a game: [{ productId, count }] -> what they cost (the share of packs used). */
export function sleevesCost(rows, products) {
  let total = 0;
  for (const r of rows || []) {
    const p = (products || []).find((x) => x.id === r.productId);
    const per = Number(p?.perPack) || 0;
    if (p && per && Number(r.count) > 0) total += (Number(r.count) / per) * (Number(p.packPrice) || 0);
  }
  return Math.round(total * 100) / 100;
}

/** The insert's filament: grams × price per kg. */
export const filamentCost = (grams, perKg) =>
  Number(grams) > 0 && Number(perKg) > 0 ? Math.round(((Number(grams) * Number(perKg)) / 1000) * 100) / 100 : 0;

/* ---------- bundles: one price for several items (a pledge, a big box deal) ---------- */
// db.bundles[id] = { id, baseId (the game it's listed and counted with), name, items: [{ kind: "bgg" | "extra", id }], paid }

export const bundlesOf = (db, gameId) => Object.values(db.bundles || {}).filter((b) => b.baseId === gameId);

/** The bundle an item belongs to (its price covers the item), or null. */
export function bundleOfItem(db, kind, id) {
  const ix = lookup(db);
  if (ix) return ix.bundleByItem.get(`${kind}:${id}`) || null;
  return (
    Object.values(db.bundles || {}).find((b) => (b.items || []).some((m) => m.kind === kind && m.id === id)) || null
  );
}

/* ---------- orders: what was bought together, and its shipping ---------- */
