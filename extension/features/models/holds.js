// What a model – or a plan – holds besides the game: its expansions and upgrades, on the model page
// (<g-model-holds>) and on Plans (<g-model-expansions>). The game's list is shared by every model and plan of the game
// (games.json); each says which are its own (`expansions` / `upgrades`: { name: true }), a model with a note
// (`expansionNotes` / `upgradeNotes`, translated).
import { reactive } from "../../core/vendor/reactivity.js";
import { findGame, expansionsOf, extrasOf, shortExpansionName, isOwned } from "../games/bgg.js";
import {
  state,
  gameExpansions,
  addExpansion,
  removeExpansion,
  gameUpgrades,
  addUpgrade,
  removeUpgrade,
} from "../../app/state.js";

/** Kept while the app is open: suggest only the expansions you own. */
export const prefs = reactive({ ownedOnly: true });

/** Each kind's places on a model; `key`: its field's key (core/ui/marks.js). */
export const KINDS = {
  expansion: { flags: "expansions", notes: "expansionNotes", key: "exp", add: addExpansion, remove: removeExpansion },
  upgrade: { flags: "upgrades", notes: "upgradeNotes", key: "upg", add: addUpgrade, remove: removeUpgrade },
};

const baseOf = (obj) => findGame(state.bgg, { bggId: obj.bggId, name: obj.game });

/** The names listed: the game's list, `had` (what a plan's model has) and the object's own. */
export function namesOf(obj, kind, had = []) {
  const listed = kind === "upgrade" ? gameUpgrades(obj.game, baseOf(obj)?.id) : gameExpansions(obj.game);
  return [...new Set([...listed, ...had, ...Object.keys(obj[KINDS[kind].flags] || {})])];
}

/** What can be added: BGG's expansions of the game and your own entries for it (upgrades: yours, and the universal ones), not listed yet. -> [{ it, name }] */
export function offered(obj, kind, had = []) {
  const base = baseOf(obj);
  const taken = new Set(namesOf(obj, kind, had));
  let pool = [];
  if (kind === "upgrade")
    pool = [...(base ? extrasOf(state.bgg, base.id, "upgrade") : []), ...extrasOf(state.bgg, null, "upgrade")];
  else if (base) pool = [...expansionsOf(state.bgg, base.id), ...extrasOf(state.bgg, base.id, "expansion")];
  return pool.map((it) => ({ it, name: shortExpansionName(it.name, base?.name) })).filter((x) => !taken.has(x.name));
}

/** Owned on BGG, or an entry of your own. */
export const isYours = (it) => !!it.baseId || isOwned(it);

export function setOn(obj, kind, name, on) {
  const { flags } = KINDS[kind];
  obj[flags] = { ...(obj[flags] || {}), [name]: on };
}

/** Into the game's list, and on for this one. */
export async function addTo(obj, kind, name) {
  if (!name) return;
  setOn(obj, kind, name, true);
  if (obj.game) await KINDS[kind].add(obj.game, name);
}

/** Off the game's list, and this one's. */
export async function dropFrom(obj, kind, name) {
  const { flags, notes, remove } = KINDS[kind];
  delete obj[flags]?.[name];
  if (obj[notes]) delete obj[notes][name];
  if (obj.game) await remove(obj.game, name);
}
