// @ts-check
// Lookups over the loaded data that the editor, previews and publish jobs share: templates, a game's expansions /
// upgrades, names in another language, a site's language, the context the templates render with. Pure: they take
// the data ({ settings, templates, games, bgg, plans }: the app's state, or a panel's workspace) as an argument.
import { BASE } from "../../core/lang.js";
import { findGame, expansionsOf, extrasOf, shortExpansionName, boxOf, boxText } from "../games/bgg.js";

/**
 * @typedef {{ settings: any, templates: any[], modelTemplate?: any, games: Record<string, any>, bgg: any,
 *   plans: { items: any[] } }} Data
 *   templates: the model template's versions from before section templates; modelTemplate: the model template
 */

/** The model template (templates/sections/model.json: features/models/sections/). @param {Data} data */
export const modelTemplate = (data) => data.modelTemplate;

/** The latest version of the model template from before section templates. @param {Data} data */
export const latestTemplate = (data) => data.templates[data.templates.length - 1];
/** @param {Data} data @param {number} [v] */
export const templateFor = (data, v) => data.templates.find((t) => t.version === v) || latestTemplate(data);

/** The language a site gets (Settings › Languages). @param {Data} data @param {string} site */
export const siteLang = (data, site) => data.settings.langs?.[site] || BASE;

/** Expansion names added in models (games.json). @param {Data} data @param {string} game */
export const gameExpansions = (data, game) => data.games[game]?.expansions || [];

/**
 * A game's upgrades: your own on the Games page (bgg.json extras) + names added in models (games.json).
 * @param {Data} data @param {string} game @param {string} [bggId]
 */
export function gameUpgrades(data, game, bggId) {
  const base = bggId ? data.bgg?.items?.[bggId] : null;
  const fromGames = Object.values(data.bgg?.extras || {})
    .filter((x) => x.kind === "upgrade" && base && x.baseId === base.id)
    .map((x) => x.name);
  return [...new Set([...fromGames, ...(data.games[game]?.upgrades || [])])];
}

/**
 * {game: its name in this language}: your edition's name from BGG, overridden by games.json (`names`).
 * @param {Data} data @param {string} lang
 */
export function gameNames(data, lang) {
  if (!lang || lang === BASE) return {};
  /** @type {Record<string, string>} */
  const out = {};
  for (const it of Object.values(data.bgg?.items || {})) if (it.names?.[lang]) out[it.name] = it.names[lang];
  for (const [k, g] of Object.entries(data.games)) if (g?.names?.[lang]) out[k] = g.names[lang];
  return out;
}

/**
 * {expansion or upgrade name as the model has it: its name in `lang`} for a game: BGG expansions (your
 * edition's name, or yours: `item.myNames`) and your own expansions / upgrades (`extra.names`). The model
 * keeps the English short name ("Expansion I – New Buildings"), so the map is keyed by that.
 * @param {Data} data @param {string} game @param {string | undefined} bggId @param {string} lang
 */
export function itemNames(data, game, bggId, lang) {
  if (!lang || lang === BASE || !data.bgg) return {};
  /** @type {Record<string, string>} */
  const out = {};
  // universal upgrades: any game
  for (const x of extrasOf(data.bgg, null)) if (x.names?.[lang]) out[x.name] = x.names[lang];
  const base = (bggId && data.bgg.items[bggId]) || findGame(data.bgg, { bggId: undefined, name: game });
  if (!base) return out;
  const localBase = data.games[base.name]?.names?.[lang] || base.names?.[lang] || "";
  for (const e of expansionsOf(data.bgg, base.id)) {
    const local = e.myNames?.[lang] || e.names?.[lang];
    if (local) out[shortExpansionName(e.name, base.name)] = shortExpansionName(local, localBase || base.name);
  }
  for (const x of extrasOf(data.bgg, base.id)) if (x.names?.[lang]) out[x.name] = x.names[lang];
  return out;
}

/** The model's game's box ("296 × 296 × 72 mm": {{box}}), or "". @param {Data} data */
export function gameBox(data, model) {
  if (!data.bgg) return "";
  const g = (model.bggId && data.bgg.items[model.bggId]) || findGame(data.bgg, { bggId: undefined, name: model.game });
  return g ? boxText(boxOf(g)) : "";
}

/** What a model's texts render with in `lang` (templates' variables, plans, names). @param {Data} data */
export const ctxFor = (data, model, lang) => ({
  box: gameBox(data, model),
  files: model.files?.stlNames || [],
  expansions: gameExpansions(data, model.game),
  upgrades: gameUpgrades(data, model.game, model.bggId),
  itemNames: itemNames(data, model.game, model.bggId, lang),
  gameNames: gameNames(data, lang),
  plans: data.plans.items,
  titlePattern: data.settings.titlePattern,
  tipUrl: data.settings.tipUrl,
  filaments: data.settings.filaments,
});
