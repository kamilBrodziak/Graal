// The config folder's data, read: settings, templates (descriptions, sell offers), sale portals, games.json, plans, rates, bgg.json, models. The app
// (state.js) loads it and then does its start-up work (migrations, the panels' queues); a site panel opens it
// read-only to build a publish job (openWorkspace) – no start-up work, nothing written.
import { ConfigStore, kvGet, permissionOf } from "../core/data/store.js";
import { defaultTemplate } from "../features/models/template.js";
import { defaultSellTemplate } from "../features/sell/template/defaults.js";
import { defaultListTemplate, upgradeListTemplate } from "../features/sell/template/list.js";
import { upgradeOffer } from "../features/sell/offers.js";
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
  const sellTemplates = await store.templates("sell");
  const listTemplates = await store.templates("list");
  // saved before the Offers section had its groups: shown with them (saved so with your next change)
  listTemplates.forEach(upgradeListTemplate);
  const plans = await store.plans();
  plans.items ||= [];
  const bgg = (await store.bgg()) || emptyDb();
  bgg.extras ||= {};
  bgg.orders ||= {};
  return {
    settings,
    templates: templates.length ? templates : [defaultTemplate()],
    sellTemplates: sellTemplates.length ? sellTemplates : [defaultSellTemplate()],
    listTemplates: listTemplates.length ? listTemplates : [defaultListTemplate()],
    portals: { portals: {}, ...((await store.file("portals.json").read()) || {}) },
    sell: sellOffers((await store.file("sell.json").read()) || {}, settings.currency),
    games: await store.games(),
    plans,
    rates: (await store.rates()) || emptyRates(),
    bgg,
    models: modelId ? [await store.model(modelId)].filter(Boolean) : await store.models(),
  };
}

/** sell.json as the app holds it: offers saved while prices were text get numbers (saved so with your next change). */
function sellOffers(file, currency) {
  const sell = { offers: {}, ...file };
  for (const o of Object.values(sell.offers)) upgradeOffer(o, currency || "PLN");
  return sell;
}

/**
 * The data for a page outside the MyGrail tab (a site panel): { store, modelsRoot, ...loadData }.
 * Throws "NeedsPermission" when a folder needs a click to allow access (the app tab asks then).
 */
export async function openWorkspace({ modelId } = {}) {
  const configHandle = await kvGet("configDir");
  const modelsRoot = (await kvGet("modelsRoot")) || null;
  const needs = (what) =>
    Object.assign(new Error(what === "config" ? labels.configNeedsOk : labels.modelsNeedsOk), {
      name: "NeedsPermission",
    });
  if ((await permissionOf(configHandle)) !== "granted") throw needs("config");
  if (modelsRoot && (await permissionOf(modelsRoot)) !== "granted") throw needs("models");
  const store = new ConfigStore(configHandle, { validators: VALIDATORS });
  return { store, modelsRoot, ...(await loadData(store, { modelId })) };
}
