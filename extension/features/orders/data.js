// @ts-check
// Orders (orders.json; `db.orders` in memory, core/data/store.js): what you bought together, its link, date and shipping. Items keep their own price in
// `paid` (with `orderId`); the order's shipping is split equally over its items.
import { newId } from "../../core/id.js";
import { lookup } from "../games/lookup.js";
import { convert, effectivePrice, priced } from "../games/costs.js";
import { splitByCost } from "./split.js";

// db.orders[id] = { id, url, shop, date, currency, shipping (what you paid for delivery, tax included), total?,
//   shippingCurrency? (shipping paid in another currency: mixed currencies),
//   discount? (off the whole order; each item's share is by its price: syncPaid), discountCurrency?,
//   unfinished? (something is still to be paid or added: the Not completed tab), unfinishedNote?,
//   items: [{ kind: "bgg" | "extra" | "bundle", id, currency? (paid in another currency than the order's),
//   paid? (bought again since: what it cost in this order – { price, discount, qty, unit, variant }) }] }. An item's own price stays in its `paid` (with `orderId`);
// one bought again has its newest purchase there, the ones before on their orders' lines. The order's shipping is split equally over its items, and only counted when the Games page's Shipping switch is on.

export const ordersOf = (db) => Object.values(db.orders || {});
const itemKey = (kind, id) => `${kind}:${id}`;

/** The order an item was bought in, or null. */
export function orderOfItem(db, kind, id) {
  const k = itemKey(kind, id);
  const ix = lookup(db);
  if (ix) return ix.orderByItem.get(k) || null;
  return ordersOf(db).find((o) => (o.items || []).some((m) => !m.paid && itemKey(m.kind, m.id) === k)) || null;
}

/** The times an item was bought before the purchase its price is of: [{ order, m (its line there, with `paid`) }], oldest first. */
export function earlierOf(db, kind, id) {
  const k = itemKey(kind, id);
  const list =
    lookup(db)?.earlierByItem.get(k) ||
    ordersOf(db).flatMap((order) =>
      (order.items || []).filter((m) => m.paid && itemKey(m.kind, m.id) === k).map((m) => ({ order, m })),
    );
  return [...list].sort((a, b) => String(a.order.date || "").localeCompare(String(b.order.date || "")));
}

/** What an order's line cost, as an item's `paid` has it: the item's own, or what it cost in this order. */
export const paidIn = (o, m, it) =>
  m.paid
    ? { ...m.paid, currency: m.currency || o.currency || "PLN", date: o.date || "", url: o.url || "", orderId: o.id }
    : it?.paid;

/** Every time an item was bought, the one its price is of last: [{ paid, order }]. */
export const purchasesOf = (db, kind, it) => [
  ...earlierOf(db, kind, it.id).map(({ order, m }) => ({ paid: paidIn(order, m, it), order })),
  { paid: it.paid, order: null },
];

/** A share of its order's shipping (`o`: another than the one its price is of): { amount, currency, date, order } or null (no order / no shipping). */
export function shippingShare(db, kind, id, o = orderOfItem(db, kind, id)) {
  const ship = Number(o?.shipping) || 0;
  if (!o || ship <= 0) return null;
  const at = o.items.findIndex((m) => itemKey(m.kind, m.id) === itemKey(kind, id));
  const cents = Math.round(ship * 100);
  const n = o.items.length;
  const base = Math.floor(cents / n);
  return {
    amount: (base + (at < cents - base * n ? 1 : 0)) / 100,
    currency: o.shippingCurrency || o.currency || "PLN",
    date: o.date || "",
    order: o,
  };
}

const shopOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
/**
 * What identifies an order link: its address with the parameters that pick the order (?p= a forum message,
 * ?orderID=, ?orderCode=, ?id_order=), without tracking ones (ref, utm_…), the #hash or a trailing slash.
 */
export function orderKey(url) {
  try {
    const u = new URL(String(url || "").trim());
    const keep = [...u.searchParams.entries()]
      .filter(([k]) => !/^(ref|ref_|utm_.*|fbclid|gclid|region_country|source|_ga|mc_.*)$/i.test(k))
      .sort(([a], [b]) => a.localeCompare(b));
    const q = keep.map(([k, v]) => `${k}=${v}`).join("&");
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${q ? `?${q}` : ""}`.toLowerCase();
  } catch {
    return String(url || "")
      .replace(/#.*$/, "")
      .replace(/\/+$/, "")
      .toLowerCase();
  }
}
const sameUrl = (a, b) => orderKey(a) === orderKey(b);

/** A new, empty order. */
export function newOrder(db, { url = "", date = "", currency = "PLN", name = "" } = {}) {
  db.orders = db.orders || {};
  const id = newId("o");
  return (db.orders[id] = {
    id,
    url,
    shop: shopOf(url),
    date,
    currency,
    shipping: 0,
    items: [],
    ...(name ? { name } : {}),
  });
}

/** Find the order for this link (two orders can share one: the one of that date, else the first), or make one. */
export function orderFor(db, { url = "", date = "", currency = "PLN", name = "" } = {}) {
  db.orders = db.orders || {};
  const same = url ? ordersOf(db).filter((x) => x.url && sameUrl(x.url, url)) : [];
  const o = same.find((x) => date && x.date === date) || same[0] || newOrder(db, { url, date, currency, name });
  if (date && (!o.date || date < o.date)) o.date = date;
  return o;
}

/**
 * Order fields edited by hand (the Orders page's editor): link (and its shop), name, date, currency.
 * @param {any} o @param {{ url?: string, name?: string, date?: string, currency?: string }} [fields]
 */
export function setOrderFields(o, { url, name, date, currency } = {}) {
  if (url != null) (o.url = String(url).trim()), (o.shop = shopOf(o.url));
  if (name != null) {
    if (String(name).trim()) o.name = String(name).trim();
    else delete o.name;
  }
  if (date != null) o.date = date;
  if (currency) o.currency = currency;
}

/** An order marked as not completed (something is still to be paid or added: `note` says what), or completed. */
export function setUnfinished(o, on, note = "") {
  delete o.unfinished;
  delete o.unfinishedNote;
  if (!on) return;
  o.unfinished = true;
  if (String(note || "").trim()) o.unfinishedNote = String(note).trim();
}

/** Put an item in an order (and out of any other one, but for the times it was bought before). */
export function addToOrder(db, order, kind, id) {
  for (const o of ordersOf(db))
    if (o !== order) o.items = (o.items || []).filter((m) => m.paid || itemKey(m.kind, m.id) !== itemKey(kind, id));
  if (!order.items.some((m) => itemKey(m.kind, m.id) === itemKey(kind, id))) order.items.push({ kind, id });
}

/** What a purchase cost, without what its order says (the date, link, currency): an order line's `paid`. */
const ownPart = ({ date: _d, url: _u, currency: _c, orderId: _o, orderDiscount: _od, ...paid }) => paid;
const r2 = (x) => Math.round(x * 100) / 100;

/** Bought twice in one order: one purchase of both, so a piece costs their average. */
export function together(a, b) {
  const [x, y] = [a, b].map((p) => ({ price: Number(p?.price) || 0, qty: Number(p?.qty) || 1, off: offOf(p) }));
  const { unit: _unit, discount: _discount, orderDiscount: _share, ...rest } = { ...b, ...a };
  const off = r2(x.off + y.off);
  return {
    ...rest,
    price: r2(x.price + y.price),
    qty: x.qty + y.qty,
    ...(off ? { discount: { kind: "amount", value: off } } : {}),
  };
}
const offOf = (p) =>
  p?.discount?.kind === "%"
    ? ((Number(p.price) || 0) * Number(p.discount.value)) / 100
    : Number(p?.discount?.value) || 0;

/**
 * Bought again: the item's price is the newer purchase's and the other one stays with its order. `paid`: this order's.
 */
export function buyAgain(db, order, kind, it, paid) {
  const line = {
    kind,
    id: it.id,
    ...(paid.currency && paid.currency !== order.currency ? { currency: paid.currency } : {}),
  };
  if (String(order.date || "") < String(it.paid.date || "")) {
    order.items.push({ ...line, paid: ownPart(paid) });
    return;
  }
  const { date, url, currency } = it.paid;
  const from = orderOfItem(db, kind, it.id) || newOrder(db, { url, date, currency, ...(url ? {} : { name: it.name }) });
  let old = (from.items || []).find((m) => !m.paid && itemKey(m.kind, m.id) === itemKey(kind, it.id));
  if (!old) from.items.push((old = { kind, id: it.id }));
  // how many you typed on the Games page was of that purchase
  old.paid = { ...ownPart(it.paid), ...(it.qty ? { qty: it.qty } : {}) };
  delete it.qty;
  order.items.push(line);
  it.paid = { ...paid, orderId: order.id };
}

/** A line out of its order, and what it cost with it: the purchase before is the item's price then (without one its variant stays). */
export function dropLine(db, order, m) {
  order.items = (order.items || []).filter((x) => x !== m);
  const it = itemOf(db, m.kind, m.id);
  if (m.paid || !it?.paid) return;
  const before = earlierOf(db, m.kind, m.id).pop();
  if (before) {
    it.paid = paidIn(before.order, before.m, it);
    delete before.m.paid;
  } else if (it.paid.variant) it.paid = { variant: it.paid.variant };
  else delete it.paid;
}

/** A line to another order; when that has the item too, they're one purchase there. */
export function moveLine(db, from, to, m) {
  if (from === to) return;
  const it = itemOf(db, m.kind, m.id);
  const there = (to.items || []).find((x) => itemKey(x.kind, x.id) === itemKey(m.kind, m.id));
  from.items = from.items.filter((x) => x !== m);
  const [a, b] = there ? [paidIn(to, there, it), paidIn(from, m, it)] : [];
  if (!there || (a?.currency && b?.currency && a.currency !== b.currency)) {
    to.items.push(m);
    return;
  }
  if (!it) return;
  const both = together(a, b);
  // the item's price stays on the item: one of the two may be it
  if (there.paid && m.paid) there.paid = ownPart(both);
  else {
    delete there.paid;
    it.paid = both;
  }
}

/**
 * A capture for an item that already has a price (not replaced): keep the price, fill what it lacks (date,
 * order link, variant) and put it in the order unless it's in one already. -> true when something changed.
 */
export function fillPaid(db, kind, it, paid, order) {
  let changed = false;
  for (const k of ["date", "url", "variant"]) {
    if (!it.paid[k] && paid?.[k]) {
      it.paid[k] = paid[k];
      changed = true;
    }
  }
  if (order && !orderOfItem(db, kind, it.id)) {
    addToOrder(db, order, kind, it.id);
    it.paid.orderId = order.id;
    changed = true;
  }
  return changed;
}

/**
 * Shipping used to be saved on each item (`paid.shipping`). Move it to orders: items with the same order link
 * share one order whose shipping is the sum of theirs; an item with shipping but no link gets an order of its
 * own. Items with a link and no order yet are put in that link's order. Safe to run again. -> how many changed.
 */
export function migrateOrders(db) {
  let n = 0;
  const all = [
    ...Object.values(db.items || {}).map((it) => ["bgg", it]),
    ...Object.values(db.extras || {}).map((it) => ["extra", it]),
    ...Object.values(db.bundles || {}).map((it) => ["bundle", it]),
  ];
  for (const [kind, it] of all) {
    const p = it.paid;
    if (!p) continue;
    const ship = Number(p.shipping) || 0;
    const known = orderOfItem(db, kind, it.id);
    if (!ship && (known || !p.url)) {
      if ("shipping" in p) delete p.shipping, n++;
      continue;
    }
    const o =
      known ||
      orderFor(db, { url: p.url || "", date: p.date || "", currency: p.currency || "PLN", name: p.url ? "" : it.name });
    addToOrder(db, o, kind, it.id);
    if (ship) o.shipping = Math.round(((Number(o.shipping) || 0) + ship) * 100) / 100;
    delete p.shipping;
    p.orderId = o.id;
    n++;
  }
  return n;
}

/**
 * Orders merged because their links were compared without "?…" (forum private messages ?p=1, ?p=2 are different
 * orders): split each into one order per link. The first link keeps the order and its shipping; the others start
 * with 0 shipping (it can't be divided after the fact). -> how many orders were made.
 */
export function splitOrders(db) {
  let made = 0;
  for (const o of [...ordersOf(db)]) {
    const groups = new Map();
    for (const m of o.items || []) {
      const it = m.kind === "bundle" ? db.bundles?.[m.id] : m.kind === "extra" ? db.extras?.[m.id] : db.items?.[m.id];
      const k = it?.paid?.url ? orderKey(it.paid.url) : orderKey(o.url);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ m, it });
    }
    if (groups.size < 2) continue;
    const [first, ...rest] = [...groups.values()];
    o.items = first.map((x) => x.m);
    if (first[0].it?.paid?.url) o.url = first[0].it.paid.url;
    for (const g of rest) {
      const url = g[0].it?.paid?.url || "";
      const id = newId("o");
      const dates = g
        .map((x) => x.it?.paid?.date)
        .filter(Boolean)
        .sort();
      db.orders[id] = {
        id,
        url,
        shop: o.shop,
        date: dates[0] || "",
        currency: g[0].it?.paid?.currency || o.currency,
        shipping: 0,
        // its shipping can't be split off the original order: the Orders page asks you for it
        shippingUnset: true,
        items: g.map((x) => x.m),
      };
      for (const x of g) if (x.it?.paid) x.it.paid.orderId = id;
      made++;
    }
  }
  return made;
}

/* ---------- the order is where a purchase's link, date and currency live ---------- */

/** Every item that can have a price: [kind, item]. */
export const pricedKinds = (db) => [
  ...Object.values(db.items || {}).map((it) => /** @type {[string, any]} */ (["bgg", it])),
  ...Object.values(db.extras || {}).map((it) => /** @type {[string, any]} */ (["extra", it])),
  ...Object.values(db.bundles || {}).map((it) => /** @type {[string, any]} */ (["bundle", it])),
];

/** The item an order line points at, or undefined. */
export function itemOf(db, kind, id) {
  return kind === "bundle" ? db.bundles?.[id] : kind === "extra" ? db.extras?.[id] : db.items?.[id];
}

/** An item's price keeps this share of its order's discount (0: none). -> did it change */
function setShare(paid, share) {
  if ((paid.orderDiscount || 0) === share) return false;
  if (share) paid.orderDiscount = share;
  else delete paid.orderDiscount;
  return true;
}

/**
 * Each line's share of its order's discount, in the line's currency: by what the lines cost, their own discounts off.
 * @param {any} db @param {any} o the order @param {any} [rates] Settings' rates (mixed currencies)
 * @returns {number[]} one per line of o.items
 */
export function discountShares(db, o, rates) {
  const items = o.items || [];
  const cur = o.currency || "PLN";
  const each = items.map((m) => {
    const paid = m.paid || itemOf(db, m.kind, m.id)?.paid;
    const from = m.currency || cur;
    const cost = priced(paid) ? effectivePrice({ ...paid, orderDiscount: 0 }).total : 0;
    return { from, cost: from === cur ? cost : convert(cost, from, cur, rates) };
  });
  const from = o.discountCurrency || cur;
  const amount = from === cur ? Number(o.discount) || 0 : convert(o.discount, from, cur, rates);
  const shares = splitByCost(
    amount,
    each.map((x) => x.cost),
  );
  return shares.map((s, i) => (each[i].from === cur ? s : r2(convert(s, cur, each[i].from, rates))));
}

/**
 * An item's `paid` keeps copies of its order's link, date and currency (and `orderId`), and its share of the order's
 * discount, for the code that reads one item; the order is the one you edit. Rewrites the copies from the orders; an
 * `orderId` of an order the item isn't in goes. Run before every save. -> how many items changed
 * @param {any} db @param {any} [rates] Settings' rates (a discount in mixed currencies)
 */
export function syncPaid(db, rates = undefined) {
  let n = 0;
  const inOrder = new Map();
  for (const o of ordersOf(db)) {
    const shares = discountShares(db, o, rates);
    for (const [i, m] of (o.items || []).entries()) {
      const it = itemOf(db, m.kind, m.id);
      if (m.paid) setShare(m.paid, shares[i]);
      if (!it || m.paid) continue;
      inOrder.set(itemKey(m.kind, m.id), o.id);
      const p = (it.paid ||= {});
      let changed = setShare(p, shares[i]);
      for (const [k, v] of [
        ["orderId", o.id],
        ["url", o.url || ""],
        ["date", o.date || ""],
        // an item paid in another currency than the order's (mixed currencies) says so in the order
        ["currency", m.currency || o.currency || "PLN"],
      ])
        if (p[k] !== v) (p[k] = v), (changed = true);
      if (changed) n++;
    }
  }
  for (const [kind, it] of pricedKinds(db)) {
    if (!it.paid || (it.paid.orderId && inOrder.get(itemKey(kind, it.id)) === it.paid.orderId)) continue;
    // in no order: no order's copies
    const share = setShare(it.paid, 0);
    if (!it.paid.orderId && !share) continue;
    delete it.paid.orderId;
    n++;
  }
  return n;
}

/**
 * Orders captured before a discount was the order's: every line had an equal part of it. One order's equal parts are
 * its discount again, so each item's share is by its price. A discount only some lines have, or of different sizes,
 * is those items' own and stays. -> what moved ("shop.pl 2026-01-02: 10 PLN off"), or false
 * @param {any} db
 */
export function discountsToOrders(db) {
  const out = [];
  for (const o of ordersOf(db)) {
    if (o.discount) continue;
    const cur = o.currency || "PLN";
    const paids = (o.items || []).map((m) => m.paid || itemOf(db, m.kind, m.id)?.paid).filter(priced);
    const parts = paids.map((p) => (p.discount?.kind === "amount" ? Number(p.discount.value) || 0 : 0));
    const mixed = (o.items || []).some((m) => m.currency && m.currency !== cur);
    // (a cent apart: the leftover of an equal split)
    if (mixed || !parts.length || Math.min(...parts) <= 0 || Math.max(...parts) - Math.min(...parts) > 0.011) continue;
    o.discount = r2(parts.reduce((a, b) => a + b, 0));
    for (const p of paids) delete p.discount;
    out.push(`${o.shop || o.name || "Order"} ${o.date || ""}: ${o.discount} ${cur} off`);
  }
  if (!out.length) return false;
  syncPaid(db);
  return out;
}

/** An item that's gone (removed in the app): out of every order. -> the orders it was in */
export function forgetItem(db, kind, id) {
  const touched = [];
  for (const o of ordersOf(db)) {
    const before = (o.items || []).length;
    o.items = (o.items || []).filter((m) => itemKey(m.kind, m.id) !== itemKey(kind, id));
    if (o.items.length !== before) touched.push(o);
  }
  return touched;
}

/**
 * Before orders were the only place for a purchase's date and link, items kept their own, and some disagreed with
 * their order. Made consistent, never guessed across purchases:
 *  - an order whose date is none of its items' takes its items' most common date (an order with no date too);
 *  - an item whose date, currency or link still differs from its order's goes into an order of its own (the
 *    order's link when it has none; no shipping) – you regroup them on the Orders page;
 *  - a priced item in no order gets an order of its own.
 * -> what changed, in words (the log's details)
 * @param {any} db
 */
export function ownOrders(db) {
  db.orders ||= {};
  const out = [];
  const label = (it) => String(it?.name || "?");
  const make = (kind, it, from) => {
    const p = it.paid;
    const url = p.url || from?.url || "";
    const id = newId("o");
    db.orders[id] = {
      id,
      url,
      shop: shopOf(url),
      date: p.date || "",
      currency: (p.currency || from?.currency || "PLN").toUpperCase(),
      shipping: 0,
      items: [{ kind, id: it.id }],
      ...(url ? {} : { name: label(it) }),
    };
    p.orderId = id;
    return db.orders[id];
  };
  for (const o of [...ordersOf(db)]) {
    const members = (o.items || [])
      .map((m) => ({ m, it: itemOf(db, m.kind, m.id) }))
      .filter((x) => x.it?.paid && !x.m.paid);
    const dates = members.map((x) => x.it.paid.date).filter(Boolean);
    if (dates.length && !dates.includes(o.date)) {
      const count = {};
      for (const d of dates) count[d] = (count[d] || 0) + 1;
      const best = Object.entries(count).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
      out.push(`${o.shop || o.name || "Order"}: date ${o.date || "(none)"} -> ${best}, its items' date`);
      o.date = best;
    }
    for (const { m, it } of members) {
      const p = it.paid;
      const why = [
        p.date && p.date !== o.date && `date ${p.date}`,
        p.currency &&
          o.currency &&
          p.currency.toUpperCase() !== (m.currency || o.currency).toUpperCase() &&
          `currency ${p.currency}`,
        p.url && o.url && orderKey(p.url) !== orderKey(o.url) && "another link",
      ].filter(Boolean);
      if (!why.length) continue;
      o.items = o.items.filter((x) => x !== m);
      make(m.kind, it, o);
      out.push(
        `${label(it)}: its own order (${why.join(", ")}; was in ${o.shop || o.name || "an order"} of ${o.date})`,
      );
    }
  }
  for (const [kind, it] of pricedKinds(db)) {
    if (it.paid?.price == null || orderOfItem(db, kind, it.id)) continue;
    make(kind, it, null);
    out.push(`${label(it)}: its own order (it was in none)`);
  }
  syncPaid(db);
  return out;
}
