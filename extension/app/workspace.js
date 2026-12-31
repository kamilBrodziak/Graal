// The open profile's data (its config folder), read: settings, templates (descriptions, sell offers), sale portals, games.json, plans, rates, bgg.json, models, other people's inserts. The app
// (state.js) loads it and then does its start-up work (migrations, the panels' queues); a site panel opens it
// read-only to build a publish job (openWorkspace) – no start-up work, nothing written.
import { ConfigStore, permissionOf } from "../core/data/store.js";
import { openedProfile } from "../core/data/profiles.js";
import { defaultTemplate } from "../features/models/template.js";
import { defaultSellTemplate, upgradeSellTemplate } from "../features/sell/template/defaults.js";
import { defaultListTemplate, upgradeListTemplate } from "../features/sell/template/list.js";
import { POST_KINDS, defaultPostTemplate } from "../features/posts/defaults.js";
import { upgradeOffer } from "../features/sell/offers.js";
import { emptyBook } from "../features/earnings/book.js";
import { emptyDb } from "../features/games/bgg.js";
import { emptyRates } from "../features/games/rates.js";
import { checkBgg } from "../features/games/validate.js";
import { withDefaults } from "./settings.js";
import { moduleLabels } from "../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

/** The checks every page saving the config folder runs (bgg.json's shape). */
export const VALIDATORS = { "bgg.json": checkBgg };

/**
 * Reads the data. `templates` gets the default template when there's none (not saved: the app saves it).
 * `modelId`: only that model (a site panel publishing one), not every model file.
 * @param {ConfigStore} store @param {{ modelId?: string }} [opts]
 */
export async function loadData(store, { modelId } = {}) {
  const settings = withDefaults(await store.settings());
  const templates = await store.templates();
  const modelTemplate = await store.sectionTemplate();
  const sellTemplate = await store.sectionTemplate("sell");
  const listTemplate = await store.sectionTemplate("list");
  const sellTemplates = await store.templates("sell");
  const listTemplates = await store.templates("list");
  // saved before the Offers section had its groups: shown with them (saved so with your next change)
  listTemplates.forEach(upgradeListTemplate);
  // saved before offer types had their own sections: shown with them (saved so with your next change)
  sellTemplates.forEach(upgradeSellTemplate);
  const postTemplates = {};
  for (const kind of POST_KINDS) postTemplates[kind] = (await store.sectionTemplate(kind)) || defaultPostTemplate(kind);
  const plans = await store.plans();
  plans.items ||= [];
  const bgg = (await store.bgg()) || emptyDb();
  bgg.extras ||= {};
  bgg.orders ||= {};
  return {
    settings,
    templates: templates.length ? templates : [defaultTemplate()],
    // the model template (null until the app's start-up moves to section templates: state.js)
    modelTemplate,
    // the sell offer and list post templates (null until the start-up moves them: state.js)
    sellTemplate,
    listTemplate,
    // the posts' templates by kind (the default until your first change saves it)
    postTemplates,
    sellTemplates: sellTemplates.length ? sellTemplates : [defaultSellTemplate()],
    listTemplates: listTemplates.length ? listTemplates : [defaultListTemplate()],
    portals: { portals: {}, ...((await store.file("portals.json").read()) || {}) },
    delivery: { carriers: {}, ...((await store.file("delivery.json").read()) || {}) },
    sell: sellOffers((await store.file("sell.json").read()) || {}, settings.currency),
    inserts: { inserts: {}, ...((await store.file("inserts.json").read()) || {}) },
    earnings: { ...emptyBook(), ...((await store.file("earnings.json").read()) || {}) },
    games: await store.games(),
    plans,
    rates: (await store.rates()) || emptyRates(),
    bgg,
    models: modelId ? [await store.model(modelId)].filter(Boolean) : await store.models(),
  };
}

/** sell.json as the app holds it: offers saved while prices were text get numbers, a sold one its sale (saved so with
 * your next change). */
function sellOffers(file, currency) {
  const sell = { offers: {}, ...file };
  for (const o of Object.values(sell.offers)) upgradeOffer(o, currency || "PLN");
  return sell;
}

/**
 * The data for a page outside the Graal tab (a site panel): { store, modelsRoot, ...loadData }.
 * Throws "NeedsPermission" when a folder needs a click to allow access (the app tab asks then).
 */
export async function openWorkspace({ modelId } = {}) {
  const { root, modelsRoot } = await openedProfile();
  const needs = (what) =>
    Object.assign(new Error(what === "config" ? labels.configNeedsOk : labels.modelsNeedsOk), {
      name: "NeedsPermission",
    });
  if ((await permissionOf(root)) !== "granted") throw needs("config");
  if (modelsRoot && (await permissionOf(modelsRoot)) !== "granted") throw needs("models");
  // (looked up once access is there)
  const { dir } = await openedProfile();
  if (!dir) throw new Error(labels.noProfile);
  const store = new ConfigStore(dir, { shared: root, validators: VALIDATORS });
  return { store, modelsRoot, ...(await loadData(store, { modelId })) };
}
