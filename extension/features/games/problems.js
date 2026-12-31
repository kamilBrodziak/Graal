// @ts-check
// What's wrong in your data and how to fix it (pure): entries that don't show on the Games page because what they
// point at is gone, and orders that don't add up. The Games page's "⚠ Problems" tab and the Orders page use it.
import { priced, effectivePrice } from "./costs.js";
import { gameOfBundle } from "./family.js";
import { paidIn } from "../orders/data.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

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
        text: format(labels.extraNoGame, { name: x.name, kind: labels[x.kind] || x.kind }),
        fix: { label: labels.makeUniversal, apply: (d) => (d.extras[x.id].baseId = null) },
      });
  for (const b of Object.values(db.bundles || {})) {
    for (const m of b.items || [])
      if (!refOf(db, m))
        out.push({
          id: `bundle-item:${b.id}:${m.kind}:${m.id}`,
          kind: "bundle-missing-item",
          text:
            m.kind === "new"
              ? format(labels.bundleNeverCreated, { name: b.name, item: m.name })
              : format(labels.bundleMissing, { name: b.name, item: `${m.kind} ${m.id}` }),
          fix: {
            label: labels.removeFromBundle,
            apply: (d) =>
              (d.bundles[b.id].items = d.bundles[b.id].items.filter(
                (i) => i !== m && !(i.kind === m.kind && i.id === m.id && i.name === m.name),
              )),
          },
        });
    if (b.baseId && !db.items?.[b.baseId]) {
      const game = gameOfBundle(db, b);
      out.push({
        id: `bundle-game:${b.id}`,
        kind: "bundle-without-game",
        text: format(labels.bundleNoGame, { name: b.name }),
        ...(game && {
          fix: {
            label: format(labels.bundleToGame, { game: game.name }),
            apply: (d) => (d.bundles[b.id].baseId = game.id),
          },
        }),
      });
    }
  }
  const seen = new Map();
  for (const o of Object.values(db.orders || {}))
    for (const m of o.items || []) {
      const key = `${m.kind}:${m.id}`;
      if (!refOf(db, m))
        out.push({
          id: `order-item:${o.id}:${key}`,
          kind: "order-missing-item",
          text: format(labels.orderMissing, { order: `${o.shop || labels.aShop}${o.date ? ` (${o.date})` : ""}`, key }),
          fix: {
            label: labels.removeFromOrder,
            apply: (d) => (d.orders[o.id].items = d.orders[o.id].items.filter((i) => `${i.kind}:${i.id}` !== key)),
          },
        });
      // bought before and again since: both orders have it
      else if (m.paid) continue;
      else if (seen.has(key)) {
        const first = seen.get(key);
        out.push({
          id: `two-orders:${key}`,
          kind: "item-in-two-orders",
          text: format(labels.twoOrders, {
            name: nameOf(db, m),
            a: `${first.shop || "?"} ${first.date || ""}`.trim(),
            b: `${o.shop || "?"} ${o.date || ""}`.trim(),
          }),
          fix: {
            label: labels.keepInOrder,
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
          text: format(labels.orderDeleted, { name: it.name }),
          fix: { label: labels.forgetOrder, apply: (d) => delete d[what][it.id].paid.orderId },
        });
  return out;
}

/**
 * What's wrong with one order (shown on it, "Problems only" on the Orders page). -> texts
 * @param {any} db @param {any} o the order
 */
export function orderProblems(db, o) {
  const out = [];
  // each with what it cost in this order (it may have been bought again since)
  const items = (o.items || [])
    .map((m) => ({ m, name: refOf(db, m)?.name, paid: paidIn(o, m, refOf(db, m)) }))
    .filter((x) => refOf(db, x.m));
  if (!o.date) out.push(labels.noDate);
  if (o.shippingUnset && !o.unfinished) out.push(labels.shippingUnset);
  const unpriced = items.filter((it) => !priced(it.paid));
  if (unpriced.length) out.push(format(labels.noPrice, { names: unpriced.map((it) => it.name).join(", ") }));
  const cur = (o.currency || "").toUpperCase();
  // an item the order says was paid in its own currency (mixed currencies) isn't one
  const own = new Set((o.items || []).filter((m) => m.currency));
  const other = items.filter(
    (it) => it.paid?.currency && cur && it.paid.currency.toUpperCase() !== cur && !own.has(it.m),
  );
  if (other.length) out.push(format(labels.otherCurrency, { cur, names: other.map((it) => it.name).join(", ") }));
  // (mixed currencies: the sum would need converting – the order editor checks it; not completed: more is to be paid)
  if (o.total != null && !o.unfinished && !o.discountCurrency && !unpriced.length && !own.size && !o.shippingCurrency) {
    const sum = r2(items.reduce((a, it) => a + effectivePrice(it.paid).total, 0) + (Number(o.shipping) || 0));
    if (Math.abs(sum - Number(o.total)) > 0.05) out.push(format(labels.sumDiffers, { sum, total: o.total }));
  }
  return out;
}
