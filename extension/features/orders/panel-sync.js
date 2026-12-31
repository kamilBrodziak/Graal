// @ts-check
// The capture panel only has chrome.storage: what it needs from the app (your collection, your rules, site profiles)
// and the purchases it queues (applied to bgg.json by features/orders/purchases.js). The functions get what they
// work on (the config store, or the app: app/state.js `app`) instead of importing the app.
import { BASE, setLanguages } from "../../core/lang.js";
import { gamesIndex, applyPurchase } from "./purchases.js";
import { mergeProfiles } from "./profiles.js";
import { debounceAsync } from "../../core/async.js";
import { applyRuleChange } from "./capture/teach.js";
import { entriesWithPrefix } from "../../core/storage.js";

/**
 * What the order-capture panel needs to match lines (it has no folder access): chrome.storage `gamesIndex`.
 * -> a debounced writer of the data `getData()` returns ({ bgg, settings })
 */
export function gamesIndexWriter(getData) {
  return debounceAsync(async () => {
    const { bgg, settings } = getData();
    if (!globalThis.chrome?.storage?.local || !bgg) return;
    const langs = setLanguages(settings.languages).filter((l) => l.id !== BASE);
    await chrome.storage.local.set({ gamesIndex: gamesIndex(bgg, settings, langs) });
  }, 800);
}

/**
 * Site profiles (taught in the capture panel, which only has chrome.storage): the config folder's shops.json is
 * the real copy. Both copies are merged per site (newer wins) and written back where they differ.
 */
export async function syncShopProfiles(store) {
  if (!globalThis.chrome?.storage?.local || !store) return;
  const file = (await store.shops()) || {};
  const local = (await chrome.storage.local.get("shopProfiles")).shopProfiles || {};
  const merged = mergeProfiles(file, local);
  if (JSON.stringify(merged) !== JSON.stringify(file)) await store.saveShops(merged);
  if (JSON.stringify(merged) !== JSON.stringify(local)) await chrome.storage.local.set({ shopProfiles: merged });
}

/**
 * Your order reader rules (config folder rules/orders.json) for the capture panel: chrome.storage `orderRules`.
 * -> the rules, or null
 */
export async function syncOrderRules(store) {
  if (!globalThis.chrome?.storage?.local || !store) return null;
  let rules = null;
  try {
    rules = (await store.orderRules()) || null;
  } catch (e) {
    console.warn("Graal: rules/orders.json can't be read", e);
  }
  await chrome.storage.local.set({ orderRules: rules });
  return rules;
}

/**
 * Purchases queued by the capture panel (`purchase:<time>` in chrome.storage) -> bgg.json. -> lines applied
 * Under the `mg-apply-purchases` lock (other app tabs, the capture panel's direct save), applied to the file as it
 * is on disk, and taken off the queue only once written: a save that fails leaves them queued for next time.
 * @param {{ store: any, state?: any, reloadBgg: () => Promise<void> }} app
 */
export async function applyPurchases(app) {
  if (!globalThis.chrome?.storage?.local || !app.store) return 0;
  const run = async () => {
    const all = await entriesWithPrefix(["purchase:"]);
    const keys = Object.keys(all).sort();
    if (!keys.length) return 0;
    let n = 0;
    await app.store.updateBgg((d) => {
      d.items ||= {};
      d.extras ||= {};
      d.bundles ||= {};
      d.orders ||= {};
      for (const k of keys) n += applyPurchase(d, all[k], n, app.state?.settings?.rates);
    });
    await chrome.storage.local.remove(keys);
    // the file now has them: the app's copy (and the pages holding it) too
    await app.reloadBgg();
    return n;
  };
  return globalThis.navigator?.locks ? navigator.locks.request("mg-apply-purchases", run) : run();
}

/**
 * What the capture panel queued when it couldn't reach the config folder itself: rule changes you accepted
 * (`ruleChange:<time>`, into rules/orders.json) and practice pages (`training:<time>`, into training/).
 * -> how many were written (the caller then copies the rules to the panel again: syncOrderRules)
 */
export async function applyQueued(store) {
  if (!globalThis.chrome?.storage?.local || !store) return 0;
  const all = await entriesWithPrefix(["ruleChange:", "training:"]);
  let n = 0;
  for (const [k, v] of Object.entries(all)) {
    if (k.startsWith("ruleChange:")) {
      await store.file("rules/orders.json").update((f) => applyRuleChange(f, v));
      const what = v.forget
        ? "taken back in the capture panel was removed from"
        : "taught in the capture panel was added to";
      await store.log("rules", `A reading rule ${what} rules/orders.json`, v);
    } else if (k.startsWith("training:") && v?.name) await store.file(v.name).save(v.page);
    else continue;
    await chrome.storage.local.remove(k);
    n++;
  }
  return n;
}
