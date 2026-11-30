// @ts-check
// games.json: per game (by its English name), the expansion and upgrade names added in models and the game's
// names in other languages. Pure changes to the games object; the app saves it (app/state.js).
import { BASE } from "../../core/lang.js";

/** @typedef {Record<string, { expansions: string[], upgrades?: string[], names?: Record<string, string> }>} Games */

/** @param {Games} games @param {string} game */
const entry = (games, game) => (games[game] ||= { expansions: [] });

/** -> true when it changed something. @param {Games} games @param {string} game @param {string} name */
export function addExpansion(games, game, name) {
  if (!game) return false;
  const g = entry(games, game);
  if (g.expansions.includes(name)) return false;
  g.expansions.push(name);
  return true;
}

/** @param {Games} games @param {string} game @param {string} name */
export function removeExpansion(games, game, name) {
  const g = games[game];
  if (!g || !g.expansions.includes(name)) return false;
  g.expansions = g.expansions.filter((e) => e !== name);
  return true;
}

/** @param {Games} games @param {string} game @param {string} name */
export function addUpgrade(games, game, name) {
  if (!game) return false;
  const g = entry(games, game);
  g.upgrades ||= [];
  if (g.upgrades.includes(name)) return false;
  g.upgrades.push(name);
  return true;
}

/** @param {Games} games @param {string} game @param {string} name */
export function removeUpgrade(games, game, name) {
  const g = games[game];
  if (!g?.upgrades?.includes(name)) return false;
  g.upgrades = g.upgrades.filter((e) => e !== name);
  return true;
}

/**
 * The game's name in `lang` (empty: removed). English is the key itself, so it isn't stored.
 * @param {Games} games @param {string} game @param {string} lang @param {string} name
 */
export function setGameName(games, game, lang, name) {
  if (!game || !lang || lang === BASE) return false;
  const g = entry(games, game);
  g.names ||= {};
  const v = (name || "").trim();
  if ((g.names[lang] || "") === v) {
    if (!Object.keys(g.names).length) delete g.names;
    return false;
  }
  if (v) g.names[lang] = v;
  else delete g.names[lang];
  if (!Object.keys(g.names).length) delete g.names;
  return true;
}

/** Move games[from] into games[to] (expansion lists and names are merged). @param {Games} games */
export function mergeGameEntry(games, from, to) {
  const a = games[from];
  if (!a || from === to) return;
  const b = entry(games, to);
  b.expansions = [...new Set([...(b.expansions || []), ...(a.expansions || [])])];
  b.upgrades = [...new Set([...(b.upgrades || []), ...(a.upgrades || [])])];
  if (a.names) b.names = { ...a.names, ...(b.names || {}) };
  delete games[from];
}
