// Games page · its tables: the tabs (by BGG status), the view state kept while the app is open (reactive: the page's
// components re-render when it changes), the table's columns (sorting, filters) and the open game's inner tabs; small
// helpers shared by the page's components.
import { state } from "../../app/state.js";
import { features } from "../../app/reactive-state.js";
import { reactive } from "../../core/vendor/reactivity.js";
import { norm, statusList } from "./bgg.js";
import { homeOf, parentOf } from "./family.js";

// tabs by BGG status. Owned / Preordered / Previously owned don't overlap; Want to play and Want to sell (BGG's
// "for trade") also show games that are in another tab. edit: prices and order links can be changed; tiles: cost tiles.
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
  { id: "wanttoplay", test: (it) => st(it, "wanttoplay"), edit: false, tiles: false },
  { id: "fortrade", test: (it) => st(it, "fortrade"), edit: false, tiles: true },
  {
    id: "other",
    test: (it) =>
      !!it.inCollection && !had(it) && !["wishlist", "wanttobuy", "wanttoplay", "fortrade"].some((k) => st(it, k)),
    edit: false,
    tiles: false,
  },
  // your upgrades for no game in particular (sleeves, card holders, organizers…)
  { id: "universal", test: () => false, edit: true, tiles: true, universal: true },
];
/** Prices, dates, orders and bundles are shown (Settings › Features: Orders & prices). */
export const pricesOn = () => features().orders;
/** The open tab. With Orders & prices turned off no tab has cost tiles. */
export const tabOf = () => {
  const t = TABS.find((x) => x.id === view.tab) || TABS[0];
  return pricesOn() ? t : { ...t, tiles: false };
};

// kept while the app is open, so coming back to the page looks the same
export const view = reactive({
  tab: "own",
  q: "",
  sort: "name", // a column's id; the Game column sorts by `gameSort`
  gameSort: "name",
  ratingSort: "mine", // the Rating column sorts by your rating or BGG's average (RATING_SORTS)
  desc: false,
  /** column id -> its filter's value: an array for a multi-choice filter, a string otherwise ("" = off) */
  filters: { status: [], bought: "", insert: "", total: "" },
  /** the column whose filter / sort menu is open */
  menu: null,
  /** open games (row keys) and the inner tab each shows */
  open: new Set(),
  inner: new Map(),
  currency: null,
});

/**
 * The table's columns. sort: what clicking its name sorts by; filter: its funnel's choices. width: its share of the
 * row's grid; feature: the part of Graal it belongs to (Settings › Features: off, the column isn't there).
 */
export const COLUMNS = [
  { id: "name", width: "minmax(0, 1fr)" },
  { id: "status", width: "170px" },
  { id: "rating", align: "c", width: "76px" },
  { id: "bought", width: "112px", feature: "orders" },
  { id: "insert", align: "c", width: "54px", feature: "inserts" },
  { id: "total", align: "r", width: "128px", feature: "orders" },
];
/** The columns of the parts turned on. */
export const columns = () => {
  const f = features();
  return COLUMNS.filter((c) => !c.feature || f[c.feature]);
};
/** The row's grid (the header's too): the toggle, the cover, then the columns shown. */
export const gridColumns = () => ["18px", "64px", ...columns().map((c) => c.width)].join(" ");
/** The Game column sorts by one of these (chosen in its menu). */
export const GAME_SORTS = ["name", "year", "plays", "designer"];
/** The Rating column sorts by your rating or BGG's average (chosen in its menu). */
export const RATING_SORTS = ["mine", "bgg"];
/** Columns whose ⋯ menu picks what they sort by: the sorts, and the view field holding the one picked. */
export const SORT_MENUS = {
  name: { sorts: GAME_SORTS, field: "gameSort" },
  rating: { sorts: RATING_SORTS, field: "ratingSort" },
};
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
export const usable = (id) =>
  !!FILTERS[id] && (!FILTERS[id].editOnly || tabOf().tiles) && columns().some((c) => c.id === id);

/** The open game's inner tabs (General: what BGG says about the game; Stats: ratings, ranks and your plays). */
export const INNER = ["bought", "about", "materials", "insert", "names", "stats", "total"];
/** The inner tabs a part of Graal has (Settings › Features: off, the tab isn't there). */
const INNER_FEATURE = { total: "orders", insert: "inserts" };
export const innerOn = (id) => !INNER_FEATURE[id] || features()[INNER_FEATURE[id]];

export const lacks = (it, what) => {
  const noPrice = !(it.paid && it.paid.price !== null && it.paid.price !== undefined && it.paid.price !== "");
  const noDate = !it.paid?.date;
  return what === "price" ? noPrice : what === "date" ? noDate : what === "either" ? noPrice || noDate : false;
};

/** Models made for a BGG entry: linked by id, or with the same game name (none while Models is turned off). */
export function modelsFor(it) {
  if (!features().myModels) return [];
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
      const here = (g) => !!g.inCollection && tabFor(g) === tabFor(it);
      game = db.items[homeOf(db, it, here)] || null;
      if (!game) return { tab: tabFor(it), key: `l:${it.id}` };
    }
  } else if (kind === "extra") {
    const x = db.extras?.[id];
    if (!x) return null;
    if (!x.baseId) return { tab: "universal", key: `u:${x.id}` };
    game = db.items[x.baseId] || null;
  } else if (kind === "bundle") game = db.items[db.bundles?.[id]?.baseId] || null;
  if (!game) return null;
  // a game put under another one in the same tab is in that game's row
  const parent = parentOf(db, game);
  if (parent && tabFor(parent) === tabFor(game)) game = parent;
  return { tab: tabFor(game), key: `g:${game.id}` };
}
