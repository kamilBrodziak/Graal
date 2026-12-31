// @ts-check
// "Recheck all orders" (Orders page): each order page read again (snapshot.js + readOrder) and compared with what
// was saved from it. Pure: the Orders page does the tabs, this says what differs.
import { cleanName, taxOnTop } from "./reader/index.js";
import { similar, overlapScore } from "./capture/catalog.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

const r2 = (x) => Math.round(Number(x) * 100) / 100;
const nameScore = (line, s) =>
  Math.max(
    ...[s.name, ...Object.values(s.names || {})]
      .filter(Boolean)
      .map((n) => Math.max(similar(cleanName(line), n), overlapScore(line, n))),
  );

/**
 * order: readOrder's result. saved: [{ kind, id, name, names, price (what was saved: tax included, its discount not off),
 * currency, date }] saved with this order link. opts.shippingTaxRate: % for net shipping when the page has no VAT line.
 * -> { readable, check: { counted, total, ok } | null, pairs: [{ line, saved, gross, priceDiff }], newOnPage: [lines],
 *      notOnPage: [saved], missingDates: [saved] (no date saved, the page has one), date }
 */
export function compareOrder(order, saved, opts = {}) {
  const items = order?.items || [];
  const readable = items.length > 0 || !!order?.summary?.total;
  const tt = taxOnTop(order);
  const gross = items.reduce((a, i) => a + (Number(i.price) + Number(i.tax || 0)) * (Number(i.qty) || 1), 0);
  const ship = (Number(order?.summary?.shipping?.amount) || 0) + (Number(order?.summary?.fee?.amount) || 0);
  const shipT = tt ? ship + (tt.shippingTax ?? (ship * (opts.shippingTaxRate ?? 23)) / 100) : ship;
  const disc = Math.abs(Number(order?.summary?.discount?.amount) || 0) * (tt ? 1 + tt.rate : 1);
  const total = order?.summary?.total?.amount;
  const counted = r2(gross - disc + shipT);
  // (delivery in another currency than the products: not a plain sum)
  const shipCur = order?.summary?.shipping?.currency;
  const mixed = !!(ship && shipCur && order.currency && shipCur !== order.currency);
  const check =
    total != null && items.length && !mixed ? { counted, total, ok: Math.abs(counted - total) <= 0.05 } : null;

  // pair page lines with saved items: by name (any language), else a unique equal price
  const free = [...saved];
  const pairs = [];
  const newOnPage = [];
  for (const line of items) {
    const g = r2((Number(line.price) + Number(line.tax || 0)) * (Number(line.qty) || 1));
    const best = free.map((s) => ({ s, sc: nameScore(line.name, s) })).sort((a, b) => b.sc - a.sc)[0];
    const byPrice = free.filter((s) => Math.abs(Number(s.price) - g) <= 0.02);
    const s = best && best.sc >= 0.55 ? best.s : byPrice.length === 1 ? byPrice[0] : null;
    if (!s) {
      newOnPage.push(line);
      continue;
    }
    free.splice(free.indexOf(s), 1);
    // both are full prices: the order's discount is on the order
    pairs.push({ line, saved: s, gross: g, priceDiff: s.price == null ? null : r2(Number(s.price) - g) });
  }
  const date = order?.date || "";
  return {
    readable,
    check,
    pairs,
    newOnPage,
    notOnPage: free,
    missingDates: date ? saved.filter((s) => !s.date) : [],
    date,
  };
}

// a sign-in page instead of the order, a page that's gone
const SIGN_IN =
  /(zaloguj|logowanie|sign ?in|log ?in|login|anmelden|nie jesteś zalogowany|you must be logged in|hasło|password)/i;
const GONE = /(404|nie znaleziono|not found|page doesn'?t exist|strona nie istnieje|no longer available)/i;

/**
 * Why an order page gave nothing to read: { kind: "signin" | "moved" | "gone" | "unknown", text } (what to do).
 * @param {{ lines?: string[] }} snap the page as read @param {string} url the saved link @param {string} finalUrl where it ended up
 */
export function unreadableReason(snap, url, finalUrl) {
  const text = (snap?.lines || []).slice(0, 200).join(" ");
  let host = "";
  let moved = false;
  try {
    const a = new URL(url);
    const b = new URL(finalUrl || url);
    host = a.hostname.replace(/^www\./, "");
    moved = a.hostname !== b.hostname || a.pathname.replace(/\/+$/, "") !== b.pathname.replace(/\/+$/, "");
    if (SIGN_IN.test(b.pathname + b.search)) return { kind: "signin", text: format(labels.signIn, { host }) };
  } catch {}
  if (SIGN_IN.test(text) && text.length < 6000) return { kind: "signin", text: format(labels.signInPage, { host }) };
  if (GONE.test(text)) return { kind: "gone", text: labels.gone };
  if (moved)
    return {
      kind: "moved",
      text: format(labels.moved, { url: String(finalUrl).slice(0, 80) }),
    };
  return { kind: "unknown", text: labels.unknown };
}
