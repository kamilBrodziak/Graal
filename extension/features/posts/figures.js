// @ts-check
// Posts · what a post is about, read from bgg.json and sell.json: what you bought and sold in a period, what you
// played, what you're waiting for, and what you want to buy. Plain records; scope.js words them in a post's language.
import { earlierOf } from "../orders/data.js";
import { bundleOfItem, priced } from "../games/costs.js";
import { leftOf } from "../games/pieces.js";
import { salesOf } from "../sell/stock.js";
import { firstPlays, hIndex } from "../stats/play-figures.js";
import { monthOf } from "../stats/tally.js";
import { inPeriod, periodBefore } from "./period.js";

/**
 * @typedef {{ id: string, name: string, kind: "game" | "expansion" | "upgrade", bgg: boolean, date: string,
 *   preorder: boolean, amount: number | null }} Thing  bgg: it has a page on BGG; amount: what it cost you, converted
 * @typedef {{ id: string, name: string, count: number, isNew: boolean, minutes: number }} PlayedGame
 */

/** What an item is, as a post groups it. @param {boolean} extra @param {any} it @returns {Thing["kind"]} */
const kindOf = (extra, it) =>
  extra ? (it.kind === "expansion" ? "expansion" : "upgrade") : it.type === "expansion" ? "expansion" : "game";

/** When you paid for an item: its price's date, its bundle's when it's in one. @param {any} db @param {string} kind @param {any} it */
const paidFor = (db, kind, it) => bundleOfItem(db, kind, it.id)?.paid || it.paid;

/**
 * Bought and not here yet: in your collection, neither owned nor owned before. (A game taken out of the collection
 * isn't on its way.) Your own upgrades and expansions have no status: they come with their game.
 * @param {any} db @param {boolean} extra @param {any} it @returns {boolean}
 */
export function notHereYet(db, extra, it) {
  if (extra) {
    const base = db.items?.[it.baseId];
    if (!leftOf(db, it.id)) return false;
    return !!base && notHereYet(db, false, base);
  }
  return !!it.inCollection && !it.status?.own && !it.status?.prevowned;
}

/** Your items and your own upgrades / expansions, as [extra?, item]. @param {any} db @returns {[boolean, any][]} */
const everything = (db) => [
  ...Object.values(db?.items || {}).map((it) => /** @type {[boolean, any]} */ ([false, it])),
  ...Object.values(db?.extras || {}).map((it) => /** @type {[boolean, any]} */ ([true, it])),
];

/** @param {any} db @param {boolean} extra @param {any} it @param {Map<string, number>} amounts @returns {Thing} */
function thing(db, extra, it, amounts) {
  const key = `${extra ? "extra" : "bgg"}:${it.id}`;
  return {
    id: String(it.id),
    name: it.name || "",
    kind: kindOf(extra, it),
    bgg: !extra,
    date: paidFor(db, extra ? "extra" : "bgg", it)?.date || "",
    preorder: notHereYet(db, extra, it),
    amount: amounts.get(key) ?? null,
  };
}

/** The times it was bought before the purchase its price is of. @param {any} db @param {boolean} extra @param {any} it @param {Map<string, number>} amounts @returns {Thing[]} */
const before = (db, extra, it, amounts) =>
  earlierOf(db, extra ? "extra" : "bgg", it.id).map(({ order }) => ({
    ...thing(db, extra, it, amounts),
    date: order.date || "",
    preorder: false,
    amount: amounts.get(`${extra ? "extra" : "bgg"}:${it.id}@${order.id}`) ?? null,
  }));

const byName = (/** @type {{ name: string }} */ a, /** @type {{ name: string }} */ b) => a.name.localeCompare(b.name);

/**
 * What you bought in a period, oldest first (by the day you paid), and what it all cost (a bundle's price is only in
 * the total). @param {any} db @param {string} period
 * @param {{ key: string, date: string, amount: number }[]} purchases stats/spending.js, in one currency
 */
export function boughtIn(db, period, purchases) {
  const amounts = new Map(purchases.map((p) => [p.key, p.amount]));
  const all = everything(db);
  const things = all
    .filter(([extra, it]) => inPeriod(paidFor(db, extra ? "extra" : "bgg", it)?.date, period))
    .map(([extra, it]) => thing(db, extra, it, amounts))
    .concat(all.flatMap(([extra, it]) => before(db, extra, it, amounts).filter((x) => inPeriod(x.date, period))))
    .sort((a, b) => a.date.localeCompare(b.date) || byName(a, b));
  const total = purchases.filter((p) => inPeriod(p.date, period)).reduce((a, p) => a + p.amount, 0);
  return { things, total };
}

/**
 * What you're waiting for: preordered, or paid for and not here yet. @param {any} db
 * @param {boolean} [orders] false: Orders & prices is off, so only BGG's Preordered counts @returns {Thing[]}
 */
export const waitingFor = (db, orders = true) =>
  everything(db)
    .filter(([extra, it]) => {
      if (!notHereYet(db, extra, it)) return false;
      const paid = paidFor(db, extra ? "extra" : "bgg", it);
      return extra || !!it.status?.preordered || (orders && (!!paid?.date || priced(paid)));
    })
    .map(([extra, it]) => thing(db, extra, it, new Map()))
    .sort(byName);

/**
 * The copies of your offers sold in a period, an offer once with how many: [{ offer, count, amount }], first sold
 * first; amount: what they brought, in the offer's currency (null: no price noted).
 * @param {any[]} offers @param {string} period @param {(v: any) => number | null} parse offers.js parseAmount
 */
export function soldIn(offers, period, parse) {
  return offers
    .map((offer) => {
      const sales = salesOf(offer).filter((s) => inPeriod(s.at, period));
      const amounts = sales.map((s) => parse(s.amount)).filter((x) => x !== null);
      return {
        offer,
        count: sales.length,
        at: sales.map((s) => String(s.at)).sort()[0] || "",
        sales: sales.map((s) => ({ at: String(s.at), amount: parse(s.amount) })),
        amount: amounts.length ? amounts.reduce((/** @type {number} */ a, b) => a + Number(b), 0) : null,
      };
    })
    .filter((x) => x.count)
    .sort((a, b) => a.at.localeCompare(b.at));
}

/**
 * Your plays in a period: { count, before (the period before's), days, minutes, games (most played first), newGames,
 * hIndex, busiest (the month with the most plays), won, withYou }.
 * @param {any[]} plays every play (a game is new when its first one is in the period) @param {string} period
 */
export function playedIn(plays, period) {
  const times = (/** @type {any} */ p) => p.quantity || 1;
  const sum = (/** @type {any[]} */ xs) => xs.reduce((a, p) => a + times(p), 0);
  const here = plays.filter((p) => inPeriod(p.date, period));
  const first = firstPlays(plays);
  /** @type {Map<string, PlayedGame>} */
  const games = new Map();
  /** @type {Map<string, number>} */
  const months = new Map();
  for (const p of here) {
    const g = games.get(p.gameId) || {
      id: p.gameId,
      name: p.name || "",
      count: 0,
      minutes: 0,
      isNew: inPeriod(first.get(p.gameId), period),
    };
    g.count += times(p);
    g.minutes += (p.length || 0) * times(p);
    games.set(p.gameId, g);
    months.set(monthOf(p.date), (months.get(monthOf(p.date)) || 0) + times(p));
  }
  const list = [...games.values()].sort((a, b) => b.count - a.count || byName(a, b));
  const mine = here.filter((p) => p.won !== null && p.won !== undefined);
  return {
    count: sum(here),
    before: sum(plays.filter((p) => inPeriod(p.date, periodBefore(period)))),
    days: new Set(here.map((p) => p.date)).size,
    minutes: list.reduce((a, g) => a + g.minutes, 0),
    games: list,
    newGames: list.filter((g) => g.isNew),
    hIndex: hIndex(new Map(list.map((g) => [g.id, g.count]))).h,
    busiest: [...months].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "",
    won: sum(mine.filter((p) => p.won)),
    withYou: sum(mine),
  };
}

/** BGG's wishlist priorities, best first; 5 is "Don't buy this". */
const PRIORITIES = [1, 2, 3, 4];
const DONT_BUY = 5;

/**
 * What you want to buy: BGG's wishlist and Want to buy, without what you have, had or preordered and what you marked
 * "Don't buy this". Groups by the wishlist priority (Want to buy without one first; a wish without one last), each
 * sorted by name: [{ id: "buy" | "1"… | "other", items: [{ id, name, expansion, note, year }] }]. note: your wishlist comment (BGG
 * shows it on your public wishlist).
 * @param {any} db
 */
export function wanted(db) {
  /** @type {Map<string, any[]>} */
  const groups = new Map(["buy", ...PRIORITIES.map(String), "other"].map((id) => [id, []]));
  for (const it of Object.values(db?.items || {})) {
    const s = it.status || {};
    if (!it.inCollection || s.own || s.prevowned || s.preordered || !(s.wishlist || s.wanttobuy)) continue;
    const copies = it.copies || [];
    const marks = copies
      .map((/** @type {any} */ c) => Number(c.wishlistPriority))
      .filter((/** @type {number} */ n) => n);
    const best = marks.length ? Math.min(...marks) : 0;
    if (best === DONT_BUY && !s.wanttobuy) continue;
    const group = PRIORITIES.includes(best) ? String(best) : s.wanttobuy ? "buy" : "other";
    groups.get(group)?.push({
      id: String(it.id),
      name: it.name || "",
      expansion: it.type === "expansion",
      year: it.year || "",
      note: copies
        .map((/** @type {any} */ c) => String(c.wishlistComment || "").trim())
        .filter(Boolean)
        .join(" · ")
        .replace(/\s*\n+\s*/g, " "),
    });
  }
  return [...groups].filter(([, items]) => items.length).map(([id, items]) => ({ id, items: items.sort(byName) }));
}
