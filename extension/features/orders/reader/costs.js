// @ts-check
// What each kept line cost: tax added on top folded into the price, the order's discount (and shipping, when asked)
// split over the kept lines, cent-exact.
import { round2 } from "./money.js";

/**
 * Tax added on top (Gamefound shows net prices, shipping and discount): the products' rate, and the shipping's tax
 * from the page's VAT line (VAT − the products' tax + the discount's tax) – exact, whatever the rate (books 5%).
 * -> { rate, shippingTax (null: no VAT line) } or null when nothing has tax on top.
 */
export function taxOnTop(order) {
  const items = order?.items || [];
  const net = items.reduce((a, i) => a + Number(i.price) * (Number(i.qty) || 1), 0);
  const tax = items.reduce((a, i) => a + Number(i.tax || 0) * (Number(i.qty) || 1), 0);
  if (!(tax > 0) || !(net > 0)) return null;
  const rate = tax / net;
  const vat = order.summary?.tax?.amount;
  const ship = (Number(order.summary?.shipping?.amount) || 0) + (Number(order.summary?.fee?.amount) || 0);
  const disc = Math.abs(Number(order.summary?.discount?.amount) || 0);
  let shippingTax = null;
  if (vat != null) {
    const st = round2(vat - tax + disc * rate);
    if (st >= -0.02 && st <= ship * 0.5 + 0.02) shippingTax = Math.max(0, st);
  }
  return { rate, shippingTax };
}

/** amount split into n parts that add up exactly (the first ones get the leftover grosz / cent). */
export function split(amount, n) {
  if (!n) return [];
  const cents = Math.round(Number(amount || 0) * 100);
  const base = Math.floor(cents / n);
  return Array.from({ length: n }, (_, i) => (base + (i < cents - base * n ? 1 : 0)) / 100);
}

/**
 * lines: [{ price (unit), tax (unit, on top), qty, keep }]; summary: { discount, shipping, fee, total } amounts.
 * With tax on top (Gamefound) the page's shipping is net, so shipping = total − items + discount; otherwise the
 * summary's shipping. Shipping and discount are split equally over the kept lines.
 * -> per line { price (line total, tax included), unit, qty, shipping, discount } (null for skipped lines)
 */
export function allocate(lines, summary = {}) {
  const gross = lines.map((l) => round2((Number(l.price) + Number(l.tax || 0)) * (Number(l.qty) || 1)));
  // the saved lines only: a skipped line is usually something that isn't part of the order
  const itemsTotal = gross.reduce((a, b, i) => a + (lines[i].keep === false ? 0 : b), 0);
  const discount = Math.abs(Number(summary.discount ?? 0)) || 0;
  let shipping = (Number(summary.shipping ?? 0) || 0) + (Number(summary.fee ?? 0) || 0);
  const taxedOnTop = lines.some((l) => Number(l.tax) > 0);
  if (summary.total != null && (taxedOnTop || summary.shipping == null))
    shipping = Math.max(0, round2(Number(summary.total) - itemsTotal + discount));
  const keptIdx = lines.map((l, i) => (l.keep === false ? -1 : i)).filter((i) => i >= 0);
  const ship = split(shipping, keptIdx.length);
  const disc = split(discount, keptIdx.length);
  return lines.map((l, i) => {
    const k = keptIdx.indexOf(i);
    return k < 0
      ? null
      : {
          price: gross[i],
          unit: round2(Number(l.price) + Number(l.tax || 0)),
          qty: Number(l.qty) || 1,
          shipping: ship[k],
          discount: disc[k],
        };
  });
}
