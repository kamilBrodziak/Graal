// @ts-check
// Saving a captured order straight into the config folder from the capture panel, without Graal open. The
// panel is an extension page, so it can reach the config folder's handle (IndexedDB) and ask for access with your
// click on Save. When it can't (no folder yet, access refused, or Chrome keeps the panel's storage apart inside a
// shop's page), the purchase is queued as before and the app applies it when it's next open.
import { ConfigStore } from "../../../core/data/store.js";
import { openedProfile } from "../../../core/data/profiles.js";
import { checkBgg } from "../../games/validate.js";
import { applyPurchase, gamesIndex } from "../purchases.js";
import { moduleLabels, format } from "../../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

/**
 * The config folder from the panel (asking for access needs your click: call it from one), or why not.
 * @returns {Promise<{ store: ConfigStore } | { store: null, why: string }>}
 */
export async function openConfigStore() {
  let handle;
  try {
    handle = /** @type {any} the permission calls are missing from lib.dom */ ((await openedProfile()).root);
  } catch (e) {
    return { store: null, why: format(labels.noStorage, { error: e.message }) };
  }
  if (!handle) return { store: null, why: labels.noConfig };
  try {
    const opts = { mode: "readwrite" };
    let perm = await handle.queryPermission(opts);
    if (perm !== "granted") perm = await handle.requestPermission(opts);
    if (perm !== "granted") return { store: null, why: "access to the config folder wasn't allowed" };
  } catch (e) {
    return { store: null, why: `the config folder can't be opened from here (${e.message})` };
  }
  // the profile open in this browser (looked up once access is there)
  const { dir } = await openedProfile();
  if (!dir) return { store: null, why: labels.noProfile };
  return { store: new ConfigStore(dir, { shared: handle, validators: { "bgg.json": checkBgg } }) };
}

/**
 * @param {any} record the purchase (session.js purchase().record)
 * @param {any} index the panel's gamesIndex (its currencies, languages, shipping tax are kept)
 * @returns {Promise<{ ok: true, applied: number } | { ok: false, why: string }>}
 */
export async function saveDirect(record, index) {
  const opened = await openConfigStore();
  if (!opened.store) return { ok: false, why: /** @type {{ why: string }} */ (opened).why };
  const store = opened.store;
  let applied = 0;
  let db;
  const apply = async () => {
    db = await store.updateBgg((d) => {
      d.items ||= {};
      d.extras ||= {};
      d.bundles ||= {};
      d.orders ||= {};
      applied = applyPurchase(d, record, 0, index.rates);
    });
  };
  // the same lock as the app's applying (panel-sync.js): one at a time
  await (globalThis.navigator?.locks ? navigator.locks.request("mg-apply-purchases", apply) : apply());
  await store.log(
    "purchase",
    `Captured order saved from the capture panel: ${applied} of ${record.lines.length} lines`,
    {
      url: record.order?.url || record.url || "",
    },
  );
  // what the panel knows about your collection, and a nudge for open Graal tabs to read bgg.json again
  await chrome.storage.local.set({
    gamesIndex: { ...gamesIndex(db, index, index.langs || []), currencies: index.currencies, currency: index.currency },
    bggChangedAt: Date.now(),
  });
  return { ok: true, applied };
}
