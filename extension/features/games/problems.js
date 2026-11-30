// @ts-check
// What's wrong in your data and how to fix it (pure): entries that don't show on the Games page because what they
// point at is gone, and orders that don't add up. The Games page's "⚠ Problems" tab and the Orders page use it.
import { priced, effectivePrice } from "./costs.js";

/** @typedef {{ id: string, kind: string, text: string, fix?: { label: string, apply: (db: any) => void } }} Problem */

const refOf = (db, m) =>
  (m.kind === "bgg" ? db.items : m.kind === "extra" ? db.extras : m.kind === "bundle" ? db.bundles : null)?.[m.id];
const nameOf = (db, m) => refOf(db, m)?.name || `${m.kind} ${m.id}`;
const r2 = (x) => Math.round(x * 100) / 100;

/** Data that the Games page can't show (or shows wrongly), each with a fix. @returns {Problem[]} */
export function dataProblems(db) {
  const out = [];
  for (const x of Object.values(db.extras || {}))
    if (x.baseId && !db.items?.[x.baseId])
      out.push({
        id: `extra-game:${x.id}`,
        kind: "extra-without-game",
        text: `${x.name} (your ${x.kind}): its game isn't in your BGG data any more, so it isn't listed.`,
        fix: { label: "Make it a universal upgrade", apply: (d) => (d.extras[x.id].baseId = null) },
      });
  for (const b of Object.values(db.bundles || {})) {
    for (const m of b.items || [])
      if (!refOf(db, m))
        out.push({
          id: `bundle-item:${b.id}:${m.kind}:${m.id}`,
          kind: "bundle-missing-item",
          text: `${b.name} (bundle) lists ${m.kind === "new" ? `"${m.name}", never created` : `an item that doesn't exist (${m.kind} ${m.id})`}.`,
          fix: {
            label: "Remove it from the bundle",
            apply: (d) =>
              (d.bundles[b.id].items = d.bundles[b.id].items.filter(
                (i) => i !== m && !(i.kind === m.kind && i.id === m.id && i.name === m.name),
              )),
          },
        });
    if (b.baseId && !db.items?.[b.baseId])
      out.push({
        id: `bundle-game:${b.id}`,
        kind: "bundle-without-game",
        text: `${b.name} (bundle): its game isn't in your BGG data any more, so it isn't listed.`,
      });
  }
  const seen = new Map();
  for (const o of Object.values(db.orders || {}))
    for (const m of o.items || []) {
      const key = `${m.kind}:${m.id}`;
      if (!refOf(db, m))
        out.push({
          id: `order-item:${o.id}:${key}`,
          kind: "order-missing-item",
          text: `The order from ${o.shop || "a shop"}${o.date ? ` (${o.date})` : ""} lists an item that doesn't exist (${key}).`,
          fix: {
            label: "Remove it from the order",
            apply: (d) => (d.orders[o.id].items = d.orders[o.id].items.filter((i) => `${i.kind}:${i.id}` !== key)),
          },
        });
      else if (seen.has(key)) {
        const first = seen.get(key);
        out.push({
          id: `two-orders:${key}`,
          kind: "item-in-two-orders",
          text: `${nameOf(db, m)} is in two orders (${first.shop || "?"} ${first.date || ""}, ${o.shop || "?"} ${o.date || ""}): its shipping counts twice.`,
          fix: {
            label: "Keep it in the order its price was saved with",
            apply: (d) => {
              const keep = refOf(d, m)?.paid?.orderId || first.id;
              for (const x of Object.values(d.orders))
                if (x.id !== keep) x.items = x.items.filter((i) => `${i.kind}:${i.id}` !== key);
            },
          },
        });
      } else seen.set(key, o);
    }
  for (const [what, list] of [
    ["items", db.items],
    ["extras", db.extras],
    ["bundles", db.bundles],
  ])
    for (const it of Object.values(list || {}))
      if (it?.paid?.orderId && !db.orders?.[it.paid.orderId])
        out.push({
          id: `paid-order:${what}:${it.id}`,
          kind: "missing-order",
          text: `${it.name}: its order was deleted.`,
          fix: { label: "Forget the order", apply: (d) => delete d[what][it.id].paid.orderId },
        });
  return out;
}

/**
 * What's wrong with one order (shown on it, "Problems only" on the Orders page). -> texts
 * @param {any} db @param {any} o the order
 */
export function orderProblems(db, o) {
  const out = [];
  const items = (o.items || []).map((m) => refOf(db, m)).filter(Boolean);
  if (!o.date) out.push("no date");
  if (o.shippingUnset) out.push("shipping not set (it was split from another order)");
  const unpriced = items.filter((it) => !priced(it.paid));
  if (unpriced.length) out.push(`no price: ${unpriced.map((it) => it.name).join(", ")}`);
  const cur = (o.currency || "").toUpperCase();
  const other = items.filter((it) => it.paid?.currency && cur && it.paid.currency.toUpperCase() !== cur);
  if (other.length) out.push(`in another currency than the order (${cur}): ${other.map((it) => it.name).join(", ")}`);
  if (o.total != null && !unpriced.length) {
    const sum = r2(items.reduce((a, it) => a + effectivePrice(it.paid).total, 0) + (Number(o.shipping) || 0));
    if (Math.abs(sum - Number(o.total)) > 0.05) out.push(`products + shipping = ${sum}, the shop says ${o.total}`);
  }
  return out;
}
