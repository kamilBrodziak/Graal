// The Graal tab's state: the folders, the loaded data (app/workspace.js loadData), saving, and the start-up
// work (migrations, what the panels queued). Pages and their parts import it; logic modules don't – they get
// `app` (below) or the data as an argument, and pages outside this tab (the site and capture panels) never load it.
import { debounceAsync } from "../core/async.js";
import { ConfigStore, kvGet, kvSet, permissionOf } from "../core/data/store.js";
import { runMigrations } from "./migrations.js";
import { toSections, needsSections } from "../features/models/sections/migrate.js";
import { addForumSections } from "../features/models/template/defaults.js";
import { sellToSections, offerNeedsSections } from "../features/sell/sections/migrate.js";
import { needsPlayed, addPlayed } from "../features/sell/sections/played.js";
import { addDeliveries, needsDeliveries } from "../features/sell/sections/deliveries.js";
import { mendLabels } from "../features/sell/sections/labels.js";
import { refreshOffer } from "../features/sell/auto.js";
import { convertSellTemplate } from "../features/sell/sections/convert.js";
import { portalList } from "../features/sell/portals.js";
import { fetchRates, converter } from "../features/games/rates.js";
import { loadData, VALIDATORS } from "./workspace.js";
import { applyLanguages as applyLanguagesTo } from "./settings.js";
import * as context from "../features/models/context.js";
import * as gamesJson from "../features/models/games-json.js";
import { newTipCode } from "../features/models/tips.js";
import { modelDir as modelDirIn } from "../features/models/folders.js";
import {
  gamesIndexWriter,
  syncShopProfiles,
  syncOrderRules as syncRules,
  applyPurchases as applyPurchasesTo,
  applyQueued as applyQueuedTo,
} from "../features/orders/panel-sync.js";
import { applySiteResults as applySiteResultsTo } from "../features/publish/results.js";
import { newId } from "../core/id.js";
import { syncPaid } from "../features/orders/data.js";
import { slugify } from "../core/text.js";
import { moduleLabels, format, setLanguage } from "../core/ui/component/labels.js";
import { applyTaught } from "../features/sell/teach-sync.js";
import { applyCards } from "../features/games/cards-sync.js";
import { applyListed } from "../features/sell/fill-sync.js";
import { syncForums, writeAppFeatures } from "../features/forum-editor/forum-sync.js";
import { openedProfile, profileKey } from "../core/data/profiles.js";

const labels = await moduleLabels(import.meta.url);

export { DEFAULT_SETTINGS } from "./settings.js";

export const state = {
  store: null,
  rootHandle: null, // the Graal folder: a folder per profile, and what they share (core/data/profiles.js)
  profile: "", // the profile open in this browser (its folder's name)
  configHandle: null, // the profile's folder: its whole config
  modelsRoot: null, // the profile's models folder
  insertsRoot: null, // the profile's folder for other people's inserts: their photos and files (features/inserts)
  settings: {},
  templates: [], // templates/model/: the model template's versions from before section templates (read-only now)
  modelTemplate: null, // templates/sections/model.json: the model template (features/models/sections/)
  sellTemplates: [], // templates/sell/: the sell offer template's old versions (features/sell/template.js; read by the move)
  listTemplates: [], // templates/list/: the list post template's old versions (features/sell/template/list.js)
  sellTemplate: null, // templates/sections/sell.json: the sell offer template (features/sell/sections/)
  listTemplate: null, // templates/sections/list.json: the list post template
  postTemplates: {}, // templates/sections/month.json, year.json, want.json: the posts' templates (features/posts/)
  delivery: { carriers: {} }, // delivery.json: your carriers, their sizes and prices (features/sell/delivery.js)
  portals: { portals: {} }, // portals.json: your changes to the sale portals and your own (features/sell/portals.js)
  sell: { offers: {} }, // sell.json: your sell offers (features/sell/offers.js)
  inserts: { inserts: {} }, // inserts.json: other people's inserts (features/inserts/insert.js)
  earnings: { sales: {}, tips: {} }, // earnings.json: sales without an offer, tips (features/earnings/book.js)
  games: {},
  models: [],
  thumbUrls: new Map(),
  bgg: null, // features/games/bgg.js database (bgg.json)
  plans: { items: [] }, // plans.json: future updates and new inserts (Plans page, forum posts)
  rates: null, // rates.json: NBP exchange rates per day (features/games/rates.js)
  orderRules: null, // rules/orders.json: your additions to the order reader's rules (features/orders/rules)
  loadErrors: [], // what went wrong applying the panels' queued work when the app loaded (shown once)
};

/**
 * -> "setup" (no Graal folder) | "reconnect" (needs a click to re-grant access) | "profile" (no profile open, or it's
 * gone from the Graal folder: choose or create one) | "ready"
 */
/**
 * Opens the profile: its folders, then its data. opts.opened() runs as soon as the profile is known, before its data
 * loads (the sidebar's profile switch shows then, not after everything is read).
 * @param {{ opened?: () => void }} [opts]
 */
export async function init(opts = {}) {
  await readFolders();
  const p = await permissionOf(state.rootHandle);
  if (p === "missing") return "setup";
  if (p !== "granted") return "reconnect";
  if (state.modelsRoot && (await permissionOf(state.modelsRoot)) !== "granted") return "reconnect";
  // (asked again once access is there: a folder without access can't be looked into)
  await readFolders();
  if (!state.configHandle) return "profile";
  opts.opened?.();
  await load();
  return "ready";
}

/** The folders this browser remembers: the Graal folder, the open profile's folder and its models folder. */
async function readFolders() {
  const p = await openedProfile();
  await adoptOldKeys(p.name);
  state.rootHandle = p.root;
  state.profile = p.name;
  state.configHandle = p.dir;
  state.modelsRoot = p.name ? (await kvGet(profileKey("modelsRoot", p.name))) || null : null;
  state.insertsRoot = p.name ? (await kvGet(profileKey("insertsRoot", p.name))) || null : null;
}

/** What this browser kept before profiles (one models folder, one BGG token) goes to the first profile opened. */
async function adoptOldKeys(profile) {
  if (!profile) return;
  const models = await kvGet("modelsRoot");
  if (models) {
    if (!(await kvGet(profileKey("modelsRoot", profile)))) await kvSet(profileKey("modelsRoot", profile), models);
    await kvSet("modelsRoot", undefined);
  }
  const { bggToken } = await chrome.storage.local.get("bggToken");
  if (!bggToken) return;
  const key = profileKey("bggToken", profile);
  if (!(await chrome.storage.local.get(key))[key]) await chrome.storage.local.set({ [key]: bggToken });
  await chrome.storage.local.remove("bggToken");
}

export async function reconnect() {
  // must run inside a click handler
  if ((await permissionOf(state.rootHandle, true)) !== "granted") throw new Error(labels.configNotGranted);
  if (state.modelsRoot && (await permissionOf(state.modelsRoot, true)) !== "granted")
    throw new Error(labels.modelsNotGranted);
  await readFolders();
}

/** Choose the Graal folder (the one holding every profile). The page opens again on it (app/profiles.js). */
export async function pickConfigFolder() {
  const h = await showDirectoryPicker({ id: "mg-config", mode: "readwrite" });
  await kvSet("configDir", h);
  state.rootHandle = h;
}

/** Choose the open profile's models folder. */
export async function pickModelsRoot() {
  const h = await showDirectoryPicker({ id: "mg-models", mode: "readwrite" });
  await kvSet(profileKey("modelsRoot", state.profile), h);
  state.modelsRoot = h;
}

/** Choose the open profile's inserts folder (other people's inserts: their photos and files are saved in it). */
export async function pickInsertsRoot() {
  const h = await showDirectoryPicker({ id: "mg-inserts", mode: "readwrite" });
  if (state.rootHandle && ((await state.rootHandle.isSameEntry(h)) || (await state.rootHandle.resolve(h))))
    throw new Error(labels.insertsIsConfig);
  await kvSet(profileKey("insertsRoot", state.profile), h);
  state.insertsRoot = h;
}

/* ---------- a model's own folder ---------- */

/** The directory of a model's files (features/models/folders.js); throws "NeedsPermission" when it needs a click. */
export const modelDir = (files, ask = false) => modelDirIn(state.modelsRoot, files, ask);

/**
 * Point a model at a picked folder: a relative path when it's inside the models folder (portable),
 * otherwise its own remembered handle.
 */
export async function setModelDir(files, handle) {
  const path = state.modelsRoot ? await state.modelsRoot.resolve(handle) : null;
  if (path && path.length) {
    files.folder = path.join("/");
    delete files.folderRef;
    return;
  }
  if (path && !path.length) throw new Error(labels.isModelsRoot);
  if (state.rootHandle && (await state.rootHandle.isSameEntry(handle))) throw new Error(labels.isConfigFolder);
  if (state.configHandle && (await state.configHandle.isSameEntry(handle))) throw new Error(labels.isConfigFolder);
  const ref = newId("d");
  await kvSet(`dir:${ref}`, handle);
  files.folder = handle.name;
  files.folderRef = ref;
}

/** True when the models folder is the Graal folder or inside it (a setup mistake). */
export async function modelsRootIsConfig() {
  if (!state.modelsRoot || !state.rootHandle) return false;
  return (await state.rootHandle.isSameEntry(state.modelsRoot)) || !!(await state.rootHandle.resolve(state.modelsRoot));
}

async function load() {
  state.loadErrors = [];
  // a save that merged in changes made elsewhere (another tab, an edit by hand): the app shows it and redraws
  state.store = new ConfigStore(state.configHandle, {
    shared: state.rootHandle,
    onMerged: (path, info) => {
      window.dispatchEvent(new CustomEvent("mg:file-merged", { detail: { path, ...info } }));
      state.store.log(
        "merge",
        `${path} had changed elsewhere too: merged`,
        info.conflicts?.length ? { keptHere: info.conflicts } : undefined,
        { attention: !!info.conflicts?.length },
      );
    },
    // checked before every save: bad data never reaches the file (features/games/validate.js)
    validators: VALIDATORS,
  });
  await convertBackups();
  const moved = await state.store.moveOldTemplates();
  if (moved.length) await state.store.log("migration", "Model templates moved to templates/model/", { files: moved });
  const fresh = !(await state.store.templates()).length;
  const freshSell = !(await state.store.templates("sell")).length;
  Object.assign(state, await loadData(state.store));
  // the default templates, the first time (the model template: a section template, made by the move below)
  if (fresh) addForumSections(state.templates[0]);
  // data clean-ups (app/migrations.js), saved when one changed something
  const { changed, recorded } = runMigrations({ bgg: state.bgg });
  if (changed.length || recorded) await state.store.saveBgg(state.bgg);
  if (changed.length) {
    for (const m of changed)
      await state.store.log("migration", m.why, { id: m.id, ...(m.details ? { details: m.details } : {}) });
  }
  await moveToSectionTemplates(fresh);
  await moveSellToSections(freshSell);
  await followCollection(freshSell);
  await moveDeliveries(freshSell);
  await nameTicks();
  await giveTipCodes();
  revokeThumbs();
  // what the panels left for the app: one that fails (stays queued for next time) doesn't stop the app opening
  setLanguage(state.settings.uiLanguage); // (the texts below, and the components' labels)
  shareTheme();
  for (const [what, step] of [
    [labels.publishResults, applySiteResults],
    [labels.capturedOrders, applyPurchases],
    [labels.siteProfiles, () => syncShopProfiles(state.store)],
    [labels.queuedRules, applyQueued],
    [labels.orderRules, syncOrderRules],
    [labels.taughtPortals, () => applyTaughtPortals()],
    [labels.listedOffers, () => applyListedOffers()],
    [labels.cardCounts, () => applyReadCards()],
    [labels.forums, () => syncForums(state.store)],
    [labels.features, () => writeAppFeatures(state.settings)],
  ])
    await step().catch((e) => {
      console.error(`Graal: ${what}`, e);
      state.loadErrors.push(format(labels.couldntApply, { what, error: e.message }));
    });
  writeModelIndex();
  writeGamesIndex();
}

/**
 * Backups from before they were ZIPs become ZIPs (core/data/backups.js), before anything here changes a file. One that
 * fails leaves the old ones as they are: tried again the next time Graal opens.
 */
async function convertBackups() {
  try {
    const done = await state.store.convertBackups();
    if (done) await state.store.log("migration", labels.backupsConverted, done);
  } catch (e) {
    console.error("Graal: backups", e);
    state.loadErrors.push(format(labels.backupsNotConverted, { error: e.message }));
  }
}

/** The config files as they were in a backup; every Graal tab opens again on them (app.js). */
export async function restoreBackup(name) {
  const done = await state.store.restoreBackup(name);
  await state.store.log("backup", format(labels.restored, { name }), done);
  await chrome.storage.local.set({ restoredAt: new Date().toISOString() });
}

/**
 * The model template becomes a section template, and every model with it (features/models/sections/migrate.js):
 * once, after a copy of the models and the old templates in backups/before-section-templates/. A model that still has
 * the old shape later (a copy put back from a backup) is moved on the next start-up the same way.
 */
async function moveToSectionTemplates(fresh) {
  const left = state.models.filter(needsSections);
  if (state.modelTemplate && !left.length) return;
  const copied = fresh ? 0 : await state.store.copyToBackups("before-section-templates", ["models", "templates/model"]);
  const { template, models } = toSections(state.templates, left, {
    langs: state.settings.langs,
    words: { ownLines: labels.ownLines },
    ctxOf: (m) => ctxFor(m, "en"),
    current: state.modelTemplate,
  });
  if (!state.modelTemplate || JSON.stringify(template) !== JSON.stringify(state.modelTemplate)) {
    await state.store.saveSectionTemplate(template);
    state.modelTemplate = template;
  }
  for (const m of models) await state.store.saveModel(m);
  state.models = state.models.map((m) => models.find((x) => x.id === m.id) || m);
  if (fresh && !left.length) return;
  await state.store.log("migration", labels.movedToSections, {
    models: models.length,
    ownText: models.filter((m) => Object.values(m.sections || {}).some((s) => typeof s.text === "string")).length,
    backup: copied ? "backups/before-section-templates/" : undefined,
  });
}

/** A model's own code in its tip links (features/models/tips.js): one no other model has, in the trash included. */
async function giveTipCode(m) {
  if (m.tipCode) return;
  const inTrash = await state.store.trashedTipCodes();
  m.tipCode = newTipCode(new Set([...state.models.map((x) => x.tipCode), ...inTrash].filter(Boolean)));
}

/** The models from before tip codes get theirs ("last modified" stays). */
async function giveTipCodes() {
  const left = state.models.filter((m) => !m.tipCode);
  for (const m of left) {
    await giveTipCode(m);
    await state.store.saveModel(m);
  }
  if (left.length) await state.store.log("migration", labels.tipCodes, { models: left.length });
}

/**
 * The sell offer and list post templates become section templates, and every offer with them
 * (features/sell/sections/migrate.js): once, after a copy of sell.json and the old templates in
 * backups/before-sell-section-templates/. An offer that still has the old shape later is moved the same way.
 */
async function moveSellToSections(fresh) {
  const offers = Object.values(state.sell.offers || {});
  const left = offers.filter(offerNeedsSections);
  if (state.sellTemplate && state.listTemplate && !left.length) return;
  const copied = fresh
    ? 0
    : await state.store.copyToBackups("before-sell-section-templates", [
        "templates/sell",
        "templates/list",
        "sell.json",
      ]);
  const portals = portalList(state.portals).map((p) => p.id);
  const { template, offers: moved } = sellToSections(latestSellTemplate("sell"), left, {
    portals,
    current: state.sellTemplate,
  });
  if (!state.sellTemplate) {
    await state.store.saveSectionTemplate(template, "sell");
    state.sellTemplate = template;
  }
  if (!state.listTemplate) {
    state.listTemplate = convertSellTemplate(latestSellTemplate("list"), { portals });
    await state.store.saveSectionTemplate(state.listTemplate, "list");
  }
  if (moved.length) {
    for (const o of moved) state.sell.offers[o.id] = o;
    await saveSell();
  }
  if (fresh && !left.length) return;
  await state.store.log("migration", labels.sellMovedToSections, {
    offers: moved.length,
    ownText: moved.filter((o) => Object.values(o.sections || {}).some((s) => typeof s.text === "string")).length,
    backup: copied ? "backups/before-sell-section-templates/" : undefined,
  });
}

/**
 * The offers follow your collection (features/sell/auto.js), and the sell template says how much a game was played by
 * them (features/sell/sections/played.js): once, after a copy of both in backups/before-offers-follow-collection/.
 */
async function followCollection(fresh) {
  const all = [...Object.values(state.sell.offers || {}), ...Object.values(state.sell.trash || {})].filter(Boolean);
  const old = needsPlayed(state.sellTemplate);
  const left = all.filter((o) => !o.typed);
  if (!old && !left.length) return;
  if (!fresh) await state.store.copyToBackups("before-offers-follow-collection", ["templates/sections", "sell.json"]);
  if (old) addPlayed(state.sellTemplate, all);
  for (const o of left) refreshOffer(o, state.bgg, state.settings.sleeves || []);
  // the offers first: stopped between the two, the template is still the old one and it's done again
  if (all.length) await saveSell();
  if (old) await state.store.saveSectionTemplate(state.sellTemplate, "sell");
  if (!fresh) await state.store.log("migration", labels.offersFollow, { offers: left.length });
}

/**
 * How you send what you sell comes from Settings › Delivery (features/sell/sections/deliveries.js): once, after a copy of
 * the templates and offers in backups/before-delivery/.
 */
async function moveDeliveries(fresh) {
  const templates = [state.sellTemplate, state.listTemplate];
  if (!templates.some(needsDeliveries)) return;
  const all = [...Object.values(state.sell.offers || {}), ...Object.values(state.sell.trash || {})].filter(Boolean);
  if (!fresh) await state.store.copyToBackups("before-delivery", ["templates/sections", "sell.json", "delivery.json"]);
  addDeliveries(templates, all, state.delivery);
  // the templates last: stopped before them, it's done again
  if (all.length) await saveSell();
  await saveDelivery();
  await state.store.saveSectionTemplate(state.sellTemplate, "sell");
  await state.store.saveSectionTemplate(state.listTemplate, "list");
  if (!fresh) await state.store.log("migration", labels.deliveries, { offers: all.length });
}

/** The sell template's ticks that lost their facts named again (features/sell/sections/labels.js). */
async function nameTicks() {
  if (!mendLabels(state.sellTemplate)) return;
  await state.store.saveSectionTemplate(state.sellTemplate, "sell");
  await state.store.log("migration", labels.ticksNamed);
}

export async function reloadModels() {
  state.models = await state.store.models();
  revokeThumbs();
}
function revokeThumbs() {
  for (const u of state.thumbUrls.values()) URL.revokeObjectURL(u);
  state.thumbUrls.clear();
}

export async function thumbUrl(id) {
  if (state.thumbUrls.has(id)) return state.thumbUrls.get(id);
  const f = await state.store.thumb(id);
  const u = f ? URL.createObjectURL(f) : "";
  state.thumbUrls.set(id, u);
  return u;
}

export async function setThumb(id, blob) {
  await state.store.saveThumb(id, blob);
  const old = state.thumbUrls.get(id);
  if (old) URL.revokeObjectURL(old);
  state.thumbUrls.delete(id);
  indexThumbs.delete(id); // the site panel's small copy too
  writeModelIndex();
}

/** Moves a model to trash/ and takes it off the lists (this tab's and the site panel's). */
export async function trashModel(id) {
  await state.store.trashModel(id);
  state.models = state.models.filter((m) => m.id !== id);
  const u = state.thumbUrls.get(id);
  if (u) URL.revokeObjectURL(u);
  state.thumbUrls.delete(id);
  indexThumbs.delete(id);
  writeModelIndex();
}

/* ---------- lookups over the loaded data (features/models/context.js, bound to this tab's state) ---------- */

export const latestTemplate = () => context.latestTemplate(state);
/** The model template (a section template: features/models/sections/). */
export const modelTemplate = () => state.modelTemplate;
/** Saves the model template (one file, no versions: a model's own text remembers what it came from). */
export async function saveModelTemplate(t) {
  await state.store.saveSectionTemplate(t);
  state.modelTemplate = t;
}
/** The sell offer template (kind "sell") or the list post template ("list"): section templates. */
export const sellTemplate = (kind = "sell") => (kind === "list" ? state.listTemplate : state.sellTemplate);
/** Saves the sell offer or list post template (one file each: an offer's own text remembers what it came from). */
export async function saveSellSectionTemplate(t) {
  const kind = t.kind === "list" ? "list" : "sell";
  await state.store.saveSectionTemplate(t, kind);
  state[kind === "list" ? "listTemplate" : "sellTemplate"] = t;
}
/** Saves a post's template (its kind: month, year, want). */
export async function savePostTemplate(t) {
  await state.store.saveSectionTemplate(t, t.kind);
  state.postTemplates[t.kind] = t;
}
export const gameExpansions = (game) => context.gameExpansions(state, game);
export const gameUpgrades = (game, bggId) => context.gameUpgrades(state, game, bggId);
export const gameNames = (lang) => context.gameNames(state, lang);
export const itemNames = (game, bggId, lang) => context.itemNames(state, game, bggId, lang);
export const siteLang = (site) => context.siteLang(state, site);
export const ctxFor = (model, lang) => context.ctxFor(state, model, lang);

/** Light or dark (Settings › Look) for every page and panel: core/ui/theme.js shows it. */
export const shareTheme = () => chrome.storage.local.set({ theme: state.settings.theme });

export async function saveSettings() {
  await state.store.saveSettings(state.settings);
  await writeAppFeatures(state.settings);
}

/** The forums the rich editor works on, after a change in this browser (recognised, taught, taken off). */
export const syncForumProfiles = () => syncForums(state.store);

/**
 * A new model's id from its title: one no loaded model, file on disk (another tab's model) or model moved to
 * trash has. Used by the editor and the import.
 */
export async function newModelId(title) {
  const base = slugify(title);
  const taken = async (id) => state.models.some((m) => m.id === id) || (await state.store.idTaken(id));
  let id = base;
  for (let n = 2; await taken(id); n++) id = `${base}-${n}`;
  return id;
}

/** Save a model. touch=false for bookkeeping (publish dates, sync links) that isn't an edit: "last modified" stays. */
export async function saveModel(m, { touch = true } = {}) {
  if (touch) m.updatedLocal = new Date().toISOString();
  await giveTipCode(m);
  await state.store.saveModel(m);
  const i = state.models.findIndex((x) => x.id === m.id);
  if (i >= 0) state.models[i] = m;
  else state.models.push(m);
  writeModelIndex();
}

/* ---------- model index for the site panel ---------- */

const indexThumbs = new Map(); // model id -> small data URL
async function smallThumb(id) {
  if (indexThumbs.has(id)) return indexThumbs.get(id);
  let url = "";
  try {
    const blob = await state.store.thumb(id);
    if (blob) {
      const img = await createImageBitmap(blob);
      const c = new OffscreenCanvas(72, Math.round((72 * img.height) / img.width) || 54);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const out = await c.convertToBlob({ type: "image/jpeg", quality: 0.7 });
      url = await new Promise((r) => {
        const fr = new FileReader();
        fr.onload = () => r(fr.result);
        fr.readAsDataURL(out);
      });
    }
  } catch {
    /* no thumbnail */
  }
  indexThumbs.set(id, url);
  return url;
}

/**
 * The site panel runs inside Printables / MakerWorld / the forum, where reading the config folder may need
 * a click Chrome doesn't allow there. So the app keeps a small index of the models in chrome.storage:
 * enough to list them, recognise an edit page and find forum posts.
 */
export const writeModelIndex = debounceAsync(async () => {
  if (!globalThis.chrome?.storage?.local || !state.store) return;
  const models = [];
  for (const m of state.models) {
    const pub = {};
    for (const [site, p] of Object.entries(m.published || {}))
      if (p?.url)
        pub[site] = {
          id: p.id || "",
          url: p.url,
          profileId: p.profileId || "",
          date: p.date || "",
          updated: p.updated || "",
        };
    models.push({ id: m.id, title: m.title, game: m.game, published: pub, thumb: await smallThumb(m.id) });
  }
  const forumTopic = (String(state.settings.publishUrls?.forum || "").match(/[?&]t=(\d+)/) || [])[1] || "";
  await chrome.storage.local.set({
    modelIndex: { at: new Date().toISOString(), models, forumTopic, forumUser: state.settings.forumUser || "" },
  });
}, 1500);

/* ---------- games.json (features/models/games-json.js): changed, then saved when something changed ---------- */

const editGames = async (changed) => changed && (await state.store.saveGames(state.games));
export const addExpansion = (game, name) => editGames(gamesJson.addExpansion(state.games, game, name));
export const removeExpansion = (game, name) => editGames(gamesJson.removeExpansion(state.games, game, name));
export const addUpgrade = (game, name) => editGames(gamesJson.addUpgrade(state.games, game, name));
export const removeUpgrade = (game, name) => editGames(gamesJson.removeUpgrade(state.games, game, name));
export const setGameName = (game, lang, name) => editGames(gamesJson.setGameName(state.games, game, lang, name));

/** Where each kind of sell template keeps its versions: the offer template (sell), the list post template (list). */
const SELL_TEMPLATES = { sell: "sellTemplates", list: "listTemplates" };
/** The versions of a kind of sell template, oldest first. @param {string} [kind] sell | list */
export const sellTemplatesOf = (kind = "sell") => state[SELL_TEMPLATES[kind] || SELL_TEMPLATES.sell];

/** The latest old version of the sell offer template (or of the list post template: kind "list"): what the move to section templates reads. */
export const latestSellTemplate = (kind = "sell") => sellTemplatesOf(kind)[sellTemplatesOf(kind).length - 1];

/** Save inserts.json (other people's inserts). */
export const saveInserts = () => state.store.file("inserts.json").save(state.inserts);

/** Save sell.json (your sell offers). */
export const saveSell = () => state.store.file("sell.json").save(state.sell);

/** Save earnings.json (sales without an offer, tips). */
export const saveEarnings = () => state.store.file("earnings.json").save(state.earnings);

/** Save delivery.json (your carriers). */
export const saveDelivery = () => state.store.file("delivery.json").save(state.delivery);

/** Save portals.json (your sale portals). */
export const savePortals = () => state.store.file("portals.json").save(state.portals);

/**
 * What the teaching panel saved on a portal's page (`portalTaught:<portal>`) -> portals.json. `portals`: the object
 * to change – the app's own (state.portals), or its reactive view when pages are showing it. -> the portals' names
 */
export const applyTaughtPortals = (portals = state.portals) =>
  applyTaught({
    portals,
    save: savePortals,
    log: (text, details) => state.store.log("portal", text, details),
  });

/**
 * Listings noted after putting offers up on portals (`portalListed:<offer>:<portal>`) -> sell.json. `sell`: the
 * object to change (state.sell, or its reactive view while pages show it). -> [{ offerId, portal, url }]
 */
export const applyListedOffers = (sell = state.sell) =>
  applyListed({
    sell,
    save: () => state.store.file("sell.json").save(state.sell),
    log: (text, details) => state.store.log("sell", text, details),
  });

/** Card counts read on BGG (`cardsRead:<time>`) -> bgg.json. `bgg`: the reactive one when a page shows it. */
export const applyReadCards = (bgg = state.bgg) =>
  applyCards({
    bgg,
    profile: state.profile,
    save: saveBgg,
    log: (text, details) => state.store.log("cards", text, details),
  });

/* ---------- languages, plans ---------- */

export async function savePlans() {
  await state.store.savePlans(state.plans);
}

/* ---------- BoardGameGeek ---------- */

// The token is a credential, not data: it stays in this browser (chrome.storage.local), not in the config folder.
// Each profile has its own (another BGG account).
export async function bggToken() {
  const key = profileKey("bggToken", state.profile);
  return (await chrome.storage.local.get(key))[key] || "";
}
export async function setBggToken(token) {
  const key = profileKey("bggToken", state.profile);
  if (token) await chrome.storage.local.set({ [key]: token });
  else await chrome.storage.local.remove(key);
}

/**
 * bgg.json was changed by another page (the capture panel saved an order): merge it into state.bgg in place, so
 * pages holding it (or its items) keep working on the current data and edits not saved yet are kept.
 */
export async function reloadBgg() {
  await state.store.refreshBgg(state.bgg);
  writeGamesIndex();
}

export const saveBgg = async () => {
  // items keep copies of their order's link, date and currency: the orders decide
  syncPaid(state.bgg, state.settings?.rates);
  // merges in what changed the file since this tab read it (state.bgg is updated in place)
  const r = await state.store.saveBgg(state.bgg);
  writeGamesIndex();
  return r;
};
export const saveGames = () => state.store.saveGames(state.games);

/* ---------- exchange rates ---------- */

/** Converter for prices: the NBP rate of the purchase date, the Settings rate when there's none yet. */
export const priceConverter = () => converter(state.rates, state.settings.rates);

/**
 * Fetch NBP rates for these purchase dates (and today, for prices without a date) unless known; saves
 * rates.json. Returns the number of requests (0 when everything was known, or fetching is off).
 */
export async function ensureRates(dates) {
  if (!state.settings.autoRates) return 0;
  const n = await fetchRates(state.rates, [...dates, isoToday()]);
  if (n) await state.store.saveRates(state.rates);
  return n;
}
/** Today where you are ("2026-12-29"). */
export const isoToday = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/** Make Settings' languages the ones offered everywhere; a site whose language was removed gets English. */
export const applyLanguages = () => applyLanguagesTo(state.settings);

/* ---------- what the panels leave for the app (features/orders/panel-sync.js, features/publish/results.js) ---------- */

/** chrome.storage `gamesIndex` for the capture panel (debounced). */
export const writeGamesIndex = gamesIndexWriter(() => state);
export const applySiteResults = () => applySiteResultsTo(app);
export const applyPurchases = () => applyPurchasesTo(app);
export const syncOrderRules = async () => (state.orderRules = await syncRules(state.store));
/** Rules and practice pages the capture panel queued; the panel then gets the rules again. */
export async function applyQueued() {
  const n = await applyQueuedTo(state.store);
  if (n) await syncOrderRules();
  return n;
}

/**
 * What logic modules get instead of importing this file (features/games/collection.js, publish/results.js,
 * orders/panel-sync.js): the data and the app's saving.
 */
export const app = {
  state,
  get store() {
    return state.store;
  },
  saveModel,
  saveBgg,
  saveGames,
  savePlans,
  reloadBgg,
  bggToken,
};
