// @ts-check
// Site profiles for the order-capture panel: where a shop puts each value, taught by picking them on the page.
// A profile has layouts (fallbacks: an order page may look different, e.g. one seller vs several); the first
// layout that finds products is used, and anything it can't find comes from the default reader (lib/order.js).
//
// profile = { host, name, updated, layouts: [layout], exclude?: [{ sel, label }] (blocks of the page that aren't the
//   order: capture/exclusions.js) }
// layout  = { id, name,
//   item:   { container, name, local (the name in your other language), bundleName, price, qty, tax, members: { unit, name, inside } }   (CSS selectors; the parts are
//           relative to the container, written with ":scope"),
//   fields: { total | shipping | tax | discount | date: { sel, label, sample } } }
// shop.js applies a layout to the page (`applyLayout`) and sends back raw texts: readWithProfile parses them.
import { parseMoney, allMoney, parseDate, readItem } from "./reader/index.js";
import { newId } from "../../core/id.js";

export const ITEM_PARTS = ["name", "local", "bundleName", "variant", "price", "qty", "tax"];
export const FIELDS = ["total", "shipping", "tax", "discount", "date"];

/** "https://www.allegro.pl/moje-allegro/…" -> "allegro.pl" (a profile is per site). */
export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export const newLayout = (n = 1) => ({
  id: `${newId("l")}${n}`,
  name: `Layout ${n}`,
  item: {},
  fields: {},
});
export const newProfile = (host) => ({ host, name: host, updated: "", layouts: [newLayout(1)] });

/** Two copies of the profiles (the config folder's shops.json, chrome.storage): per site the newer one wins; deletions are kept as `{ deleted: true }`. */
export function mergeProfiles(a = {}, b = {}) {
  const out = { ...a };
  for (const [h, p] of Object.entries(b || {}))
    if (!out[h] || String(p.updated || "") > String(out[h].updated || "")) out[h] = p;
  return out;
}

/** The value after a label in the page's text lines ("Razem" -> "84,50 zł"): the label's line or the next 3. */
export function valueByLabel(lines, label, kind = "money") {
  const want = String(label || "")
    .trim()
    .toLowerCase();
  if (!want) return null;
  const at = (lines || []).findIndex((l) => String(l).trim().toLowerCase().startsWith(want));
  if (at < 0) return null;
  for (let j = at; j < Math.min(lines.length, at + 4); j++) {
    const rest = j === at ? String(lines[j]).slice(want.length) : lines[j];
    const v = parseField(kind, rest);
    if (v) return v;
  }
  return null;
}

// a summary value: its last amount ("14,99 zł 0,00 zł": the crossed-out one comes first)
function parseField(kind, text) {
  if (text == null) return null;
  if (kind === "date") return parseDate(text);
  return allMoney(text).pop() || null;
}

const firstLine = (t) =>
  String(t || "")
    .split(/\n+/)
    .map((x) => x.trim())
    .find(Boolean) || "";

/** One product from a layout's raw texts; parts it couldn't find come from the default reading of its block. */
function itemFrom(raw) {
  const block = raw.lines?.length ? readItem({ lines: raw.lines }) : null;
  const name = firstLine(raw.name) || block?.name;
  const price = parseMoney(raw.price) || (block ? { amount: block.price, currency: block.currency } : null);
  if (!name || !price) return null;
  let qty = null;
  const q = String(raw.qty || "").match(/\d+/);
  if (q) qty = Number(q[0]);
  qty ??= Number(String(raw.price || "").match(/^\s*(\d+)\s*[x×]\s/i)?.[1]) || block?.qty || 1;
  const tax = raw.tax != null ? (parseMoney(raw.tax)?.amount ?? 0) : block?.tax || 0;
  const members = (raw.members || []).map(firstLine).filter(Boolean);
  const local = firstLine(raw.local);
  const variant =
    raw.variant != null
      ? String(raw.variant)
          .split(/\n+/)
          .map((x) => x.trim())
          .filter(Boolean)
          .join(", ")
      : block?.variant || "";
  const bundleName = firstLine(raw.bundleName);
  return {
    name,
    qty,
    price: price.amount,
    tax,
    currency: price.currency,
    ...(local ? { local } : {}),
    ...(variant ? { variant } : {}),
    ...(members.length || bundleName ? { bundle: true, members, ...(bundleName ? { bundleName } : {}) } : {}),
  };
}

/**
 * The order read with a layout: raw = shop.js `applyLayout` result { items: [{ lines, name, price, qty, tax, members }],
 * fields: { total: text | null, … } }. base = the default reading (readOrder), used for whatever the layout
 * doesn't find. -> { order (readOrder's shape), found (products came from the layout), used: { products, total, … : "profile" | "label" | "default" } }
 */
export function readWithProfile(raw, layout, snapshot, base) {
  const used = {};
  let items = (raw?.items || []).map(itemFrom).filter(Boolean);
  const found = items.length > 0;
  used.products = found ? "profile" : "default";
  if (!found) items = base.items;
  const summary = { ...base.summary };
  let date = base.date;
  let dateOr = base.dateOr ?? null;
  for (const f of FIELDS) {
    const rule = layout?.fields?.[f];
    if (!rule) {
      used[f] = "default";
      continue;
    }
    let v = parseField(f === "date" ? "date" : "money", raw?.fields?.[f]);
    used[f] = v ? "profile" : "default";
    if (!v && rule.label) {
      v = valueByLabel(snapshot?.lines, rule.label, f === "date" ? "date" : "money");
      if (v) used[f] = "label";
    }
    if (!v) continue;
    if (f === "date") [date, dateOr] = [v, null];
    else summary[f] = v;
  }
  // an order-wide tax added on top (no tax per product): spread over the products by their price
  if (layout?.fields?.tax && used.tax !== "default" && summary.tax && !items.some((i) => i.tax)) {
    const gross = items.reduce((a, i) => a + i.price * (i.qty || 1), 0);
    if (gross > 0)
      items = items.map((i) => ({ ...i, tax: Math.round(((summary.tax.amount * i.price) / gross) * 100) / 100 }));
  }
  const counts = {};
  for (const x of [...items.map((i) => i.currency), ...Object.values(summary).map((s) => s?.currency)].filter(Boolean))
    counts[x] = (counts[x] || 0) + 1;
  const currency = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || base.currency;
  // the project (a pledge page's title) is the page's, not a layout's
  return {
    order: { items, summary, date, dateOr, currency, project: base.project ?? null },
    found: found || FIELDS.some((f) => used[f] !== "default"),
    used,
  };
}

/** What a profile leaves out of the page: the blocks' selectors. */
export const excludedBy = (prof) => (prof?.exclude || []).map((x) => x.sel);

/** Does a profile say where values are (not only what to leave out)? */
export const profileTaught = (prof) => !!prof?.layouts?.some(layoutTaught);

/** Does a layout know anything yet (products or a value)? */
export const layoutTaught = (l) => !!(l?.item?.container || FIELDS.some((f) => l?.fields?.[f]));
