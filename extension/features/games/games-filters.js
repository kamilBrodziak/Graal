// Games page · the filters on your games: a row's facts for filters.js, the choices each filter has on the open tab and
// the page's filters (`filters`: app/page-filters.js – the column menus and the Filters panel change the same ones).
import { pageFilters } from "../../app/page-filters.js";
import { dataVersion } from "../../app/reactive-state.js";
import { moduleLabels } from "../../core/ui/component/labels.js";
import { statusList } from "./bgg.js";
import { SLEEVED, sleevedState } from "./cards.js";
import { FILTERS, GROUPS, SALE_HOW, TESTS, valuesOf } from "./filters.js";
import { soldHere, soldOf } from "./sold.js";
import { view, tabOf, lacks } from "./view.js";
import {
  raw,
  tabGames,
  kidsOf,
  ownKidsOf,
  standalonesHere,
  familyBundles,
  lacksHere,
  loadRates,
  paidOf,
  costOf,
  itemCost,
  tabStats,
  insertsFor,
  isExtra,
  sleeveless,
  showSleeves,
} from "./games-data.js";

const labels = await moduleLabels(import.meta.url);

/** A filter on what only BGG's API tells -> a game that has it. */
const FROM_API = {
  mechanic: (it) => it.mechanics?.length,
  category: (it) => it.categories?.length,
  designer: (it) => it.designers?.length,
  lastPlayed: (it) => it.lastPlayed,
};
let known = { at: -1, ids: new Set() };
/** Some game has what the filter is about: a collection from a CSV export has no designers, for one. */
function hasData(id) {
  if (!FROM_API[id]) return true;
  if (known.at !== dataVersion.value) {
    const items = Object.values(raw().items);
    known = { at: dataVersion.value, ids: new Set(Object.keys(FROM_API).filter((k) => items.some(FROM_API[k]))) };
  }
  return known.ids.has(id);
}

/** The filter counts on the open tab. */
function here(id) {
  const f = FILTERS[id];
  if (f.prices && !tabOf().tiles) return false;
  if (!hasData(id)) return false;
  if (id === "sleeves" && !showSleeves()) return false;
  if (["sale", "soldOn"].includes(id) && !soldHere()) return false;
  return !tabOf().universal || !!f.own;
}

/** A list filter's values on this tab: the statuses, else the most common first with how many games have each. */
function values(id) {
  if (id === "status")
    return [...new Set(tabGames().flatMap((g) => statusList(g).map((s) => s.key)))].map((value) => ({ value }));
  if (id === "sale") return SALE_HOW.map((value) => ({ value }));
  if (id === "sleeves") return SLEEVED.map((value) => ({ value }));
  /** @type {Map<string, number>} */
  const by = new Map();
  for (const g of tabGames()) for (const v of new Set(valuesOf(id, g))) by.set(v, (by.get(v) || 0) + 1);
  return [...by].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value));
}

export const filters = pageFilters({
  id: "games",
  defs: FILTERS,
  groups: GROUPS,
  view,
  labels,
  tests: TESTS,
  valuesOf: (id, row) => valuesOf(id, row.item),
  here,
  values,
  valueName: (id, value) => {
    if (id === "status") return statusList({ status: { [value]: true } })[0]?.label || value;
    return ["sale", "sleeves"].includes(id) ? labels[`${id}_${value}`] : value;
  },
  average: () => tabStats().average,
  currency: {
    get: () => view.currency,
    set: (c) => {
      view.currency = c;
      loadRates();
    },
  },
});

/* ---------- a row's facts ---------- */

/** A game's row for filters.js TESTS: with its expansions, your entries and the games put under it. */
export function gameFacts(g) {
  const lacking = (what) =>
    [g, ...kidsOf(g)].some((it) => lacksHere(it, what)) ||
    (tabOf().edit ? familyBundles(g) : []).some((b) => lacks(b, what));
  const family = () => [g, ...standalonesHere(g)];
  return {
    item: g,
    get statuses() {
      return statusList(g).map((s) => s.key);
    },
    get insert() {
      return insertsFor(g).length > 0;
    },
    get sleeved() {
      return sleevedState([g, ...kidsOf(g)].filter((it) => !isExtra(it) && !sleeveless(it)));
    },
    get expansions() {
      return family().some((x) => ownKidsOf(x).some((k) => k.type === "expansion" || k.kind === "expansion"));
    },
    get date() {
      return paidOf(g)?.date || "";
    },
    get lacksDate() {
      return lacking("date");
    },
    get lacksPrice() {
      return lacking("price");
    },
    get total() {
      const c = costOf(g);
      return c.count ? c.total : null;
    },
    get sale() {
      return soldOf(g, true);
    },
    get plays() {
      return family().reduce((a, x) => a + (Number(x.numplays) || 0), 0);
    },
    get lastPlayed() {
      return family().reduce((a, x) => ((x.lastPlayed || "") > a ? x.lastPlayed : a), "");
    },
  };
}

/** Something on its own (its game is in another tab; a universal upgrade). */
export const itemFacts = (it) => ({
  item: it,
  get date() {
    return paidOf(it)?.date || "";
  },
  get lacksDate() {
    return lacksHere(it, "date");
  },
  get lacksPrice() {
    return lacksHere(it, "price");
  },
  get total() {
    return itemCost(it)?.total ?? null;
  },
  get sale() {
    return soldOf(it);
  },
});
