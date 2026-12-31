// Orders page · the filters on your orders (`filters`: app/page-filters.js – the column menus and the Filters panel
// change the same ones): an order's facts for filters.js, the choices; and the orders the page shows.
import { pageFilters } from "../../app/page-filters.js";
import { dataVersion } from "../../app/reactive-state.js";
import { norm } from "../../core/search.js";
import { moduleLabels } from "../../core/ui/component/labels.js";
import { ordersOf } from "./data.js";
import { CONTENTS, FILTERS, GROUPS, TESTS } from "./filters.js";
import {
  view,
  raw,
  allNamesOf,
  inCurrency,
  itemsOf,
  loadRates,
  paidOf,
  problemsOf,
  productsOf,
  shippingOf,
  shopOf,
} from "./orders-data.js";

const labels = await moduleLabels(import.meta.url);

const cents = (n) => Math.round(n * 100) / 100;
const currencyOf = (o) => (o.currency || "PLN").toUpperCase();
/** What an item of an order is (CONTENTS); "" for one that's gone. */
function contentOf({ m, it }) {
  if (!it) return "";
  if (m.kind === "bundle") return "bundle";
  if (m.kind === "extra") return it.kind === "upgrade" ? "upgrade" : "expansion";
  return it.type === "expansion" ? "expansion" : "game";
}

/** An order's row for filters.js TESTS. */
const factsOf = (o) => ({
  date: o.date || "",
  shop: shopOf(o),
  get paid() {
    return cents(inCurrency(paidOf(o), o));
  },
  get shipping() {
    return cents(inCurrency(shippingOf(o), o));
  },
  shippingUnset: !!o.shippingUnset,
  currency: currencyOf(o),
  get contents() {
    return itemsOf(o).map(contentOf);
  },
  items: (o.items || []).length,
  get preorder() {
    return itemsOf(o).some(({ it }) => it?.status?.preordered && !it.status.own);
  },
});

/** A list filter's values with how many orders have each, the most common first (what's in an order: always the same). */
function values(id) {
  if (id === "contents") return CONTENTS.map((value) => ({ value }));
  const by = new Map();
  for (const o of ordersOf(raw())) {
    const v = id === "shop" ? shopOf(o) : currencyOf(o);
    by.set(v, (by.get(v) || 0) + 1);
  }
  return [...by].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value));
}

let memo = { at: "", value: 0 };
/** What an order cost you on average, in the page's currency (the ones with prices). */
function average() {
  const at = `${dataVersion.value}|${view.currency}`;
  if (memo.at === at) return memo.value;
  const paid = ordersOf(raw())
    .map((o) => inCurrency(paidOf(o), o))
    .filter((n) => n > 0);
  memo = { at, value: paid.length ? paid.reduce((a, n) => a + n, 0) / paid.length : 0 };
  return memo.value;
}

export const filters = pageFilters({
  id: "orders",
  defs: FILTERS,
  groups: GROUPS,
  view,
  labels,
  tests: TESTS,
  values,
  valueName: (id, value) => (id === "contents" ? labels[`contents_${value}`] : value || labels.noShop),
  average,
  currency: {
    get: () => view.currency || "PLN",
    set: (c) => {
      view.currency = c;
      loadRates();
    },
  },
});

/* ---------- the orders shown ---------- */

/** Every typed word somewhere in the texts (any case, accents or not: "zamki" finds "Zamki"). */
const hasWords = (texts, words) => {
  const t = norm(texts.filter(Boolean).join(" | "));
  return words.every((w) => t.includes(w));
};

/** The orders the filters and the search leave (the tabs and the tiles count these). */
export function filtered() {
  const words = norm(view.q).split(" ").filter(Boolean);
  const passes = filters.matcher();
  return ordersOf(raw()).filter(
    (o) => passes(factsOf(o)) && (!words.length || hasWords([o.shop, o.name, o.url, ...allNamesOf(o)], words)),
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
  const inTab = {
    problems: (o) => (o.items || []).length && problemsOf(o).length,
    unfinished: (o) => o.unfinished,
  }[view.tab];
  const list = inTab ? all.filter(inTab) : all;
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
