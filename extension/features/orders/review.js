// @ts-check
// An order in the order editor (features/orders/components): a Session (capture/session.js) built from a shop's page
// (the capture panel), from a saved order (the Orders page: read, ✎ edit) or a new one, and the small answers the
// editor's components need about it – a line's amount, its shipping share, ways to make the total add up. Pure (no
// DOM, no app): the components word it.
import { Session } from "./capture/session.js";
import { splitChoice, isBundle } from "./capture/catalog.js";
import { searchByName } from "../../core/search.js";
import { priced } from "../games/costs.js";
import { paidIn } from "./data.js";

const r2 = (x) => Math.round(Number(x || 0) * 100) / 100;

/**
 * A saved order as a page reading: its items with their full prices (tax included; each `preset` to what it is), its
 * discount, shipping and total. -> { reading, url, name, … }
 * @param {any} db bgg.json (with orders) @param {any} o the order @param {string} [currency] when the order has none
 */
export function readingOfOrder(db, o, currency = "PLN") {
  const pick = (m) => (m.kind === "bundle" ? db.bundles : m.kind === "extra" ? db.extras : db.items)?.[m.id];
  const cur = o.currency || currency;
  const items = (o.items || []).map((m) => {
    const it = pick(m);
    const p = paidIn(o, m, it) || {};
    const qty = Number(p.qty) || 1;
    const has = priced(p);
    return {
      name: it?.name || "",
      qty,
      price: has ? r2(Number(p.price) / qty) : 0,
      tax: 0,
      currency: cur,
      // paid in another currency than the order's (mixed currencies)
      ...(has && p.currency && p.currency !== cur ? { ownCurrency: p.currency } : {}),
      ...(p.discount ? { ownDiscount: { ...p.discount } } : {}),
      ...(has ? {} : { unpriced: true }),
      ...(p.variant ? { variant: p.variant } : {}),
      ...(it ? { preset: `${m.kind}:${m.id}` } : { removed: true }),
    };
  });
  const summary = {
    shipping: { amount: Number(o.shipping) || 0 },
    ...(o.discount ? { discount: { amount: Number(o.discount) } } : {}),
    ...(o.total != null ? { total: { amount: Number(o.total) } } : {}),
  };
  return {
    reading: { items, summary, date: o.date || "", currency: cur, site: null, trace: null },
    url: o.url || "",
    name: o.name || "",
    shipCur: o.shippingCurrency || "",
    discCur: o.discountCurrency || "",
    unfinished: !!o.unfinished,
    unfinishedNote: o.unfinishedNote || "",
  };
}

/**
 * A new order typed in the app: empty, or with one item ("+ add to an order…" on the Games page; add: "kind:id").
 * @param {any} index the catalog's index (purchases.js gamesIndex) @param {string} add @param {string} currency
 */
export function readingWithItem(index, add, currency) {
  const at = add ? add.indexOf(":") : -1;
  const [kind, id] = at > 0 ? [add.slice(0, at), add.slice(at + 1)] : ["", ""];
  const list = kind === "bgg" ? index.items : kind === "bundle" ? index.bundles : kind === "extra" ? index.extras : [];
  const it = (list || []).find((x) => x.id === id);
  const items = it ? [{ name: it.name, qty: 1, price: 0, tax: 0, preset: `${kind}:${id}` }] : [];
  return {
    reading: { items, summary: {}, date: "", currency, site: null, trace: null },
    url: "",
    name: "",
  };
}

/**
 * The Session of an order in the app (saved, new or read from pasted text): its lines are what they were saved as
 * (no "saved before" guessing), each keeping its price.
 * @param {import("./capture/catalog.js").Catalog} cat @param {{ reading: any, url: string, name: string, shipCur?: string,
 *   discCur?: string, unfinished?: boolean, unfinishedNote?: string }} from
 */
export function appSession(
  cat,
  { reading, url, name, shipCur = "", discCur = "", unfinished = false, unfinishedNote = "" },
) {
  const s = new Session({ cat, order: reading, href: url });
  s.known = [];
  Object.assign(s.o, { name, unfinished, unfinishedNote });
  for (const l of s.lines) {
    l.known = false;
    if (l.preset) Object.assign(l, { choice: l.preset, keep: true, replace: true, fromOrder: true });
    if (l.ownCurrency) l.cur = l.ownCurrency;
    // one of your bundles: what it holds, editable (saved as its items)
    if (isBundle(l)) cat.contentsOf(l);
  }
  // an order with something paid in another currency opens with mixed currencies on
  if (shipCur || discCur || s.lines.some((l) => l.cur)) {
    s.mixed = true;
    Object.assign(s.o, { shipCur, discCur });
  }
  return s;
}

/** What's off a kept line's price: its own discount and its share of the order's (after `s.totals()`). */
export const offOf = (l) => (l.alloc ? r2((l.alloc.off || 0) + l.alloc.discount) : 0);
/** A kept line's amount: its price less what's off it, or null. */
export const amountOf = (l) => (l.alloc ? r2(l.alloc.price - offOf(l)) : null);

/** Each kept line's share of the shipping (split equally, as the Games page counts it). */
export const shipShare = (t) => (t.kept && t.ship ? r2(t.ship / t.kept) : 0);

/**
 * What would make a total that doesn't add up match: tax on shipping (Gamefound shows it net), the difference as the
 * order's discount, a line with no price. -> [{ kind: "shipTax" } | { kind: "discount", amount } | { kind: "noPrice", line }]
 * @param {Session} s
 */
export function fixesOf(s) {
  const t = s.totals();
  if (t.expected == null || t.ok) return [];
  const out = [];
  if (!s.o.shipTax && Number(s.o.shipping)) {
    s.o.shipTax = true;
    const withTax = s.totals();
    s.o.shipTax = false;
    s.totals();
    if (withTax.ok) out.push({ kind: "shipTax" });
  }
  const diff = r2(t.counted - t.expected);
  if (diff > 0) out.push({ kind: "discount", amount: diff });
  const line = s.lines.findIndex((l) => l.keep && !Number(l.price));
  if (line >= 0) out.push({ kind: "noPrice", line });
  return out;
}

/** Applies one of fixesOf's fixes (noPrice: nothing to change, the editor opens the line). @param {Session} s */
export function applyFix(s, fix) {
  if (fix.kind === "shipTax") s.o.shipTax = true;
  if (fix.kind === "discount") {
    // the discount is typed net when tax is added on top (session.js discGross)
    const factor = s.o.shipTax && s.tt ? 1 + s.tt.rate : 1;
    s.o.discount = r2((Number(s.o.discount) || 0) + fix.amount / factor);
  }
}

/** The kinds an extra line (⑂) can be: its variant, or its name in one of your languages. */
export const extraKinds = (langs) => ["variant", ...(langs || []).map((lg) => `name:${lg.id}`)];

/** ⑂: a new extra line on a line or a bundle's product, of the first kind it doesn't have yet. */
export function addExtra(x, langs) {
  const used = new Set((x.extras || []).map((e) => e.kind));
  (x.extras ||= []).push({ kind: extraKinds(langs).find((k) => !used.has(k)) || "variant", text: "" });
}

/**
 * "Saves as" search: your games, expansions and upgrades whose names (or their game's) have every typed word,
 * grouped by game – at most `max` games (the context one first: the line's, the bundle's), each with what of its
 * family matched (all of it when the game itself did). Your universal upgrades come last. Nothing until you type.
 * -> [{ game, name, canPick (the game itself is yours to pick), hit, rows: [{ value, name, type }] }]
 * @param {import("./capture/catalog.js").Catalog} cat
 */
export function pickerResults(cat, query, ctx = "", max = 3) {
  if (!String(query || "").trim()) return [];
  const gameName = (id) => cat.byId.get(id)?.name || "";
  const pool = [
    ...cat.pool.map((it) => {
      const game = it.type === "expansion" ? cat.gameOf("bgg", it.id) : it.id;
      return {
        value: `bgg:${it.id}`,
        game,
        type: it.type === "expansion" ? "expansion" : "game",
        name: it.name,
        names: { ...(it.names || {}), ...(it.myNames || {}), _game: it.type === "expansion" ? gameName(game) : "" },
      };
    }),
    ...cat.extras.map((x) => ({
      value: `extra:${x.id}`,
      game: x.baseId || "",
      type: x.baseId ? x.kind || "upgrade" : "universal",
      name: x.name,
      names: { ...(x.names || {}), _game: gameName(x.baseId) },
    })),
  ];
  /** @type {Map<string, { game: string, hit: boolean, rows: any[] }>} */
  const groups = new Map();
  const groupOf = (g) => groups.get(g) || groups.set(g, { game: g, hit: false, rows: [] }).get(g);
  for (const m of searchByName(pool, query, { limit: 80 })) {
    if (m.type === "game") groupOf(m.game).hit = true;
    else groupOf(m.game).rows.push(m);
  }
  const short = (name, game) => {
    const g = gameName(game);
    return g && name.startsWith(g) ? name.slice(g.length).replace(/^\s*[:\-–—]\s*/, "") || name : name;
  };
  const games = [...groups.values()]
    .filter((g) => g.game)
    .sort((a, b) => Number(b.game === ctx) - Number(a.game === ctx))
    .slice(0, max)
    .map((g) => ({
      game: g.game,
      name: gameName(g.game),
      canPick: !!cat.byId.get(g.game)?.inCollection,
      // the game itself matched what you typed (not only its family)
      hit: g.hit,
      rows: (g.rows.length
        ? g.rows
        : cat.familyOf(g.game).map((f) => ({ value: `${f.kind}:${f.id}`, name: f.name, type: f.type }))
      )
        .slice(0, 8)
        .map((r) => ({ value: r.value, name: short(r.name, g.game), type: r.type })),
    }));
  const universal = groups.get("");
  return universal
    ? [
        ...games,
        {
          game: "",
          name: "",
          canPick: false,
          hit: false,
          rows: universal.rows.slice(0, 4).map((r) => ({ value: r.value, name: r.name, type: r.type })),
        },
      ]
    : games;
}

/**
 * "Saves as" picked: one of your items, or a new expansion / upgrade of `game` (the search's "＋ New expansion of
 * …"). Without a game, a new one after one of your items is for that item's game.
 * @param {import("./capture/catalog.js").Catalog} cat
 */
export function chooseAs(cat, l, value, game = undefined) {
  const was = /^(bgg|extra|bundle):/.test(l.choice) ? cat.gameOf(...splitChoice(l.choice)) : "";
  if (game !== undefined) l.baseId = game;
  else if (was && value.startsWith("new:") && value !== "new:universal") l.baseId = was;
  l.choice = value;
  l.keep = value !== "skip";
  l.userSkipped = !l.keep;
}

/** What a line saves as, as data the component words: skip / new (its type, name, game) / an item. */
export function targetInfo(cat, l) {
  if (!l.keep || l.choice === "skip") return { skip: true };
  // a line added by hand before you choose what it is
  if (l.choice === "search") return { choose: true };
  if (l.choice.startsWith("new:"))
    return {
      fresh: l.choice.slice(4),
      name: (l.newName || "").trim(),
      game:
        l.choice === "new:universal"
          ? ""
          : cat.byId.get(l.choice === "new:bundle" ? cat.bundleGame(l) : l.baseId)?.name || "",
    };
  const found = cat.itemOf(l.choice);
  if (!found) return { missing: true };
  const { kind, it } = found;
  const type = kind === "bundle" ? "bundle" : kind === "extra" ? (it.baseId === null ? "universal" : it.kind) : it.type;
  const game = kind === "bgg" ? "" : cat.byId.get(cat.gameOf(kind, it.id))?.name || "";
  return { kind, id: it.id, name: it.name, type, game };
}

/** What's wrong with a bundle's item: [{ kind: "item" | "name" }] (nothing chosen yet, a new one without a name). */
export function issuesOfRow(r) {
  if (r.choice === "search") return [{ kind: "item" }];
  if (r.choice.startsWith("new:") && !String(r.name || "").trim()) return [{ kind: "name" }];
  return [];
}

/**
 * What's wrong with a line before it can be saved, as data: [{ kind: "item" | "game" | "name" | "twin" | "price" |
 * "bundleName" | "bundleItems" | "bundleItem" | "bundleGame", n? }] ("item": nothing chosen yet; "twin": the same
 * item as line n; "price": a saved item with no price yet; a bundle: no name, no items, an item to fix, no game).
 * @param {import("./capture/catalog.js").Catalog} [cat]
 */
export function issuesOfLine(l, lines, cat = undefined) {
  if (!l.keep) return [];
  const out = [];
  if (isBundle(l)) {
    // made here when its editor hasn't been open yet: a closed line says the same as an open one
    const rows = cat ? cat.contentsOf(l) : l.contents || [];
    if (l.choice === "new:bundle" && !String(l.newName || "").trim()) out.push({ kind: "bundleName" });
    if (!rows.length) out.push({ kind: "bundleItems" });
    else if (rows.some((r) => issuesOfRow(r).length)) out.push({ kind: "bundleItem" });
    else if (cat && !cat.bundleGame(l)) out.push({ kind: "bundleGame" });
    if (l.unpriced && !Number(l.price)) out.push({ kind: "price" });
    return out;
  }
  if (l.choice === "search") out.push({ kind: "item" });
  if (l.choice.startsWith("new:")) {
    if (l.choice !== "new:universal" && !l.baseId) out.push({ kind: "game" });
    if (!String(l.newName || "").trim()) out.push({ kind: "name" });
  }
  const twin = /^(bgg|extra|bundle):/.test(l.choice)
    ? lines.findIndex((x) => x !== l && x.keep && x.choice === l.choice)
    : -1;
  if (twin >= 0) out.push({ kind: "twin", n: twin + 1 });
  if (l.unpriced && !Number(l.price)) out.push({ kind: "price" });
  return out;
}

/** skip / attention (something to fix) / new / matched */
export const lineStatus = (l, lines, cat = undefined) =>
  !l.keep ? "skip" : issuesOfLine(l, lines, cat).length ? "attention" : l.choice.startsWith("new:") ? "new" : "matched";
