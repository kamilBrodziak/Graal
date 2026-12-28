// @ts-check
// Your BGG collection: fetching it with the API (Sync: normal – what changed since the last one – or complete), your
// plays, importing the CSV export, giving models / plans / games.json the BGG names.
import {
  mergeCollection,
  mergeDetails,
  linkByName,
  needsDetails,
  parseCollectionCsv,
  fetchCollection,
  fetchDetails,
  fetchPlays,
  findGame,
  norm,
  COLLECTION_VERSION,
} from "./bgg.js";
import { languageName } from "./bgg-xml.js";
import { mergePlays, playCounts, lacksPlayers } from "./plays.js";
import { collectionBefore, collectionRows, playRows } from "./sync-report.js";
import { LANGS } from "../../core/lang.js";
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

/**
 * Collection, missing details and your plays from the XML API. A normal sync asks BGG only for the entries whose
 * status changed since the last one (removals aren't seen) and only plays newer than the ones kept; a complete one
 * reads everything again: the whole collection (prices, comments, ratings, games you removed), every game's details
 * and every play. The first sync, and the first after Graal started keeping copies, is complete.
 * report(text) shows progress. Returns { text: a summary line, rows: what changed, game by game (sync-report.js) }.
 * @param {App} app @param {(text: string) => void} [report] @param {{ complete?: boolean }} [opts]
 */
export async function refreshBgg(app, report = () => {}, opts = {}) {
  const { state, saveBgg } = app;
  const db = state.bgg;
  const user = (state.settings.bggUsername || "").trim();
  const token = await app.bggToken();
  if (!user || !token) throw new Error(labels.noAccount);
  const at = new Date().toISOString();
  const partial = !opts.complete && !!db.lastApi && (db.collectionVersion || 1) >= COLLECTION_VERSION;
  const items = await fetchCollection(user, token, report, undefined, { since: partial ? db.lastApi : null });
  const before = collectionBefore(db);
  const r = mergeCollection(db, items, "api", { partial, at });
  const rows = collectionRows(before, db, items);
  linkByName(db);
  playCounts(db);
  await saveBgg();
  const ids = needsDetails(db, opts.complete ? 0 : 180);
  const langs = [
    // editions in the app's languages (Settings) and your copies' are kept with a game's details
    ...LANGS.map((l) => languageName(l.id)).filter(Boolean),
    ...Object.values(db.items).flatMap((it) => (it.copies || []).flatMap((c) => c.edition?.langs || [])),
  ];
  if (ids.length) {
    await fetchDetails(ids, token, report, async (details) => {
      mergeDetails(db, details, { langs: [...new Set(langs)] });
      await saveBgg(); // keep progress if the tab is closed half way
    });
  }
  // the plays are their own part: when BGG refuses them, the collection is still read
  // (plays kept without their players are all read again, once)
  const known = opts.complete || !db.plays || lacksPlayers(db) ? null : new Set(Object.keys(db.plays.items));
  let p = { added: 0, removed: 0, total: 0 };
  let playsError = "";
  try {
    const read = await fetchPlays(user, token, report, { known });
    const playsBefore = db.plays?.items || {};
    p = mergePlays(db, read, at);
    rows.push(...playRows(playsBefore, db));
    await saveBgg();
  } catch (e) {
    playsError = format(labels.playsFailed, { error: e.message });
    rows.push({ key: "playsFailed", kind: "failed", type: "playsFailed", text: e.message });
  }
  if (ids.length)
    rows.push({
      key: "details",
      kind: "none",
      type: "details",
      names: ids.map((id) => db.items[id].name || id).sort(),
    });
  if (!rows.length) rows.push({ key: "nothing", kind: "none", type: "nothing" });
  report("");
  const text = [
    `BGG: ${summary(r)}`,
    ids.length ? format(labels.detailsRead, { n: ids.length }) : "",
    format(partial ? labels.changedOnly : labels.complete, {}),
    p.added || p.removed ? format(labels.playsRead, p) : "",
    playsError,
  ].join("");
  return { text, rows };
}

/**
 * Merge a BGG collection CSV export. Returns { text, rows } like refreshBgg.
 * @param {App} app @param {File} file
 */
export async function importBggCsv(app, file) {
  const { state, saveBgg } = app;
  const items = parseCollectionCsv(await file.text());
  const before = collectionBefore(state.bgg);
  const r = mergeCollection(state.bgg, items, "csv");
  const rows = collectionRows(before, state.bgg, items);
  linkByName(state.bgg);
  await saveBgg();
  return { text: format(labels.csvImport, { summary: summary(r) }), rows };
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
