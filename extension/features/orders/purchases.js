// @ts-check
// Between the capture panel (it only has chrome.storage) and your data (bgg.json + orders.json): what the panel
// needs to know about your collection (`gamesIndex`), and applying the purchases it queues (`purchase:<time>`).
// Pure functions over the data; panel-sync.js and direct-save.js read and write around them.
import { basesOf } from "../games/bgg.js";
import { homeOf, gameOfBundle } from "../games/family.js";
import {
  ordersOf,
  orderFor,
  newOrder,
  setOrderFields,
  addToOrder,
  fillPaid,
  syncPaid,
  itemOf,
  pricedKinds,
  purchasesOf,
  buyAgain,
  dropLine,
  setUnfinished,
  together,
} from "./data.js";
import { newId } from "../../core/id.js";

const paidOf = (p) => (p ? { price: p.price, currency: p.currency, date: p.date } : undefined);

/**
 * What the capture panel matches lines against: your games / expansions / own entries / bundles, everything bought
 * with an order link (it recognises an order it has seen), your currencies, languages and shipping tax.
 * @param {any} db bgg.json @param {any} settings @param {{ id: string }[]} langs your languages besides English
 */
export function gamesIndex(db, settings, langs) {
  // bought already: in one of your orders, in a bundle or priced (a bundle's "＋ add an item" offers the others first)
  const members = (x) => (x.items || []).map((m) => `${m.kind}:${m.id}`);
  const inOrders = new Set([...ordersOf(db).flatMap(members), ...Object.values(db.bundles || {}).flatMap(members)]);
  const ordered = (kind, it) => inOrders.has(`${kind}:${it.id}`) || it.paid?.price != null;
  // an expansion of several games: the one it counts under first (one you have – BGG lists the original first, which
  // may not be yours), as that's the game its bundle and new items go with
  const homeFirst = (it) => {
    const home = homeOf(db, it);
    return home ? [home, ...basesOf(it).filter((id) => id !== home)] : basesOf(it);
  };
  const items = Object.values(db.items)
    .filter((it) => it.inCollection || it.type === "expansion")
    .map((it) => ({
      id: it.id,
      name: it.name,
      type: it.type,
      names: it.names,
      myNames: it.myNames,
      inCollection: !!it.inCollection,
      baseIds: homeFirst(it),
      paid: paidOf(it.paid),
      ordered: ordered("bgg", it),
    }));
  const extras = Object.values(db.extras || {}).map((x) => ({
    id: x.id,
    name: x.name,
    kind: x.kind,
    baseId: x.baseId || null,
    names: x.names,
    paid: paidOf(x.paid),
  }));
  const bundles = Object.values(db.bundles || {}).map((b) => ({
    id: b.id,
    name: b.name,
    names: b.names,
    baseId: b.baseId || null,
    paid: paidOf(b.paid),
    items: (b.items || []).map((m) => ({ kind: m.kind, id: m.id })),
  }));
  const bought = [];
  for (const [kind, it] of pricedKinds(db))
    for (const { paid } of purchasesOf(db, kind, it))
      if (paid?.url)
        bought.push({
          kind,
          id: it.id,
          name: it.name,
          names: { ...(it.names || {}), ...(it.myNames || {}) },
          url: paid.url,
          price: paid.price,
          currency: paid.currency,
          date: paid.date || "",
          variant: paid.variant || "",
        });
  return {
    at: new Date().toISOString(),
    items,
    extras,
    bundles,
    bought,
    currencies: settings.currencies,
    currency: settings.currency,
    // what one of each costs in PLN (Settings › Currencies): mixed currencies' totals
    rates: settings.rates || {},
    langs,
    shippingTax: Number(settings.shippingTax ?? 23),
    dateOrder: settings.dateOrder || "",
    // the app's language (Settings › App language): the panel shows its text in it
    uiLanguage: settings.uiLanguage || "en",
  };
}

const withNames = (names) => (names && Object.keys(names).length ? { names } : {});

/**
 * A bundle member as saved: { kind, id }. Its variant (a captured bundle's product: "Polish") goes onto its item –
 * `paid.variant` is the one place a variant lives (the Games page shows and edits it there); the line's wins.
 */
function memberOf(db, m) {
  const { variant, ...member } = m;
  const it = itemOf(db, m.kind, m.id);
  if (it && variant) it.paid = { ...(it.paid || {}), variant };
  return member;
}
const variantPaid = (m) => (m.variant ? { paid: { variant: m.variant } } : {});

/**
 * A bundle's items as saved ({ kind, id, qty? }): new upgrades / expansions listed in it are created, each for its
 * own game (the bundle's when it names none).
 */
function membersOf(db, items, baseId) {
  return items.map((m) => {
    if (m.kind !== "new") return memberOf(db, m);
    const xid = newId("x");
    db.extras[xid] = {
      id: xid,
      baseId: m.baseId === undefined ? baseId || null : m.baseId,
      name: m.name,
      kind: m.type === "expansion" ? "expansion" : "upgrade",
      ...withNames(m.names),
      ...variantPaid(m),
    };
    return { kind: "extra", id: xid, ...(Number(m.qty) > 1 ? { qty: Number(m.qty) } : {}) };
  });
}

/** The item a line saves to: an existing one, or a new own entry / bundle made for it. -> { it, kind } or null */
function targetOf(db, t) {
  if (t.kind === "bgg") return db.items[t.id] ? { it: db.items[t.id], kind: "bgg" } : null;
  if (t.kind === "extra") return db.extras[t.id] ? { it: db.extras[t.id], kind: "extra" } : null;
  if (t.kind === "bundle") {
    const b = db.bundles?.[t.id];
    if (!b) return null;
    // edited in the order editor: what it holds now (a bundle keeps at least one item)
    if (t.items?.length) b.items = membersOf(db, t.items, b.baseId);
    return { it: b, kind: "bundle" };
  }
  if (t.kind !== "new" || !t.name) return null;
  if (t.type === "bundle" && t.baseId) {
    const id = newId("b");
    db.bundles = db.bundles || {};
    const items = membersOf(db, t.items || [{ kind: "bgg", id: t.baseId }], t.baseId);
    db.bundles[id] = { id, baseId: t.baseId, name: t.name, items, ...withNames(t.names) };
    return { it: db.bundles[id], kind: "bundle" };
  }
  const id = newId("x");
  db.extras[id] = {
    id,
    baseId: t.baseId || null,
    name: t.name,
    kind: t.type === "expansion" ? "expansion" : "upgrade",
    ...withNames(t.names),
  };
  return { it: db.extras[id], kind: "extra" };
}

/** Lines of the same item (two copies at different prices): one line of both. */
function joined(lines) {
  const out = [];
  for (const l of lines) {
    const t = l.target || {};
    const twin =
      t.kind !== "new" &&
      out.find((x) => x.target.kind === t.kind && x.target.id === t.id && x.paid?.currency === l.paid?.currency);
    if (twin) Object.assign(twin, { paid: together(twin.paid, l.paid) });
    else out.push({ ...l, target: t });
  }
  return out;
}

/** The order's discount as the purchase has it (0: none). */
function setDiscount(order, { discount, discountCurrency }) {
  delete order.discount;
  delete order.discountCurrency;
  if (!(Number(discount) > 0)) return;
  order.discount = Number(discount);
  if (discountCurrency && discountCurrency !== order.currency) order.discountCurrency = discountCurrency;
}

/**
 * One purchase from the panel: its order (link, date, shipping, total) and lines, each with a target and `paid`.
 * A price that's already there is only replaced when the line says so ("replace"); otherwise the item keeps its
 * price but gets what it lacks (date, link, variant) and joins the order. "again": bought once more, both purchases
 * are kept (data.js buyAgain). `rates`: Settings' (a discount in mixed currencies). -> how many lines changed something.
 */
export function applyPurchase(db, p, n0 = 0, rates = undefined) {
  let n = n0;
  // the Orders page's editor: an order edited (p.order.id: it becomes exactly its lines) or made new (p.order.fresh)
  const editing = p.order?.id ? db.orders?.[p.order.id] || null : null;
  const fields = { url: p.order?.url || p.url || "", date: p.order?.date || "", currency: p.order?.currency || "PLN" };
  const order = editing
    ? editing
    : p.order?.fresh
      ? newOrder(db, { ...fields, name: p.order.name || "" })
      : p.order
        ? orderFor(db, fields)
        : null;
  const before = editing ? [...(editing.items || [])] : [];
  const captured = !editing && order ? [...(order.items || [])] : [];
  const saved = new Set();
  if (editing) setOrderFields(editing, { url: p.order.url ?? "", name: p.order.name ?? "", date: p.order.date ?? "" });
  if (order) {
    if (p.order.shipping != null) order.shipping = Number(p.order.shipping) || 0;
    // shipping paid in another currency than the order's (mixed currencies)
    if (p.order.shippingCurrency && p.order.shippingCurrency !== (p.order.currency || order.currency))
      order.shippingCurrency = p.order.shippingCurrency;
    else if (p.order.shipping != null) delete order.shippingCurrency;
    if (p.order.total != null) order.total = Number(p.order.total);
    else if (editing) delete order.total; // cleared in the editor
    if (p.order.currency) order.currency = p.order.currency;
    // the panel's box only marks an order; the editor can also take the mark off
    if (p.order.unfinished) setUnfinished(order, true, p.order.unfinishedNote);
    else if (editing) setUnfinished(order, false);
  }
  /** the lines whose price is this purchase's */
  const written = new Set();
  for (const line of joined(p.lines || [])) {
    const target = targetOf(db, line.target || {});
    if (!target) continue;
    const { it, kind } = target;
    saved.add(`${kind}:${it.id}`);
    const mine = order?.items.find((m) => m.kind === kind && m.id === it.id);
    // bought again since this order: its line has what it cost then
    if (mine?.paid) {
      if (line.replace || editing) {
        const { currency, date: _date, url: _url, ...own } = line.paid;
        mine.paid = own;
        if (currency && currency !== order.currency) mine.currency = currency;
        else delete mine.currency;
        written.add(`${kind}:${it.id}`);
        n++;
      }
      continue;
    }
    if (it.paid?.price != null && !line.replace && (!editing || line.again)) {
      if (line.again && order && !mine) buyAgain(db, order, kind, it, line.paid), written.add(`${kind}:${it.id}`), n++;
      else if (fillPaid(db, kind, it, line.paid, order)) n++;
      continue;
    }
    const variant = it.paid?.variant; // typed on the Games page: kept unless the line has its own
    it.paid = { ...line.paid, ...(order ? { orderId: order.id } : {}) };
    if (variant && !it.paid.variant && !editing) it.paid.variant = variant; // the editor shows it: yours wins there
    if (order) {
      addToOrder(db, order, kind, it.id);
      // paid in another currency than the order's (mixed currencies): the order keeps it with the item
      const m = order.items.find((x) => x.kind === kind && x.id === it.id);
      if (line.paid?.currency && line.paid.currency !== order.currency) m.currency = line.paid.currency;
      else delete m.currency;
    }
    written.add(`${kind}:${it.id}`);
    n++;
  }
  // an edited order's lines you removed: out of the order, and their price goes with it (the variant stays)
  for (const m of before) {
    if (saved.has(`${m.kind}:${m.id}`)) continue;
    dropLine(db, order, m);
    n++;
  }
  // an order captured again: its items kept the prices they had, so its discount stays as it was too (they may be
  // saved with it already off)
  const kept = captured.some((m) => !written.has(`${m.kind}:${m.id}`));
  if (order && p.order.discount != null && !kept) setDiscount(order, p.order);
  syncPaid(db, rates);
  return n - n0;
}

/**
 * Bundles still listing { kind: "new" } items (saved before new items were created with the bundle): each becomes
 * your own upgrade / expansion of the bundle's game. -> what was made ("Mesopotamia: Mari and Eblaite (expansion)")
 */
export function resolveBundleNewItems(db) {
  const made = [];
  db.extras = db.extras || {};
  for (const b of Object.values(db.bundles || {})) {
    if (!(b.items || []).some((m) => m.kind === "new")) continue;
    b.items = b.items
      .map((m) => {
        if (m.kind !== "new") return m;
        if (!String(m.name || "").trim()) return null;
        const id = newId("x");
        const kind = m.type === "expansion" ? "expansion" : "upgrade";
        db.extras[id] = { id, baseId: b.baseId || null, name: m.name, kind, ...withNames(m.names), ...variantPaid(m) };
        made.push(`${b.name}: ${m.name} (${kind})`);
        return { kind: "extra", id };
      })
      .filter(Boolean);
  }
  return made;
}

/**
 * Variants saved on bundle members (`bundle.items[].variant`, before they went onto the items): onto their items'
 * `paid.variant` unless the item has its own (yours wins), then off the member. -> what moved, or false
 */
export function bundleVariantsToItems(db) {
  const moved = [];
  let changed = false;
  for (const b of Object.values(db.bundles || {}))
    for (const m of b.items || []) {
      // ("new" members are made into items by resolveBundleNewItems, which takes their variant along)
      if (!("variant" in m) || m.kind === "new") continue;
      const it = itemOf(db, m.kind, m.id);
      if (it && m.variant && !it.paid?.variant) {
        it.paid = { ...(it.paid || {}), variant: m.variant };
        moved.push(`${it.name}: ${m.variant}`);
      }
      delete m.variant;
      changed = true;
    }
  return changed ? moved : false;
}

/**
 * Bundles whose game isn't in your BGG data (captured when an expansion of several games went with BGG's first one,
 * yours or not): they go with the game you have that their items are of. -> what moved ("All-in: Game"), or false
 */
export function bundlesToYourGames(db) {
  const moved = [];
  for (const b of Object.values(db.bundles || {})) {
    const game = b.baseId && !db.items?.[b.baseId] && gameOfBundle(db, b);
    if (!game) continue;
    b.baseId = game.id;
    moved.push(`${b.name}: ${game.name}`);
  }
  return moved.length ? moved : false;
}
