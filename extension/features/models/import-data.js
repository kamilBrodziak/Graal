// Import page (#/import, <g-import-page>) · what it shares: your Printables listings (and MakerWorld's) fetched once
// this session, each paired with its likely MakerWorld listing and model folder, and importing the ones you tick as
// models on the latest template. The listings are matched by title (sync/sources.js similarity).
import { reactive } from "../../core/vendor/reactivity.js";
import { toast, confirmModal } from "../../core/ui/dom.js";
import {
  state,
  latestTemplate,
  modelTemplate,
  ctxFor,
  saveModel,
  saveSettings,
  setThumb,
  addExpansion,
  newModelId,
} from "../../app/state.js";
import { toSections } from "./sections/migrate.js";
import { printablesModels, makerworldModels, bestMatch, similarity } from "../sync/sources.js";
import { modelFromListing } from "./importer.js";
import { listEntries, resolvePath } from "../../core/data/store.js";
import { scanFolder, suggestMain, thumbnailOf } from "./files.js";
import { fetchTimeout } from "../../core/net.js";
import { busy } from "../../core/async.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

// the toasts' and the question's words (import-data.labels.json)
const labels = await moduleLabels(import.meta.url);

/** A MakerWorld match at least this alike by title is taken as sure; below it the row asks you to check it. */
export const SURE = 0.8;

/**
 * The page's state, kept while the app is open: the accounts typed, the fetched rows
 * ({ p: Printables listing, mw: MakerWorld listing | null, score, folder, existing model, selected }), every folder and
 * MakerWorld listing (the pickers), what's running (`progress`) and the search / filter.
 */
export const imp = reactive({
  printablesId: "",
  makerworld: "",
  rows: null,
  folders: [],
  mwAll: [],
  busy: false,
  progress: "",
  result: "",
  q: "",
  filter: "all",
});

/** Fills the account fields from Settings (the first time the page opens). */
export function openImport() {
  if (imp.rows) return;
  imp.printablesId = state.settings.printablesUserId || "";
  imp.makerworld = state.settings.makerworldHandle || "";
}

export const scoreOf = (p, mw) => (mw ? similarity(p.title, mw.title) : 0);

/** Saves the accounts to Settings, then reads both sites' listings and pairs them. */
export async function fetchListings() {
  const s = state.settings;
  s.printablesUserId = imp.printablesId.trim();
  s.makerworldHandle = imp.makerworld.trim().replace(/^@/, "");
  await saveSettings();
  if (!s.printablesUserId) return toast(labels.enterPrintablesId, "error");
  imp.result = "";
  try {
    await busy(imp, "busy", () => readListings(s));
  } catch (e) {
    toast(e.message, "error");
  } finally {
    imp.progress = "";
  }
}

/** Both sites' listings, matched to each other and to the models folder's folders: the rows to pick from. */
async function readListings(s) {
  const p = await printablesModels(s.printablesUserId, (t) => (imp.progress = t));
  let m = [];
  if (s.makerworldHandle) {
    try {
      m = await makerworldModels(s.makerworldHandle, (t) => (imp.progress = t));
    } catch (e) {
      toast(format(labels.makerworldFailed, { error: e.message }), "error");
    }
  }
  const folders = state.modelsRoot ? (await listEntries(state.modelsRoot)).dirs.map((d) => d.name) : [];
  imp.folders = folders;
  imp.mwAll = m;
  imp.rows = p.map((x) => {
    const mw = bestMatch(x.title, m);
    const folder = bestMatch(
      x.title,
      folders.map((f) => ({ title: f })),
      (c) => c.title,
      0.99,
    )?.title;
    // imported before: the model linked to this listing (a model that only shares the title is another one)
    const existing = state.models.find((mm) => mm.published?.printables?.id === x.id) || null;
    return { p: x, mw, score: scoreOf(x, mw), folder: folder || "", existing, selected: !existing };
  });
}

/** Picks another MakerWorld listing for a row ("" = none). */
export function setMakerWorld(row, id) {
  row.mw = imp.mwAll.find((x) => x.id === id) || null;
  row.score = scoreOf(row.p, row.mw);
}

/** Imports the ticked rows as models (asks first when some were imported before: their models are overwritten). */
export async function runImport() {
  const sel = imp.rows.filter((r) => r.selected);
  if (!sel.length) return toast(labels.nothingSelected);
  if (sel.some((r) => r.existing) && !(await confirmModal(labels.overwriteAsk, { ok: labels.overwrite }))) return;
  const t = latestTemplate();
  let n = 0;
  await busy(imp, "busy", async () => {
    for (const r of sel) {
      imp.progress = `${++n}/${sel.length}: ${r.p.title}`;
      try {
        r.existing = await importOne(r, t);
        r.selected = false;
      } catch (e) {
        console.error(e);
        toast(format(labels.rowFailed, { title: r.p.title, error: e.message }), "error");
      }
    }
  });
  imp.progress = "";
  imp.result = String(sel.length);
}

/** A model read against the old template's sections, moved to the model template (its inputs, its own text). */
function onSections(m) {
  const { models } = toSections(state.templates, [m], {
    langs: state.settings.langs,
    words: { ownLines: labels.ownLines },
    ctxOf: (x) => ctxFor(x, "en"),
    current: modelTemplate(),
  });
  return models[0] || m;
}

/** One row as a model: its text on the template, both sites' links and dates, its folder's files, the thumbnail. */
async function importOne(r, t) {
  // a new model gets an id of its own: two listings with one title don't overwrite each other
  const id = r.existing?.id || (await newModelId(r.p.title));
  const m = onSections(modelFromListing(r.p, t, id));
  m.published.printables = { id: r.p.id, url: r.p.url, date: r.p.firstPublish, updated: r.p.datePublished };
  if (r.mw)
    m.published.makerworld = { id: r.mw.id, url: r.mw.url, date: r.mw.firstPublish, updated: r.mw.datePublished };
  if (r.mw && r.mw.title !== r.p.title) m.titleMakerWorld = r.mw.title.slice(0, 50);
  if (r.folder && state.modelsRoot) {
    m.files.folder = r.folder;
    try {
      const scan = await scanFolder(await resolvePath(state.modelsRoot, r.folder));
      Object.assign(m.files, suggestMain(scan));
    } catch (e) {
      console.warn(e);
    }
  }
  for (const e of Object.keys(m.expansions)) await addExpansion(m.game, e);
  await saveModel(m);
  if (r.p.imageUrl) {
    try {
      const blob = await (await fetchTimeout(r.p.imageUrl)).blob();
      await setThumb(m.id, await thumbnailOf(blob));
    } catch (e) {
      console.warn("thumbnail", e);
    }
  }
  return m;
}
