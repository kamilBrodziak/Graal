// @ts-check
// Posts · the variables a post's template has (the catalog the editor offers, by id: the editor's labels name them)
// and their values for a post in one language. A part you didn't tick is as if nothing had happened: its variables are
// empty, so its section and its lines leave the post by themselves.
import { word } from "./words.js";
import { boughtIn, soldIn, playedIn, waitingFor, wanted } from "./figures.js";
import { periodBefore, periodName, monthName } from "./period.js";
import { money, offerName, parseAmount } from "../sell/offers.js";

/** @typedef {import("../models/sections/scope.js").VarDef} VarDef */

const THING = /** @type {VarDef["fields"]} */ ([
  { id: "name", type: "text" },
  { id: "url", type: "text" },
  { id: "preorder", type: "yesno" },
  { id: "price", type: "text" },
  { id: "date", type: "text" },
]);
const SOLD = /** @type {VarDef["fields"]} */ ([
  { id: "name", type: "text" },
  { id: "copies", type: "text" },
  { id: "price", type: "text" },
]);
const PLAYED = /** @type {VarDef["fields"]} */ ([
  { id: "name", type: "text" },
  { id: "url", type: "text" },
  { id: "plays", type: "number" },
  { id: "isNew", type: "yesno" },
  { id: "hours", type: "number" },
]);

/** What a month has. @type {VarDef[]} */
export const MONTH_VARS = [
  { id: "period", type: "text" },
  { id: "periodParts", type: "text" },
  { id: "periodBefore", type: "text" },
  { id: "boughtCount", type: "number" },
  { id: "boughtTotal", type: "text" },
  { id: "bought", type: "list", as: "item", fields: THING },
  { id: "boughtGames", type: "list", as: "item", fields: THING },
  { id: "boughtExpansions", type: "list", as: "item", fields: THING },
  { id: "boughtUpgrades", type: "list", as: "item", fields: THING },
  { id: "soldCount", type: "number" },
  { id: "soldTotal", type: "text" },
  { id: "sold", type: "list", as: "item", fields: SOLD },
  { id: "playsCount", type: "number" },
  { id: "playsBefore", type: "number" },
  { id: "playedCount", type: "number" },
  { id: "playedDays", type: "number" },
  { id: "playedHours", type: "number" },
  { id: "wins", type: "number" },
  { id: "played", type: "list", as: "item", fields: PLAYED },
  { id: "newCount", type: "number" },
  { id: "newGames", type: "list", as: "item", fields: PLAYED },
  { id: "site", type: "text" },
];

/** What a year has: a month's, its highlights and what you're waiting for. @type {VarDef[]} */
export const YEAR_VARS = [
  ...MONTH_VARS.filter((v) => v.id !== "site"),
  { id: "topGames", type: "list", as: "item", fields: PLAYED },
  { id: "bestNew", type: "text" },
  { id: "busiestMonth", type: "text" },
  { id: "hIndex", type: "number" },
  { id: "waitingCount", type: "number" },
  { id: "waiting", type: "list", as: "item", fields: THING },
  { id: "waitingGames", type: "list", as: "item", fields: THING },
  { id: "waitingExpansions", type: "list", as: "item", fields: THING },
  { id: "waitingUpgrades", type: "list", as: "item", fields: THING },
  { id: "site", type: "text" },
];

const WANT_ITEM = /** @type {{ id: string, type: "text" | "yesno" }[]} */ ([
  { id: "name", type: "text" },
  { id: "url", type: "text" },
  { id: "note", type: "text" },
  { id: "expansion", type: "yesno" },
  { id: "year", type: "text" },
]);

/** What the want to buy post has. @type {VarDef[]} */
export const WANT_VARS = [
  { id: "wantCount", type: "number" },
  {
    id: "wantGroups",
    type: "list",
    as: "group",
    fields: [
      { id: "name", type: "text" },
      { id: "wants", type: "list", fields: WANT_ITEM },
    ],
  },
  { id: "wants", type: "list", as: "item", fields: WANT_ITEM },
  { id: "site", type: "text" },
];

/** How many games the year's top list has. */
const TOP = 10;

/** A game's page on BGG. @param {string} id */
export const bggUrl = (id) => `https://boardgamegeek.com/boardgame/${id}`;

/** A count as a post says it; none is nothing (its line goes). @param {number} n */
const some = (n) => (n ? String(n) : "");
const hours = (/** @type {number} */ minutes) => some(Math.round(minutes / 60));

/**
 * @typedef {{ db: any, offers?: any[], plays?: any[], purchases?: any[], orders?: boolean }} PostData
 *   purchases: stats/spending.js, in `currency`; orders: false while Orders & prices is off
 * @typedef {{ lang: string, site: string, names?: Record<string, string>, currency?: string,
 *   convert?: (amount: number, from: string, to: string, date: string) => number }} PostOpts
 *   names: a game's English name -> its name in the language
 */

/**
 * A month's or a year's variables. @param {PostData} data
 * @param {{ period: string, parts: string[], prices?: boolean }} what the parts ticked; prices: amounts are shown
 * @param {PostOpts} opts @returns {Record<string, any>}
 */
export function periodScope(data, { period, parts, prices = false }, opts) {
  const { db, offers = [], plays = [], purchases = [], orders = true } = data;
  const { lang, site, names = {}, currency = "PLN", convert = (a) => a } = opts;
  const on = (/** @type {string} */ p) => parts.includes(p);
  const cash = (/** @type {number | null} */ a, cur = currency) => (prices && a ? money(a, cur, lang) : "");
  const called = (/** @type {string} */ name) => names[name] || name;

  const thing = (/** @type {import("./figures.js").Thing} */ t) => ({
    name: called(t.name),
    url: t.bgg ? bggUrl(t.id) : "",
    preorder: t.preorder,
    price: cash(t.amount),
    date: t.date.slice(0, 10),
    kind: t.kind,
  });
  const byKind = (/** @type {{ kind: string }[]} */ xs, /** @type {string} */ kind) =>
    xs.filter((x) => x.kind === kind);

  const buys = on("bought") ? boughtIn(db, period, purchases) : { things: [], total: 0 };
  const bought = buys.things.map(thing);
  const waiting = on("waiting") ? waitingFor(db, orders).map(thing) : [];

  const sales = on("sold") ? soldIn(offers, period, parseAmount) : [];
  const soldTotal = sales.reduce(
    (a, x) =>
      a +
      x.sales.reduce(
        (b, s) => b + (s.amount === null ? 0 : convert(s.amount, x.offer.price?.currency || currency, currency, s.at)),
        0,
      ),
    0,
  );

  const p = playedIn(on("played") ? plays : [], period);
  const played = p.games.map((g) => ({
    name: called(g.name),
    url: bggUrl(g.id),
    plays: some(g.count),
    isNew: g.isNew,
    hours: hours(g.minutes),
  }));
  const fresh = played.filter((g) => g.isNew);

  return {
    period: periodName(period, lang),
    periodParts: Object.entries({ bought, sold: sales, played, waiting })
      .filter(([, xs]) => xs.length)
      .map(([x]) => word(x, lang))
      .join(", "),
    periodBefore: periodName(periodBefore(period), lang),
    boughtCount: some(bought.length),
    boughtTotal: cash(buys.total),
    bought,
    boughtGames: byKind(bought, "game"),
    boughtExpansions: byKind(bought, "expansion"),
    boughtUpgrades: byKind(bought, "upgrade"),
    soldCount: some(sales.reduce((a, x) => a + x.count, 0)),
    soldTotal: cash(soldTotal),
    sold: sales.map((x) => ({
      name: soldName(x.offer, called, lang),
      copies: x.count > 1 ? String(x.count) : "",
      price: cash(x.amount, x.offer.price?.currency || currency),
    })),
    playsCount: some(p.count),
    playsBefore: some(p.before),
    playedCount: some(p.games.length),
    playedDays: some(p.days),
    playedHours: hours(p.minutes),
    wins: some(p.won),
    played,
    newCount: some(fresh.length),
    newGames: fresh,
    topGames: played.slice(0, TOP),
    bestNew: fresh[0]?.name || "",
    busiestMonth: p.busiest ? monthName(p.busiest, lang) : "",
    hIndex: some(p.hIndex),
    waitingCount: some(waiting.length),
    waiting,
    waitingGames: byKind(waiting, "game"),
    waitingExpansions: byKind(waiting, "expansion"),
    waitingUpgrades: byKind(waiting, "upgrade"),
    site,
  };
}

/** What a sold offer was: the game, the expansion, or the insert / accessories for a game. @param {any} offer @param {(name: string) => string} called @param {string} lang */
function soldName(offer, called, lang) {
  const game = called(offer.game || "");
  if (offer.type === "insert" || offer.type === "accessories") return `${game} – ${word(offer.type, lang)}`;
  return offerName({
    ...offer,
    game,
    items: (offer.items || []).map((/** @type {any} */ x) => ({ ...x, name: called(x.name) })),
  });
}

/** The want to buy post's variables. @param {{ db: any }} data @param {PostOpts} opts @returns {Record<string, any>} */
export function wantScope({ db }, { lang, site, names = {} }) {
  const GROUP = /** @type {Record<string, string>} */ ({ buy: "wantBuy", other: "wantOther" });
  const wantGroups = wanted(db).map((g) => ({
    name: word(GROUP[g.id] || `want${g.id}`, lang),
    wants: g.items.map((x) => ({ ...x, name: names[x.name] || x.name, url: bggUrl(x.id), year: String(x.year) })),
  }));
  const wants = wantGroups.flatMap((g) => g.wants);
  return { wantCount: some(wants.length), wantGroups, wants, site };
}
