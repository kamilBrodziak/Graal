// The filters of a page of the Graal tab (Games, Orders, Plays, Models): which are on and changing them, their choices
// and words, and the saved sets (settings.json `filterSets`). What a filter can hold and which rows pass is
// core/filters.js; <g-filter-panel> draws what pageFilters() returns, the pages' column menus use it too.
//
// A saved set: { id, page, name, filters: { <filter id>: its value }, currency? (what its amounts are in) }. What a set
// names that Graal no longer has is left out when it's shown and applied (readFilters); the file keeps it.
import { rs, features, priv, plain } from "./reactive-state.js";
import { saveSettings } from "./state.js";
import { autosave } from "../core/data/autosave.js";
import { newId } from "../core/id.js";
import { norm } from "../core/search.js";
import { todayIso } from "../core/text.js";
import { fmtDate } from "../core/ui/dom.js";
import { moduleLabels, format } from "../core/ui/component/labels.js";
import { formatMoney } from "../features/games/costs.js";
import {
  emptyFilter,
  emptyFilters,
  isChosen,
  isOn,
  matcher,
  problemOf,
  readFilters,
  resolved,
  withChoice,
} from "../core/filters.js";

const words = await moduleLabels(import.meta.url);

/** The most suggestions a searched filter shows. */
const MAX_FOUND = 20;

const persist = autosave(saveSettings);

/** An amount someone typed, not a choice: it's in the page's currency. */
const typedAmount = (def, v) => def.type === "money" && !!(v.from || v.to);

/**
 * @param {object} page
 * @param {string} page.id the page, as its saved sets name it
 * @param {Record<string, import("../core/filters.js").Def>} page.defs
 * @param {{ id: string, filters: string[] }[]} page.groups the panel's categories
 * @param {{ filters: Record<string, any> }} page.view the page's view (reactive): `filters` holds the values
 * @param {Record<string, string>} page.labels name_<filter>, group_<category>, opt_<filter>_<choice>, unit_<filter>?
 * @param {Record<string, any>} page.tests matcher's
 * @param {(id: string, row: any) => string[]} [page.valuesOf] matcher's
 * @param {(id: string) => boolean} [page.here] the filter counts now (on the open tab); one that doesn't stays set
 * @param {(id: string) => { value: string, label?: string, n?: number }[]} [page.values] the values a list filter can
 *   have in the page's data, in the order to show them
 * @param {(id: string, value: string) => string} [page.valueName] a list value's words
 * @param {() => number} [page.average] the average the "over / under the average" choices compare with
 * @param {{ get: () => string, set: (c: string) => void }} [page.currency] what the page's amounts are in
 * @param {() => void} [page.changed] after any change
 */
export function pageFilters({
  id: pageId,
  defs,
  groups,
  view,
  labels,
  tests,
  valuesOf,
  here = () => true,
  values = () => [],
  valueName = (id, value) => value,
  average = () => 0,
  currency,
  changed = () => {},
}) {
  const ids = Object.keys(defs);
  const now = () => ({
    today: todayIso(),
    get average() {
      return average();
    },
  });
  const set = (filters) => {
    view.filters = filters;
    changed();
  };
  const put = (id, v) => set({ ...view.filters, [id]: v });

  /* ---------- which there are, which are on ---------- */

  /** The filter's part of Graal is turned on. */
  const exists = (id) => !!defs[id] && (!defs[id].feature || !!features()[defs[id].feature]);
  const usable = (id) => exists(id) && here(id);
  /** Its amounts can be seen and typed: not while privacy hides prices (a filter that's on stays on). */
  const editable = (id) => usable(id) && !(defs[id].type === "money" && features().privacy);
  const on = (id) => usable(id) && isOn(defs[id], view.filters[id], now());
  const onIds = () => ids.filter(on);

  /* ---------- words ---------- */

  const name = (id) => labels[`name_${id}`];
  const optionName = (id, choice) =>
    `opt_${id}_${choice}` in labels ? labels[`opt_${id}_${choice}`] : words[`opt_${choice}`];
  /** What a range's numbers are in: the page's currency, minutes; "" for the rest. */
  const unit = (id) =>
    defs[id].type === "money" ? currency?.get() || "" : `unit_${id}` in labels ? labels[`unit_${id}`] : "";
  const amount = (id, v, cur) => {
    if (defs[id].type === "date") return fmtDate(v);
    if (defs[id].type === "money") return priv(formatMoney(v, cur));
    return unit(id) ? `${v} ${unit(id)}` : v;
  };
  /** What a value says, as a chip and a saved set's summary do: "This year", "from 100 PLN", "4 · best". */
  const textOf = (id, v, cur = currency?.get() || "") => {
    if (Array.isArray(v)) return v.map((x) => valueName(id, x)).join(", ");
    if (defs[id].kind === "players") return format(words.playersText, { n: v.n, how: words[`how_${v.how}`] });
    if (v.pick) return optionName(id, v.pick);
    const [from, to] = [v.from, v.to].map((x) => x && amount(id, x, cur));
    return from && to ? `${from} – ${to}` : format(from ? words.fromText : words.toText, { v: from || to });
  };

  const problem = (id) => {
    const p = problemOf(defs[id], view.filters[id]);
    if (!p) return null;
    const key = p.kind === "order" && defs[id].type === "date" ? "orderDate" : p.kind;
    return { text: format(words[`problem_${key}`], { n: p.limit }), at: p.at };
  };

  /** A filter's from – to as fields show it (a preset's dates or amounts filled in), what they allow and what's wrong. */
  const range = (id) => {
    const { type, min, max, step } = defs[id];
    const { from, to } = resolved(defs[id], view.filters[id], now());
    return { from, to, type: type === "date" ? "date" : "number", min, max, step, problem: problem(id) };
  };

  /** Every value a list filter can have now, as a column's menu lists them: [{ value, label, on, count? }]. */
  const options = (id) =>
    values(id).map((x) => ({
      value: x.value,
      label: x.label ?? valueName(id, x.value),
      count: x.n,
      on: isChosen(view.filters[id], x.value),
    }));

  /** A filter's choices: [{ value, label, on, count? }] (none for one whose values are searched: find). */
  const choices = (id) => {
    const { kind, search, picks = [], presets = {}, type } = defs[id];
    if (search || kind === "players") return [];
    const v = view.filters[id];
    if (kind === "list") return options(id);
    const at = now();
    // (no average to compare with before there are prices; amounts hidden by privacy give nothing away)
    const ready = type === "money" && !editable(id) ? [] : Object.keys(presets).filter((p) => presets[p](at));
    return [...picks, ...ready].map((value) => ({ value, label: optionName(id, value), on: isChosen(v, value) }));
  };

  /** A searched filter's values matching a text, but the ones picked: [{ value, name, n }]. */
  const find = (id, q) => {
    const typed = norm(q).split(" ").filter(Boolean);
    return values(id)
      .map((x) => ({ value: x.value, name: x.label ?? valueName(id, x.value), n: x.n }))
      .filter((x) => !view.filters[id].includes(x.value) && typed.every((w) => norm(x.name).includes(w)))
      .slice(0, MAX_FOUND);
  };

  /* ---------- saved sets ---------- */

  const allSets = () => (Array.isArray(rs.settings.filterSets) ? rs.settings.filterSets : []);
  const mine = () => allSets().filter((s) => s?.page === pageId && s.id);
  /** A set's filters Graal has now, of the parts turned on. */
  const filtersOf = (s) =>
    Object.fromEntries(Object.entries(readFilters(defs, s.filters)).filter(([id]) => exists(id)));
  const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const setNamed = (text) => mine().find((s) => sameName(s.name, text));
  const keep = (list) => {
    rs.settings.filterSets = plain(list);
    persist();
  };

  /** The page's saved sets: [{ id, name, parts: [{ id, label, text }] (none: nothing of it is left) }]. */
  const sets = () =>
    mine().map((s) => ({
      id: s.id,
      name: s.name,
      parts: Object.entries(filtersOf(s)).map(([id, v]) => ({
        id,
        label: name(id),
        text: textOf(id, v, s.currency || currency?.get()),
      })),
    }));

  /** Keep what's on now as a set; a set with the same name is replaced. */
  const saveSet = (title) => {
    const saved = Object.fromEntries(onIds().map((id) => [id, copyOf(view.filters[id])]));
    if (!title.trim() || !Object.keys(saved).length) return;
    const old = setNamed(title);
    const inCurrency = Object.entries(saved).some(([id, v]) => typedAmount(defs[id], v));
    const made = {
      id: old?.id || newId("fs"),
      page: pageId,
      name: title.trim(),
      filters: saved,
      ...(inCurrency && currency ? { currency: currency.get() } : {}),
    };
    keep(old ? allSets().map((s) => (s?.id === old.id ? made : s)) : [...allSets(), made]);
  };

  /** A set's filters take the place of the ones that are on. */
  const applySet = (id) => {
    const s = mine().find((x) => x.id === id);
    if (!s) return;
    const saved = copyOf(filtersOf(s));
    // its amounts mean what they did when it was saved
    if (s.currency && currency && Object.entries(saved).some(([f, v]) => typedAmount(defs[f], v)))
      currency.set(s.currency);
    set({ ...emptyFilters(defs), ...saved });
  };

  return {
    defs,
    /** The panel's categories with a filter to show: [{ id, label, filters, on (how many are) }]. */
    groups: () =>
      groups
        .map((g) => ({
          id: g.id,
          label: labels[`group_${g.id}`],
          filters: g.filters.filter(editable),
          on: g.filters.filter(on).length,
        }))
        .filter((g) => g.filters.length),
    usable,
    editable,
    on,
    onIds,
    value: (id) => view.filters[id],
    name,
    unit,
    howName: (how) => words[`how_${how}`],
    valueName,
    range,
    problem,
    options,
    choices,
    find,
    /** The filters that are on, as <g-filter-chips> shows them. */
    chips: () => onIds().map((id) => ({ id, label: name(id), text: textOf(id, view.filters[id]) })),
    /** A test for the page's rows: every filter that's on. */
    matcher: () => matcher({ defs, tests, valuesOf }, view.filters, onIds(), now()),
    choose: (id, choice, isOnNow) => put(id, withChoice(defs[id], view.filters[id], choice, isOnNow)),
    /** Typing a range takes the place of a choice ("Without date"). */
    setRange: (id, from, to) => put(id, { pick: "", from, to }),
    setPlayers: (id, patch) => put(id, { ...view.filters[id], ...patch }),
    clear: (id) => put(id, emptyFilter(defs[id])),
    clearAll: () => set(emptyFilters(defs)),
    sets,
    setNamed,
    saveSet,
    applySet,
    removeSet: (id) => keep(allSets().filter((s) => s?.id !== id)),
  };
}

/** A copy of saved data that shares nothing with it (it may be reactive: structuredClone takes no proxies). */
const copyOf = (v) => JSON.parse(JSON.stringify(v));
