// Games page · its tables: the tabs (by BGG status), the view state kept while the app is open (reactive: the page's
// components re-render when it changes), the table's columns (sorting, filters) and the open game's inner tabs; small
// helpers shared by the page's components.
import { state } from "../../app/state.js";
import { reactive } from "../../core/vendor/reactivity.js";
import { norm, statusList, basesOf } from "./bgg.js";

// tabs by BGG status. Owned / Preordered / Previously owned don't overlap; Want to sell (BGG's "for trade")
// also shows games that are in Owned. edit: prices and order links can be changed; tiles: cost tiles.
export const st = (it, k) => !!it.status?.[k];
export const had = (it) => st(it, "own") || st(it, "preordered") || st(it, "prevowned");
export const TABS = [
  { id: "own", test: (it) => st(it, "own"), edit: true, tiles: true },
  {
    id: "preordered",
    test: (it) => !st(it, "own") && st(it, "preordered"),
    edit: true,
    tiles: true,
  },
  {
    id: "prevowned",
    test: (it) => !st(it, "own") && !st(it, "preordered") && st(it, "prevowned"),
    edit: true,
    tiles: true,
  },
  {
    id: "wishlist",
    test: (it) => !had(it) && (st(it, "wishlist") || st(it, "wanttobuy")),
    edit: false,
    tiles: false,
  },
  { id: "fortrade", test: (it) => st(it, "fortrade"), edit: false, tiles: true },
  {
    id: "other",
    test: (it) => !!it.inCollection && !had(it) && !["wishlist", "wanttobuy", "fortrade"].some((k) => st(it, k)),
    edit: false,
    tiles: false,
  },
  // your upgrades for no game in particular (sleeves, card holders, organizers…)
  { id: "universal", test: () => false, edit: true, tiles: true, universal: true },
];
export const tabOf = () => TABS.find((t) => t.id === view.tab) || TABS[0];

// kept while the app is open, so coming back to the page looks the same
export const view = reactive({
  tab: "own",
  q: "",
  sort: "name", // a column's id; the Game column sorts by `gameSort`
  gameSort: "name",
  desc: false,
  /** column id -> its filter's value: an array for a multi-choice filter, a string otherwise ("" = off) */
  filters: { status: [], bought: "", insert: "", total: "" },
  /** the column whose filter / sort menu is open */
  menu: null,
  viewMenu: false,
  /** open games (row keys) and the inner tab each shows */
  open: new Set(),
  inner: new Map(),
  currency: null,
});

/** The table's columns. sort: what clicking its name sorts by; filter: its funnel's choices. */
export const COLUMNS = [
  { id: "name" },
  { id: "status" },
  { id: "bought" },
  { id: "insert", align: "c" },
  { id: "total", align: "r" },
];
/** The Game column sorts by one of these (chosen in its menu). */
export const GAME_SORTS = ["name", "year", "plays", "designer"];
/**
 * Column filters. multi: several choices (any of them matches). editOnly: only on tabs with prices.
 * Bought: Without / With date, Total: Without / With price (or over / under the tab's average) – Without / With look
 * at the game and its expansions, upgrades and bundles.
 */
export const FILTERS = {
  status: { multi: true },
  bought: {
    editOnly: true,
    opts: ["without", "with"],
  },
  insert: {
    opts: ["yes", "no"],
  },
  total: {
    editOnly: true,
    opts: ["without", "with", "over", "under"],
  },
};
export const filterOn = (id) => {
  const v = view.filters[id];
  return Array.isArray(v) ? v.length > 0 : !!v;
};
export const clearFilter = (id) => (view.filters[id] = FILTERS[id].multi ? [] : "");
/**
 * A filter's choices: fixed, or (Status) the statuses the tab's games have. -> [[value, label]]: the label is BGG's
 * status name, or null for a fixed choice (its text is the component's label opt_<filter>_<value>).
 */
export const optsOf = (id, games) =>
  id === "status"
    ? [...new Map(games.flatMap((g) => statusList(g)).map((s) => [s.key, s.label]))]
    : FILTERS[id].opts.map((v) => [v, null]);
/** The filter exists on this tab (some only where there are prices). */
export const usable = (id) => !!FILTERS[id] && (!FILTERS[id].editOnly || tabOf().tiles);

/** The open game's inner tabs. */
export const INNER = ["bought", "materials", "insert", "names", "total"];

export const lacks = (it, what) => {
  const noPrice = !(it.paid && it.paid.price !== null && it.paid.price !== undefined && it.paid.price !== "");
  const noDate = !it.paid?.date;
  return what === "price" ? noPrice : what === "date" ? noDate : what === "either" ? noPrice || noDate : false;
};

/** Models made for a BGG entry: linked by id, or with the same game name. */
export function modelsFor(it) {
  const n = norm(it.name);
  return state.models.filter((m) => m.bggId === it.id || (!m.bggId && norm(m.game) === n));
}

export const bggUrl = (it) =>
  `https://boardgamegeek.com/${it.type === "expansion" ? "boardgameexpansion" : "boardgame"}/${it.id}`;

export function people(list, max = 2) {
  if (!list?.length) return null;
  return list.slice(0, max).join(", ") + (list.length > max ? ` +${list.length - max}` : "");
}

/** "14 Mar 2024" (or the text as it is when it isn't a date). */
export const niceDate = (d) => {
  const t = Date.parse(d);
  return isFinite(t)
    ? new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
    : d;
};

/**
 * Where an item is on this page ("#/games?show=kind:id": the Orders page's links): the tab and the row holding it – a
 * game's own row, an expansion's or your entry's under its game, a universal upgrade's on its tab. -> { tab, key } or null
 */
export function rowOfItem(db, choice) {
  const at = choice.indexOf(":");
  const kind = choice.slice(0, at);
  const id = choice.slice(at + 1);
  const tabFor = (it) => (TABS.find((t) => !t.universal && t.test(it)) || TABS.find((t) => t.id === "other")).id;
  let game = null;
  if (kind === "bgg") {
    const it = db.items[id];
    if (!it) return null;
    if (it.type !== "expansion") game = it;
    else {
      game = db.items[basesOf(it)[0]] || null;
      if (!game) return { tab: tabFor(it), key: `l:${it.id}` };
    }
  } else if (kind === "extra") {
    const x = db.extras?.[id];
    if (!x) return null;
    if (!x.baseId) return { tab: "universal", key: `u:${x.id}` };
    game = db.items[x.baseId] || null;
  } else if (kind === "bundle") game = db.items[db.bundles?.[id]?.baseId] || null;
  return game ? { tab: tabFor(game), key: `g:${game.id}` } : null;
}
