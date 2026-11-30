// Games page · its tables: the tabs (by BGG status), the view state kept while the app is open, the table's columns
// (sorting, filters) and the open game's inner tabs; small helpers shared by the page's parts.
import { state } from "../../../app/state.js";
import { norm } from "../bgg.js";

// tabs by BGG status. Owned / Preordered / Previously owned don't overlap; Want to sell (BGG's "for trade")
// also shows games that are in Owned. edit: prices and order links can be changed; tiles: cost tiles.
export const st = (it, k) => !!it.status?.[k];
export const had = (it) => st(it, "own") || st(it, "preordered") || st(it, "prevowned");
export const TABS = [
  { id: "own", label: "Owned", test: (it) => st(it, "own"), edit: true, tiles: true },
  {
    id: "preordered",
    label: "Preordered",
    test: (it) => !st(it, "own") && st(it, "preordered"),
    edit: true,
    tiles: true,
  },
  {
    id: "prevowned",
    label: "Previously owned",
    test: (it) => !st(it, "own") && !st(it, "preordered") && st(it, "prevowned"),
    edit: true,
    tiles: true,
  },
  {
    id: "wishlist",
    label: "Wishlist",
    test: (it) => !had(it) && (st(it, "wishlist") || st(it, "wanttobuy")),
    edit: false,
    tiles: false,
  },
  { id: "fortrade", label: "Want to sell", test: (it) => st(it, "fortrade"), edit: false, tiles: true },
  {
    id: "other",
    label: "Other",
    test: (it) => !!it.inCollection && !had(it) && !["wishlist", "wanttobuy", "fortrade"].some((k) => st(it, k)),
    edit: false,
    tiles: false,
  },
  // your upgrades for no game in particular (sleeves, card holders, organizers…)
  { id: "universal", label: "Universal upgrades", test: () => false, edit: true, tiles: true, universal: true },
];
export const tabOf = () => TABS.find((t) => t.id === view.tab) || TABS[0];

// kept while the app is open, so coming back to the page looks the same
export const view = {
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
};

/** The table's columns. sort: what clicking its name sorts by; filter: its funnel's choices. */
export const COLUMNS = [
  { id: "name", label: "Game" },
  { id: "status", label: "Status" },
  { id: "bought", label: "Bought" },
  { id: "insert", label: "Insert", align: "c" },
  { id: "total", label: "Total", align: "r" },
];
/** The Game column sorts by one of these (chosen in its menu). */
export const GAME_SORTS = [
  ["name", "Name"],
  ["year", "Year"],
  ["plays", "Plays"],
  ["designer", "Designer"],
];
/**
 * Column filters. multi: several choices (any of them matches). editOnly: only on tabs with prices.
 * The Bought filter is the old "Missing" one: it looks at the game and its expansions, upgrades and bundles.
 */
export const FILTERS = {
  status: { label: "Status", multi: true },
  bought: {
    label: "Bought",
    editOnly: true,
    opts: [
      ["price", "Something without a price"],
      ["date", "Something without a purchase date"],
      ["either", "Without a price or a date"],
      ["complete", "Everything priced and dated"],
    ],
  },
  insert: {
    label: "Insert",
    opts: [
      ["yes", "Has an insert"],
      ["no", "No insert yet"],
    ],
  },
  total: {
    label: "Total",
    editOnly: true,
    opts: [
      ["priced", "With a price"],
      ["none", "No prices yet"],
      ["over", "Over the tab's average"],
      ["under", "Under the tab's average"],
    ],
  },
};
export const filterOn = (id) => {
  const v = view.filters[id];
  return Array.isArray(v) ? v.length > 0 : !!v;
};
export const clearFilter = (id) => (view.filters[id] = FILTERS[id].multi ? [] : "");

/** The open game's inner tabs. */
export const INNER = [
  ["bought", "Bought"],
  ["materials", "Materials"],
  ["insert", "Insert"],
  ["names", "Names"],
  ["total", "Total"],
];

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
