// @ts-check
// Your BGG collection: fetching it with the API (Sync), importing the CSV export, giving models / plans / games.json the BGG names.
import {
  mergeCollection,
  mergeDetails,
  linkByName,
  needsDetails,
  parseCollectionCsv,
  fetchCollection,
  fetchDetails,
  findGame,
  norm,
} from "./bgg.js";
import { mergeGameEntry } from "../models/games-json.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

export { mergeGameEntry };

/**
 * The functions get the app (app/state.js `app`) instead of importing it.
 * @typedef {{ state: any, bggToken: () => Promise<string>, saveBgg: () => Promise<any>, saveGames: () => Promise<any>,
 *   savePlans: () => Promise<any>, saveModel: (m: any, o?: any) => Promise<void> }} App
 */

export const summary = (r) => format(labels.summary, r) + (r.removed ? format(labels.summaryRemoved, r) : "");

/** Collection + missing details from the XML API. report(text) shows progress. Returns a summary line. */
/** @param {App} app @param {(text: string) => void} [report] */
export async function refreshBgg(app, report = () => {}) {
  const { state, saveBgg } = app;
  const user = (state.settings.bggUsername || "").trim();
  const token = await app.bggToken();
  if (!user || !token) throw new Error(labels.noAccount);
  const items = await fetchCollection(user, token, report); // the whole collection: the Games tabs sort it
  const r = mergeCollection(state.bgg, items, "api");
  linkByName(state.bgg);
  await saveBgg();
  const ids = needsDetails(state.bgg);
  if (ids.length) {
    await fetchDetails(ids, token, report, async (details) => {
      mergeDetails(state.bgg, details);
      await saveBgg(); // keep progress if the tab is closed half way
    });
  }
  report("");
  return `BGG: ${summary(r)}${ids.length ? format(labels.detailsRead, { n: ids.length }) : ""}`;
}

/** Merge a BGG collection CSV export. Returns a summary line. */
/** @param {App} app */
export async function importBggCsv(app, file) {
  const { state, saveBgg } = app;
  const items = parseCollectionCsv(await file.text());
  const r = mergeCollection(state.bgg, items, "csv");
  linkByName(state.bgg);
  await saveBgg();
  return format(labels.csvImport, { summary: summary(r) });
}

/**
 * Models, plans and games.json picked by a local name (e.g. "Zaginiona wyspa Arnak") get BGG's English name
 * and id; the local name stays as the game's name in that language. Returns what changed (for Sync's
 * report): [{ from, to, model? , plan? }].
 */
/** @param {App} app */
export async function fixGameNames(app) {
  const { state } = app;
  const changed = [];
  const english = (name) => {
    const g = name && findGame(state.bgg, { bggId: undefined, name });
    return g && norm(g.name) !== norm(name) ? g : null;
  };
  for (const m of state.models) {
    const g = english(m.game);
    if (!g) continue;
    changed.push({ from: m.game, to: g.name, model: m });
    const old = m.game;
    m.game = g.name;
    m.bggId = g.id;
    if (state.games[old]) mergeGameEntry(state.games, old, g.name);
    await app.saveModel(m, { touch: false });
  }
  for (const p of state.plans.items || []) {
    const g = english(p.game);
    if (!g) continue;
    changed.push({ from: p.game, to: g.name, plan: p });
    p.game = g.name;
    p.bggId = g.id;
  }
  for (const k of Object.keys(state.games)) {
    const g = english(k);
    if (g) mergeGameEntry(state.games, k, g.name);
  }
  if (changed.length) {
    await app.saveGames();
    await app.savePlans();
  }
  return changed;
}
