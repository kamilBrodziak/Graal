// @ts-check
// Earnings · what a sale without an offer can be of: the games and expansions you own, and the ones you had – a game is
// often marked previously owned on BGG (or gone from the collection) and synced before its sale is recorded. And what
// went with a game.
import { expansionsOf, extrasOf, shortExpansionName } from "../games/bgg.js";
import { priced, bundleOfItem } from "../games/costs.js";
import { leftOf } from "../games/pieces.js";
import { norm } from "../../core/search.js";
import { gameItem, salesOf, wentIn } from "../sell/stock.js";

/**
 * "own", "had" (previously owned), "gone" (not in your BGG collection any more, but Graal has what you paid: it was
 * yours, not just on a wishlist) or "" (never yours). @param {any} db @param {any} it a bgg.json item
 */
export function ownership(db, it) {
  if (it?.status?.own) return "own";
  if (it?.status?.prevowned) return "had";
  return it && !it.inCollection && (priced(it.paid) || bundleOfItem(db, "bgg", it.id)) ? "gone" : "";
}

/** The ids (bgg.json) of everything a recorded sale is of, or that went with one. @param {any[]} offers @param {Record<string, any>} sales @returns {Set<string>} */
export function soldRefs(offers, sales) {
  const refs = [
    ...offers.flatMap((o) =>
      salesOf(o).flatMap((s) => [gameItem(o)?.ref || (gameItem(o) && o.bggId), ...wentIn(o, s).map((x) => x.ref)]),
    ),
    ...Object.values(sales || {}).flatMap((s) => [s.ref, ...(s.parts || []).map((/** @type {any} */ x) => x.id)]),
  ];
  return new Set(refs.filter(Boolean).map(String));
}

/** When BGG last heard of a change to it ("": not known). @param {any} it */
const changedAt = (it) =>
  (it.copies || []).reduce(
    (/** @type {string} */ a, /** @type {any} */ c) => ((c.modified || "") > a ? c.modified : a),
    "",
  );

/**
 * Suggestions for a sale, the likeliest first: what you don't have any more and no sale says where it went (`how`: previously
 * owned before gone; with nothing typed, the latest change on BGG first), then the rest as found. A name typed in full
 * stays on top. @template {{ id: string, name: string, how?: string }} T
 * @param {T[]} found @param {Set<string>} sold soldRefs @param {string} q what's typed @returns {T[]}
 */
export function unsoldFirst(found, sold, q) {
  const typed = norm(q);
  const place = (/** @type {T} */ it) =>
    typed && norm(it.name) === typed ? 0 : sold.has(it.id) ? 3 : it.how === "had" ? 1 : it.how === "gone" ? 2 : 3;
  return [...found].sort(
    (a, b) => place(a) - place(b) || (!typed && place(a) < 3 ? changedAt(b).localeCompare(changedAt(a)) : 0),
  );
}

/**
 * What may have gone with a game: its expansions and your own entries for it, `on` for the likely ones. Of a game you own:
 * the expansions you own. Of one you don't any more: the ones gone too, and – not ticked – the ones you still have. `qty`:
 * how many there are, `take`: how many of them likely went (every set of your own entries).
 * @param {any} db @param {string} gameId @returns {{ id: string, name: string, on: boolean, qty: number, take: number }[]}
 */
export function partsOfGame(db, gameId) {
  const game = db.items[gameId];
  if (!game) return [];
  const owned = ownership(db, game) === "own";
  const exps = expansionsOf(db, gameId)
    .map((e) => ({ e, how: ownership(db, e) }))
    .filter(({ how }) => (owned ? how === "own" : how))
    .map(({ e, how }) => ({
      id: e.id,
      name: shortExpansionName(e.name, game.name),
      on: owned || how !== "own",
      qty: leftOf(db, e.id) || 1,
      take: 1,
    }));
  const own = extrasOf(db, gameId)
    .map((x) => ({ x, qty: leftOf(db, x.id) || 0 }))
    .filter(({ qty }) => qty)
    .map(({ x, qty }) => ({ id: x.id, name: x.name, on: !x.kept, qty, take: qty }));
  return [...exps, ...own];
}
