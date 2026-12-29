// @ts-check
// A game's family on the Games page. A standalone game you put under another (Too Many Bones: Undertow under Too Many
// Bones: ⋯ Put under another game…, saved as `myBaseId` on the game) shows and counts with it, as an expansion does:
// its row is gone from the table, its price, expansions and bundles are in the other game's total. Only one level:
// a game that is under another, or has games under it, can't be put under one.
// And each expansion counts under one game only (its "home"), even when BGG lists it for several (an expansion of
// both Too Many Bones and Undertow): before this it was in both games' totals.
import { expansionsOf } from "./bgg.js";
import { lookup } from "./lookup.js";

/** @typedef {(g: any) => boolean} Here which games count where this is asked (a Games tab: its status; else in your collection) */

/** @type {Here} */
const inCollection = (g) => !!g?.inCollection;

/** The game a game is put under, or null (one level: a parent can't be under another itself). @param {any} db @param {any} g */
export function parentOf(db, g) {
  if (!g || g.type === "expansion" || !g.myBaseId || g.myBaseId === g.id) return null;
  const p = db?.items?.[g.myBaseId];
  return p && p.type !== "expansion" && !p.myBaseId ? p : null;
}

/** The games put under a game. @param {any} db @param {string} gameId @returns {any[]} */
export function standalonesOf(db, gameId) {
  const ix = lookup(db);
  const all = ix ? ix.standalonesByGame.get(gameId) || [] : Object.values(db?.items || {});
  return all.filter((/** @type {any} */ it) => parentOf(db, it)?.id === gameId);
}

/** A game shows under another here (its parent counts here too): it has no row of its own. @param {any} db @param {any} g @param {Here} [here] */
export const isUnder = (db, g, here = inCollection) => {
  const p = parentOf(db, g);
  return !!p && here(p);
};

/**
 * An item needs no sleeves (plastic cards: `noSleeves`): marked itself, or its game is – the one an expansion counts under,
 * the one a standalone game is put under. So an expansion added later needs none either.
 * @param {any} db @param {any} it @param {Here} [here] @returns {boolean}
 */
export function needsNoSleeves(db, it, here = inCollection) {
  if (it?.noSleeves) return true;
  const game = it?.type === "expansion" ? db?.items?.[homeOf(db, it, here) || ""] : parentOf(db, it);
  return !!game && game !== it && game.type !== "expansion" && needsNoSleeves(db, game, here);
}

/** Can a game be put under another: not under one already, and no game under it. @param {any} db @param {any} g */
export const canPutUnder = (db, g) => !!g && g.type !== "expansion" && !g.myBaseId && !standalonesOf(db, g.id).length;

/**
 * The game an expansion counts under: the one you linked it to, else of BGG's base games the one counting here, a game
 * with its own row before a game put under another, then the oldest (the original before its standalones).
 * @param {any} db @param {any} e @param {Here} [here] @returns {string | null}
 */
export function homeOf(db, e, here = inCollection) {
  if (e?.myBaseId) return e.myBaseId;
  const ids = e?.baseIds || [];
  const bases = ids.map((/** @type {string} */ id) => db?.items?.[id]).filter(Boolean);
  if (!bases.length) return ids[0] || null;
  const year = (/** @type {any} */ g) => Number(g.yearFirst || g.year) || 9999;
  const rank = (/** @type {any} */ g) => [here(g) ? 0 : 1, parentOf(db, g) ? 1 : 0, year(g)];
  const cmp = (/** @type {any} */ a, /** @type {any} */ b) => {
    const [x, y] = [rank(a), rank(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  };
  return [...bases].sort(cmp)[0].id;
}

/** An expansion's other base games in your collection (the "⇄ also for" mark). @param {any} db @param {any} e @param {string | null} home @returns {any[]} */
export const otherBases = (db, e, home) =>
  e?.myBaseId
    ? []
    : (e?.baseIds || [])
        .filter((/** @type {string} */ id) => id !== home)
        .map((/** @type {string} */ id) => db?.items?.[id])
        .filter(inCollection);

/** The expansions in your collection that count under a game. @param {any} db @param {string} gameId @param {Here} [here] @returns {any[]} */
export const countedExpansions = (db, gameId, here = inCollection) =>
  expansionsOf(db, gameId).filter((e) => e.inCollection && homeOf(db, e, here) === gameId);

/**
 * The game a bundle belongs with by what's in it: the one in your collection most of its items are of (a game itself,
 * an expansion's home, your entry's game), or null. @param {any} db @param {any} b @returns {any}
 */
export function gameOfBundle(db, b) {
  /** @type {Map<string, number>} */
  const votes = new Map();
  for (const m of b?.items || []) {
    const it = (m.kind === "bgg" ? db.items : m.kind === "extra" ? db.extras : null)?.[m.id];
    const id = !it ? null : m.kind === "extra" ? it.baseId : it.type === "expansion" ? homeOf(db, it) : it.id;
    const game = db.items?.[id];
    if (inCollection(game) && game.type !== "expansion") votes.set(id, (votes.get(id) || 0) + 1);
  }
  const top = [...votes].sort((a, b2) => b2[1] - a[1])[0];
  return top ? db.items[top[0]] : null;
}
