// Games page · the filters on your games: a row's facts for filters.js, the choices each filter has on the open tab,
// turning them on (the column menus and the Filters panel change the same filters) and how they read (names, chips).
import { features } from "../../app/reactive-state.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { todayIso } from "../../core/text.js";
import { norm, statusList } from "./bgg.js";
import { FILTERS, emptyFilter, emptyFilters, isOn, problemOf, isChosen, withChoice, valuesOf } from "./filters.js";
import { view, tabOf, lacks, niceDate } from "./view.js";
import {
  tabGames,
  kidsOf,
  ownKidsOf,
  standalonesHere,
  familyBundles,
  lacksHere,
  paidOf,
  costOf,
  itemCost,
  tabStats,
  insertsFor,
  money,
} from "./games-data.js";

const labels = await moduleLabels(import.meta.url);

/** The most suggestions a searched filter shows. */
const MAX_FOUND = 20;

/** What presets are worked out from (filters.js presetRange). */
const now = () => ({
  today: todayIso(),
  get average() {
    return tabStats().average;
  },
});

/* ---------- which filters there are, and which are on ---------- */

/** The filter exists on this tab, with the parts of Graal turned on. */
export function usable(id) {
  const f = FILTERS[id];
  if (!f || (f.prices && !tabOf().tiles) || (f.feature && !features()[f.feature])) return false;
  return !tabOf().universal || !!f.own;
}
export const filterOn = (id) => isOn(id, view.filters[id]);
/** The filters that count on this tab now. */
export const filtersOn = () => Object.keys(FILTERS).filter((id) => usable(id) && filterOn(id));
/** Its amounts can be seen and typed: not while privacy hides prices (a filter that's on stays on). */
export const editable = (id) => usable(id) && !(FILTERS[id].type === "money" && features().privacy);

export const clearFilter = (id) => (view.filters[id] = emptyFilter(id));
export const clearFilters = () => (view.filters = emptyFilters());
export const chooseFilter = (id, choice, on) =>
  (view.filters[id] = withChoice(id, view.filters[id], choice, on, now()));
/** Typing a range takes the place of a choice ("Without date"). */
export const setFilterRange = (id, from, to) => (view.filters[id] = { pick: "", from, to });

/* ---------- choices ---------- */

/** How many of the tab's games have each value of a list filter: the most common first. */
function valueCounts(id) {
  /** @type {Map<string, number>} */
  const by = new Map();
  for (const g of tabGames()) for (const v of new Set(valuesOf(id, g))) by.set(v, (by.get(v) || 0) + 1);
  return [...by].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

/** A filter's choices on this tab: [{ value, label, on }] (none for one whose values are searched: findValues). */
export function choicesOf(id) {
  const { search, kind, picks = [], presets = [], type } = FILTERS[id];
  if (search || kind === "players") return [];
  let opts;
  if (id === "status")
    opts = [...new Map(tabGames().flatMap((g) => statusList(g).map((s) => [s.key, s.label])))].map(
      ([value, label]) => ({ value, label }),
    );
  else if (id === "language") opts = valueCounts(id).map(({ name }) => ({ value: name, label: name }));
  else {
    // no average to compare with before there are prices; hidden with the amounts
    const shown = type === "money" && (!editable(id) || !(tabStats().average > 0)) ? [] : presets;
    opts = [...picks, ...shown].map((value) => ({ value, label: labels[`opt_${id}_${value}`] }));
  }
  const at = now();
  return opts.map((o) => ({ ...o, on: isChosen(id, view.filters[id], o.value, at) }));
}

/** A searched filter's values matching a text, but the ones picked: [{ name, n (games of the tab with it) }]. */
export function findValues(id, q) {
  const words = norm(q).split(" ").filter(Boolean);
  return valueCounts(id)
    .filter((v) => !view.filters[id].includes(v.name) && words.every((w) => norm(v.name).includes(w)))
    .slice(0, MAX_FOUND);
}

/* ---------- a row's facts ---------- */

/** A game's row for filters.js `passes`: with its expansions, your entries and the games put under it. */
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
    get plays() {
      return family().reduce((a, x) => a + (Number(x.numplays) || 0), 0);
    },
    get lastPlayed() {
      return family().reduce((a, x) => ((x.lastPlayed || "") > a ? x.lastPlayed : a), "");
    },
  };
}

/** Something on its own (kind: "bgg", an expansion whose game is in another tab; "extra", a universal upgrade). */
export const itemFacts = (it, kind) => ({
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
    return itemCost(it, kind)?.total ?? null;
  },
});

/* ---------- words ---------- */

export const filterName = (id) => labels[`name_${id}`];
export const groupName = (id) => labels[`group_${id}`];
export const fitName = (how) => labels[`fit_${how}`];
/** What a range's numbers are in: the page's currency, minutes; "" for the rest. */
export const unitOf = (id) =>
  FILTERS[id].type === "money" ? view.currency : id === "playTime" ? labels.minutes : id === "weight" ? labels.of5 : "";

const amountText = (id, v) => {
  const { type } = FILTERS[id];
  if (type === "date") return niceDate(v);
  if (type === "money") return money(v, view.currency);
  return id === "playTime" ? `${v} ${labels.minutes}` : v;
};

/** What's wrong with what was typed in a filter: { text, at: its fields ("from", "to", "n") }; null when it's fine. */
export function filterProblem(id) {
  const p = problemOf(id, view.filters[id]);
  if (!p) return null;
  const key = p.kind === "order" && FILTERS[id].type === "date" ? "orderDate" : p.kind;
  return { text: format(labels[`problem_${key}`], { n: p.limit }), at: p.at };
}

/** What a filter is set to, as its chip says it: "This year", "from 100 PLN", "4 · best". */
export function filterText(id) {
  const v = view.filters[id];
  if (id === "status") {
    const names = new Map(tabGames().flatMap((g) => statusList(g).map((s) => [s.key, s.label])));
    return v.map((k) => names.get(k) || k).join(", ");
  }
  if (Array.isArray(v)) return v.join(", ");
  if (FILTERS[id].kind === "players") return format(labels.playersText, { n: v.n, how: fitName(v.how) });
  const at = now();
  const choice = [...(FILTERS[id].picks || []), ...(FILTERS[id].presets || [])].find((c) => isChosen(id, v, c, at));
  if (choice) return labels[`opt_${id}_${choice}`];
  const [from, to] = [v.from, v.to].map((x) => x && amountText(id, x));
  return from && to ? `${from} – ${to}` : format(from ? labels.fromText : labels.toText, { v: from || to });
}
