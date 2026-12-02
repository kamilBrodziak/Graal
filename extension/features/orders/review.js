// @ts-check
// An order in the order editor (features/orders/components): a Session (capture/session.js) built from a shop's page
// (the capture panel), from a saved order (the Orders page: read, ✎ edit) or a new one, and the small answers the
// editor's components need about it – a line's amount, its shipping share, ways to make the total add up. Pure (no
// DOM, no app): the components word it.
import { Session } from "./capture/session.js";
import { priced, effectivePrice } from "../games/costs.js";

const r2 = (x) => Math.round(Number(x || 0) * 100) / 100;

/**
 * A saved order as a page reading: its items with what they cost (tax included; each `preset` to what it is), its
 * shipping and total. -> { reading, url, name }
 * @param {any} db bgg.json (with orders) @param {any} o the order @param {string} [currency] when the order has none
 */
export function readingOfOrder(db, o, currency = "PLN") {
  const pick = (m) => (m.kind === "bundle" ? db.bundles : m.kind === "extra" ? db.extras : db.items)?.[m.id];
  const cur = o.currency || currency;
  const items = (o.items || []).map((m) => {
    const it = pick(m);
    const p = it?.paid || {};
    const qty = Number(p.qty) || 1;
    const has = priced(p);
    const total = has ? effectivePrice(p).total : 0;
    return {
      name: it?.name || "",
      qty,
      price: r2(total / qty),
      tax: 0,
      currency: cur,
      ...(has ? {} : { unpriced: true }),
      ...(p.variant ? { variant: p.variant } : {}),
      ...(it ? { preset: `${m.kind}:${m.id}` } : { removed: true }),
    };
  });
  const summary = {
    shipping: { amount: Number(o.shipping) || 0 },
    ...(o.total != null ? { total: { amount: Number(o.total) } } : {}),
  };
  return {
    reading: { items, summary, date: o.date || "", currency: cur, site: null, trace: null },
    url: o.url || "",
    name: o.name || "",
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
 * @param {import("./capture/catalog.js").Catalog} cat @param {{ reading: any, url: string, name: string }} from
 */
export function appSession(cat, { reading, url, name }) {
  const s = new Session({ cat, order: reading, href: url });
  s.known = [];
  s.o.name = name;
  for (const l of s.lines) {
    l.known = false;
    if (l.preset) Object.assign(l, { choice: l.preset, keep: true, replace: true, fromOrder: true });
  }
  return s;
}

/** A kept line's amount: its price less its share of the order's discount (after `s.totals()`), or null. */
export const amountOf = (l) => (l.alloc ? r2(l.alloc.price - l.alloc.discount) : null);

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
 * A line's "Saves as" choices: its matches, the game's expansions and upgrades, your bundles of the game, then
 * search / new… / skip. -> [{ value, item?, group?, kind? }] (`group`: a heading, the game; the component words the rest)
 * @param {import("./capture/catalog.js").Catalog} cat
 */
export function choicesOf(cat, l) {
  const shown = new Set();
  /** @type {any[]} */
  const out = [];
  const add = (value, extra = {}) => {
    if (shown.has(value)) return;
    shown.add(value);
    out.push({ value, ...extra });
  };
  const item = (k) => cat.itemOf(k);
  if (/^(bgg|extra|bundle):/.test(l.choice)) add(l.choice, { item: item(l.choice) });
  for (const m of l.match?.matches || []) add(`${m.kind}:${m.id}`, { item: item(`${m.kind}:${m.id}`) });
  if (l.picked) add(`${l.picked.kind}:${l.picked.id}`, { item: item(`${l.picked.kind}:${l.picked.id}`) });
  const baseId = l.match?.baseGuess?.id || l.baseId;
  for (const b of cat.bundles)
    if (b.baseId && b.baseId === baseId) add(`bundle:${b.id}`, { item: item(`bundle:${b.id}`) });
  const family = baseId ? cat.familyOf(baseId).filter((f) => !shown.has(`${f.kind}:${f.id}`)) : [];
  if (family.length) {
    out.push({ value: "", group: cat.byId.get(baseId)?.name || "" });
    for (const f of family) add(`${f.kind}:${f.id}`, { item: item(`${f.kind}:${f.id}`) });
  }
  for (const k of ["search", "new:upgrade", "new:expansion", "new:bundle", "new:universal", "skip"])
    add(k, { kind: k });
  return out.filter((o) => o.group !== undefined || o.kind || o.item);
}

/** What a line saves as, as data the component words: skip / new (its type, name, game) / an item. */
export function targetInfo(cat, l) {
  if (!l.keep || l.choice === "skip") return { skip: true };
  if (l.choice.startsWith("new:"))
    return {
      fresh: l.choice.slice(4),
      name: (l.newName || "").trim(),
      game: l.choice === "new:universal" ? "" : cat.byId.get(l.baseId)?.name || "",
    };
  const found = cat.itemOf(l.choice);
  if (!found) return { missing: true };
  const { kind, it } = found;
  const type = kind === "bundle" ? "bundle" : kind === "extra" ? (it.baseId === null ? "universal" : it.kind) : it.type;
  const game = kind === "bgg" ? "" : cat.byId.get(cat.gameOf(kind, it.id))?.name || "";
  return { kind, id: it.id, name: it.name, type, game };
}

/**
 * What's wrong with a line before it can be saved, as data: [{ kind: "game" | "name" | "twin" | "price", n? }]
 * ("twin": the same item as line n; "price": a saved item with no price yet).
 */
export function issuesOfLine(l, lines) {
  if (!l.keep) return [];
  const out = [];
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
export const lineStatus = (l, lines) =>
  !l.keep ? "skip" : issuesOfLine(l, lines).length ? "attention" : l.choice.startsWith("new:") ? "new" : "matched";
