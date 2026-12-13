// @ts-check
// Buy page · Missing expansions: for every game you own (BGG's "own"), the expansions BGG lists for it that you don't
// have – neither owned nor preordered. They come from the game's BGG details (`expansionLinks`, read by ↻ Sync) and
// the collection's expansions linked to it (one on your wishlist or previously owned shows with that status). An
// expansion you linked to another game (`myBaseId`) counts there instead (bgg.js expansionsOf). Promos (a word of
// promos.json in the name) can be left out.
import { expansionsOf, isOwned } from "../games/bgg.js";
import { norm } from "../../core/search.js";
import { indexed } from "../games/lookup.js";
import PROMOS from "./promos.json" with { type: "json" };

const PROMO_WORDS = new Set(PROMOS.words);

/** A promo card, pack or tile: one of promos.json's words is a word of its name. @param {any} it */
export const isPromo = (it) =>
  norm(it?.name)
    .split(" ")
    .some((w) => PROMO_WORDS.has(w));

/**
 * The games you own with the expansions you're missing, sorted by name; games missing nothing are left out.
 * `unread`: owned games whose BGG details weren't read yet (their expansions aren't known until ↻ Sync reads them).
 * @param {any} db bgg.json
 * @param {{ promos?: boolean }} [opts] promos: false leaves them out
 * @returns {{ games: { game: any, missing: any[] }[], unread: number }}
 */
export function missingExpansions(db, { promos = true } = {}) {
  const owned = Object.values(db?.items || {}).filter((it) => it.type === "game" && it.status?.own);
  return indexed(db, () => {
    const games = owned
      .map((game) => ({
        game,
        missing: expansionsOf(db, game.id)
          .filter((e) => !isOwned(e) && (promos || !isPromo(e)))
          .sort((a, b) => String(a.name).localeCompare(String(b.name))),
      }))
      .filter((g) => g.missing.length)
      .sort((a, b) => String(a.game.name).localeCompare(String(b.game.name)));
    return { games, unread: owned.filter((g) => !g.detailsAt).length };
  });
}

/**
 * The games whose names (any language) have every typed word, with all their missing expansions; else the ones with
 * expansions that have them, with just those.
 * @param {{ game: any, missing: any[] }[]} games @param {string} query @param {(it: any) => string[]} namesOf
 */
export function findMissing(games, query, namesOf) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return games;
  const has = (/** @type {any} */ it) => {
    const text = namesOf(it).map(norm).join(" ");
    return words.every((w) => text.includes(w));
  };
  return games.map((g) => (has(g.game) ? g : { ...g, missing: g.missing.filter(has) })).filter((g) => g.missing.length);
}
