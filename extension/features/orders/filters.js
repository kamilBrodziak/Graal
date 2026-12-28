// @ts-check
// Orders page · the filters: what each one holds and which orders pass (pure; core/filters.js has the kinds and how they
// work, orders-filters.js gives the orders' facts and the words).
import { AVERAGE_PRESETS, DATE_PRESETS, inRange } from "../../core/filters.js";

/** What an order's items can be. */
export const CONTENTS = ["game", "expansion", "upgrade", "bundle"];

/** @type {Record<string, import("../../core/filters.js").Def>} */
export const FILTERS = {
  date: { kind: "range", type: "date", picks: ["without"], presets: DATE_PRESETS },
  shop: { kind: "list", search: true },
  paid: { kind: "range", type: "money", min: 0, step: "any", presets: AVERAGE_PRESETS },
  shipping: { kind: "range", type: "money", min: 0, step: "any", picks: ["free", "unset"] },
  currency: { kind: "list" },
  contents: { kind: "list", values: CONTENTS },
  items: { kind: "range", type: "number", min: 0, step: 1, whole: true },
  preorder: { kind: "range", picks: ["yes", "no"] },
};

/** The Filters panel's categories: one is shown at a time. */
export const GROUPS = [
  { id: "order", filters: ["date", "shop"] },
  { id: "amounts", filters: ["paid", "shipping", "currency"] },
  { id: "items", filters: ["contents", "items", "preorder"] },
];

/**
 * What the filters look at in an order; orders-filters.js works each out only when a filter asks. Amounts are in the
 * page's currency.
 * @typedef {{ date: string, shop: string, paid: number, shipping: number, shippingUnset: boolean, currency: string,
 *   contents: string[], items: number, preorder: boolean }} Row
 */

/** @type {Record<string, (v: any, row: Row) => boolean>} */
export const TESTS = {
  date: (v, row) => (v.pick ? !row.date : inRange(row.date, v)),
  shop: (v, row) => v.includes(row.shop),
  paid: (v, row) => inRange(row.paid, v),
  shipping: (v, row) => {
    if (v.pick === "unset") return row.shippingUnset;
    // shipping nobody set isn't free, or any other amount
    if (row.shippingUnset) return false;
    return v.pick ? row.shipping === 0 : inRange(row.shipping, v);
  },
  currency: (v, row) => v.includes(row.currency),
  contents: (v, row) => row.contents.some((x) => v.includes(x)),
  items: (v, row) => inRange(row.items, v),
  preorder: (v, row) => row.preorder === (v.pick === "yes"),
};
