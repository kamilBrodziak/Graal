// Orders page · what its components share: the view kept while the app is open (tab, search, date and shop filters,
// sorting, the currency of the totals, open orders, the orders being edited and a new one) and what acts on the
// orders – the order editor in place (read, ✎ edit, + New order, text pasted from a PDF), saving it (applyPurchase,
// as the capture panel does), Move to…, merging, deleting. Figures run on the raw data and read `dataVersion`.
import { state, saveBgg, priceConverter, ensureRates } from "../../app/state.js";
import { dataVersion, bumpData } from "../../app/reactive-state.js";
import { reactive, toRaw } from "../../core/vendor/reactivity.js";
import { BASE, setLanguages } from "../../core/lang.js";
import { priced, effectivePrice } from "../games/costs.js";
import { orderProblems } from "../games/problems.js";
import { gamesIndex, applyPurchase } from "./purchases.js";
import { ordersOf, orderKey, addToOrder, newOrder, itemOf, syncPaid } from "./data.js";
import { Catalog } from "./capture/catalog.js";
import { readOrder, rulesFor, textSnapshot } from "./reader/index.js";
import { appSession, readingOfOrder, readingWithItem } from "./review.js";
import { makeEditor } from "./editor.js";
import { busy } from "../../core/async.js";
import { norm } from "../../core/search.js";

/** bgg.json's data, raw (for pure modules); a render that reads it re-renders after any change (dataVersion). */
export const raw = () => (dataVersion.value, state.bgg);

export const view = reactive({
  tab: "all",
  q: "",
  /** the Date column's filter: all | a year | '12m' | 'range' (from–to) */
  period: "all",
  from: "",
  to: "",
  /** the Shop column's filter: the shops ticked */
  shops: [],
  sort: "date",
  desc: true,
  menu: null,
  currency: "",
  /** open orders (ids) */
  open: new Set(),
  /** orders being edited: id -> the order editor (./editor.js) */
  edit: {},
  /** + New order: its editor, and the "Paste text (PDF)…" box */
  fresh: null,
  paste: false,
  pasteText: "",
  /** an order whose × or Merge into… waits for your yes: { kind: 'delete' | 'merge', id, to? } */
  confirm: null,
});

/* ---------- reading the orders ---------- */

const itemsOf = (o) => (o.items || []).map((m) => ({ m, it: itemOf(raw(), m.kind, m.id) }));
/** An amount paid in `from` in the order's currency (an item or the shipping paid in another: mixed currencies). */
const inOrderCur = (amount, from, o) =>
  from && from !== (o.currency || "PLN")
    ? priceConverter()(amount, from, o.currency || "PLN", o.date).value
    : Number(amount) || 0;
/** What the order's items cost (priced ones), in its currency. */
export const productsOf = (o) =>
  Math.round(
    itemsOf(o).reduce(
      (a, x) => a + (priced(x.it?.paid) ? inOrderCur(effectivePrice(x.it.paid).total, x.it.paid.currency, o) : 0),
      0,
    ) * 100,
  ) / 100;
/** The order's shipping in its currency. */
export const shippingOf = (o) => Math.round(inOrderCur(o.shipping, o.shippingCurrency, o) * 100) / 100;
export const paidOf = (o) => Math.round((productsOf(o) + shippingOf(o)) * 100) / 100;
export const shopOf = (o) => o.shop || o.name || "";
export const problemsOf = (o) => orderProblems(raw(), o);
export const namesOf = (o) => itemsOf(o).map((x) => x.it?.name || "?");
/** Every name of the order's items, for the search: BGG's, your own (Polish…), games.json's. */
const allNamesOf = (o) =>
  itemsOf(o).flatMap(({ it }) =>
    it
      ? [
          it.name,
          ...Object.values(it.names || {}),
          ...Object.values(it.myNames || {}),
          ...Object.values(state.games?.[it.name]?.names || {}),
        ]
      : [],
  );

/** An amount in the "Totals in" currency (NBP rate of the order's date, or Settings' rates). */
export function inCurrency(amount, o) {
  return priceConverter()(amount, o.currency || "PLN", view.currency || "PLN", o.date).value;
}

/** Every typed word somewhere in the texts (any case, accents or not: "zamki" finds "Zamki"). */
const hasWords = (texts, words) => {
  const t = norm(texts.filter(Boolean).join(" | "));
  return words.every((w) => t.includes(w));
};

const thisYear = () => new Date().getFullYear();
/** The Date filter as [from, to] (ISO days), or null for all time. */
export function periodRange() {
  const p = view.period;
  if (p === "all") return null;
  if (p === "12m") {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    return [d.toISOString().slice(0, 10), "9999"];
  }
  if (p === "range") return [view.from || "0000", view.to || "9999"];
  return [`${p}-01-01`, `${p}-12-31`];
}
export const periods = () => ["all", String(thisYear()), String(thisYear() - 1), "12m", "range"];

/** The orders after the date, shop and search filters (the tabs and the tiles count these). */
export function filtered() {
  const words = norm(view.q).split(" ").filter(Boolean);
  const range = periodRange();
  return ordersOf(raw()).filter(
    (o) =>
      (!range || (o.date && o.date >= range[0] && o.date <= range[1])) &&
      (!view.shops.length || view.shops.includes(shopOf(o))) &&
      (!words.length || hasWords([o.shop, o.name, o.url, ...allNamesOf(o)], words)),
  );
}

const SORTS = {
  date: (o) => o.date || "",
  shop: (o) => shopOf(o).toLowerCase(),
  products: (o) => inCurrency(productsOf(o), o),
  shipping: (o) => inCurrency(shippingOf(o), o),
  paid: (o) => inCurrency(paidOf(o), o),
};
/** The shown orders (the tab's), sorted by the column you picked; then the newest first. */
export function shown() {
  const all = filtered();
  const list = view.tab === "problems" ? all.filter((o) => (o.items || []).length && problemsOf(o).length) : all;
  const f = SORTS[view.sort] || SORTS.date;
  const dir = view.desc ? -1 : 1;
  return list
    .map((o) => ({ o, k: f(o) }))
    .sort(
      (a, b) =>
        (a.k < b.k ? -dir : a.k > b.k ? dir : 0) || String(b.o.date || "").localeCompare(String(a.o.date || "")),
    )
    .map((x) => x.o);
}

/** Everything saved with an order link, by link (↻ Recheck). */
export function savedByLink() {
  const db = state.bgg;
  const out = new Map();
  const add = (kind, it) => {
    if (!it.paid?.url) return;
    const k = orderKey(it.paid.url);
    if (!out.has(k)) out.set(k, { url: it.paid.url, saved: [] });
    out.get(k).saved.push({
      kind,
      id: it.id,
      name: it.name,
      names: { ...(it.names || {}), ...(it.myNames || {}) },
      price: it.paid.price,
      currency: it.paid.currency,
      date: it.paid.date || "",
      item: it,
    });
  };
  for (const it of Object.values(db.items)) add("bgg", it);
  for (const x of Object.values(db.extras || {})) add("extra", x);
  for (const b of Object.values(db.bundles || {})) add("bundle", b);
  return [...out.values()];
}

/** Fetch the rates the shown orders' dates need (the "Totals in" conversions), once; re-render after. */
export async function loadRates() {
  const dates = ordersOf(state.bgg)
    .map((o) => o.date)
    .filter(Boolean);
  if (await ensureRates(dates).catch(() => 0)) bumpData();
}

/* ---------- the order editor ---------- */

let catAt = -1;
let cat = null;
/** Your collection as the order editor matches against it (the capture panel's catalog), per data version. */
function catalog() {
  if (cat && catAt === dataVersion.value) return cat;
  const langs = setLanguages(state.settings.languages).filter((l) => l.id !== BASE);
  cat = new Catalog(gamesIndex(state.bgg, state.settings, langs));
  catAt = dataVersion.value;
  return cat;
}

/** The Games page with this item scrolled into view and its row open. */
export const showItem = (choice) => (location.hash = `#/games?show=${encodeURIComponent(choice)}`);

const readers = new Map();
/** An order read (open, not edited): its receipt's editor, made again after any change to the data. */
export function readerOf(o) {
  const v = dataVersion.value;
  const hit = readers.get(o.id);
  if (hit && hit.v === v) return hit.ed;
  const ed = makeEditor({
    session: appSession(catalog(), readingOfOrder(state.bgg, toRaw(o), state.settings.currency)),
    mode: "read",
    where: "app",
    shop: shopOf(o),
    orderId: o.id,
    hooks: { showItem },
  });
  readers.set(o.id, { v, ed });
  return ed;
}

/** The hooks of an editor in the app: + Add a line (search your collection), save, cancel, Move to…, show an item. */
function appHooks(get, { orderId = "", onCancel }) {
  return {
    addLine: () => get().s.addLine(),
    save: () => saveEditor(get()),
    cancel: onCancel,
    showItem,
    ...(orderId ? { moveTargets: () => moveTargets(orderId) } : {}),
  };
}

/** ✎: the order, editable in place. */
export function startEdit(o) {
  const id = o.id;
  let ed = null;
  ed = makeEditor({
    session: appSession(catalog(), readingOfOrder(state.bgg, toRaw(o), state.settings.currency)),
    mode: "edit",
    where: "app",
    shop: shopOf(o),
    orderId: id,
    hooks: appHooks(() => ed, { orderId: id, onCancel: () => delete view.edit[id] }),
  });
  view.edit[id] = ed;
  view.open.add(id);
}

/** + New order (with one item: the Games page's "+ add to an order…"). */
export function startNew(add = "") {
  const c = catalog();
  let ed = null;
  ed = makeEditor({
    session: appSession(c, readingWithItem(c.index, add, state.settings.currency || "PLN")),
    where: "app",
    hooks: appHooks(() => ed, { onCancel: () => ((view.fresh = null), (view.paste = false)) }),
  });
  for (const l of ed.s.lines) ed.open.add(toRaw(l));
  view.fresh = ed;
}

/** "Paste text (PDF)…": the order reader fills the new order's lines, shipping, total and date from the text. */
export async function readPasted(text) {
  const { orderRules } = globalThis.chrome?.storage?.local ? await chrome.storage.local.get("orderRules") : {};
  const R = rulesFor("", orderRules || state.orderRules || null);
  const reading = readOrder(textSnapshot(text, R), { rules: R });
  const keep = view.fresh ? { url: view.fresh.s.o.url, name: view.fresh.s.o.name } : { url: "", name: "" };
  let ed = null;
  ed = makeEditor({
    session: appSession(catalog(), { reading, ...keep }),
    where: "app",
    hooks: appHooks(() => ed, { onCancel: () => ((view.fresh = null), (view.paste = false)) }),
  });
  view.fresh = ed;
  view.paste = false;
}

/** The orders a line can move to (Move to…): the same shop first, then by date. */
export function moveTargets(orderId) {
  const o = state.bgg.orders?.[orderId];
  return otherOrders(o).map((x) => ({ id: x.id, label: orderLabel(x) }));
}

export const orderLabel = (o) => `${o.date || "—"} · ${shopOf(o) || "?"} (${(o.items || []).length})`;
export const otherOrders = (o) =>
  ordersOf(state.bgg)
    .filter((x) => x !== toRaw(o))
    .sort(
      (a, b) =>
        Number(b.shop === o?.shop) - Number(a.shop === o?.shop) || String(b.date || "").localeCompare(a.date || ""),
    );

/**
 * Save an editor: its purchase applied to bgg.json like the capture panel's (under the same lock), the order edited
 * (exactly its lines: a removed line's price goes) or made new; lines planned to move go to their orders.
 */
export async function saveEditor(ed) {
  const s = toRaw(ed.s);
  const r = s.purchase();
  if (r.error) {
    ed.status = { kind: "error", text: r.error };
    ed.open.add(s.lines[r.line]);
    return;
  }
  const id = ed.orderId;
  r.record.order = { ...r.record.order, ...(id ? { id } : { fresh: true }) };
  const db = state.bgg;
  let made = null;
  const apply = async () => {
    db.orders ||= {};
    const before = new Set(Object.keys(db.orders));
    applyPurchase(db, r.record);
    made = id || Object.keys(db.orders).find((k) => !before.has(k)) || null;
    for (const [line, to] of toRaw(ed.moves)) {
      const t = s.cat.targetOf(line);
      if (!t || t.kind === "new" || !made) continue;
      const from = db.orders[made];
      const dest =
        to === "new"
          ? newOrder(db, { url: from.url, date: from.date, currency: from.currency, name: from.name || "" })
          : db.orders[to];
      if (dest) {
        addToOrder(db, dest, t.kind, t.id);
        view.open.add(dest.id);
      }
    }
    syncPaid(db);
    await saveBgg();
  };
  await busy(ed, "busy", async () => {
    await (navigator.locks ? navigator.locks.request("mg-apply-purchases", apply) : apply());
    await state.store.log("purchase", id ? "Order edited on the Orders page" : "Order added on the Orders page", {
      url: r.record.order.url || "",
      lines: r.record.lines.length,
    });
  });
  bumpData();
  if (id) delete view.edit[id];
  else (view.fresh = null), (view.paste = false);
  if (made) view.open.add(made);
}

/* ---------- regrouping, deleting ---------- */

/** An order deleted: its items' prices go with it (the order is where they were bought); a variant stays. */
export async function deleteOrder(o) {
  const db = state.bgg;
  for (const m of o.items || []) {
    const it = itemOf(db, m.kind, m.id);
    if (!it?.paid) continue;
    if (it.paid.variant) it.paid = { variant: it.paid.variant };
    else delete it.paid;
  }
  delete db.orders[o.id];
  view.open.delete(o.id);
  await saveBgg();
  bumpData();
}

/** "Merge into…": every item of this order goes to the other one, shipping and total added; this one goes. */
export async function mergeOrders(o, toId) {
  const db = state.bgg;
  const from = db.orders[o.id];
  const to = db.orders[toId];
  if (!from || !to) return;
  for (const m of [...(from.items || [])]) addToOrder(db, to, m.kind, m.id);
  to.shipping = Math.round(((Number(to.shipping) || 0) + (Number(from.shipping) || 0)) * 100) / 100;
  if (from.total != null) to.total = Math.round(((Number(to.total) || 0) + Number(from.total)) * 100) / 100;
  delete db.orders[from.id];
  view.open.delete(from.id);
  view.open.add(to.id);
  await saveBgg();
  bumpData();
}
