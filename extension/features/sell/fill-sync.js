// @ts-check
// The app's side of putting an offer up on a sale portal: handing the fill job to the background (it opens the
// portal's "new offer" page with the fill panel: background.js openFill) with the offer's photos in IndexedDB, and
// taking in the listing's address the background (or the panel) noted once you published
// (`portalListed:<offer>:<portal>` in chrome.storage) into sell.json.
import { entriesWithPrefix } from "../../core/storage.js";
import { kvGet, kvSet } from "../../core/data/store.js";

/**
 * Asks for access to the portal's pages (call it first in your click: Chrome asks only then).
 * @param {string} url the portal's "new offer" page -> "ok" | "noUrl" | "refused"
 */
export async function askPortalAccess(url) {
  let origin;
  try {
    origin = new URL(url).origin;
  } catch {
    return "noUrl";
  }
  if (!/^https?:/.test(origin)) return "noUrl";
  return (await chrome.permissions.request({ origins: [`${origin}/*`] })) ? "ok" : "refused";
}

/** The photos a fill hands over, in IndexedDB (`fillfile:<n>`: the fill panel, also the extension's, reads them). @param {File[]} files */
export async function storeFillFiles(files) {
  const before = Number(await kvGet("fillfiles")) || 0;
  for (let i = 0; i < before; i++) await kvSet(`fillfile:${i}`, undefined);
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    try {
      await kvSet(`fillfile:${i}`, f);
    } catch {
      // a file Chrome won't store straight from disk: a copy in memory
      await kvSet(
        `fillfile:${i}`,
        new File([await f.arrayBuffer()], f.name, { type: f.type, lastModified: f.lastModified }),
      );
    }
  }
  await kvSet("fillfiles", files.length);
}

/** The fill job to the background: it opens the portal's page with the fill panel. @param {any} job (fill.js fillJob) */
export const sendFill = (job) =>
  chrome.runtime.sendMessage({ type: "fillPortal", url: job.portal.url, fill: JSON.parse(JSON.stringify(job)) });

/**
 * The listings noted after a fill -> sell.json: an offer's `listings[portal]`, the list post's `lists[portal]`;
 * saved, logged, taken off the queue. -> [{ offerId, portal, url }]
 * @param {{ sell: any, save: () => Promise<any>, log: (text: string, details: any) => Promise<any> }} to
 *   sell: sell.json's object as the app holds it (reactive in the app: the page shows the change)
 */
export async function applyListed(to) {
  if (!globalThis.chrome?.storage?.local) return [];
  const all = await entriesWithPrefix(["portalListed:"]);
  const keys = Object.keys(all);
  if (!keys.length) return [];
  const done = [];
  for (const k of keys) {
    const [, offerId, portal] = k.split(":");
    const v = all[k];
    if (!v?.url || !portal) continue;
    const at = String(v.at || new Date().toISOString()).slice(0, 10);
    if (offerId === "list") (to.sell.lists ||= {})[portal] = { url: v.url, at };
    else {
      const offer = to.sell.offers?.[offerId];
      if (!offer) continue;
      (offer.listings ||= {})[portal] = { url: v.url, at };
      offer.updatedAt = new Date().toISOString();
    }
    done.push({ offerId, portal, url: v.url });
  }
  await to.save();
  for (const d of done)
    await to.log(`Recorded the listing on ${d.portal}: ${d.url}`, { offer: d.offerId, portal: d.portal, url: d.url });
  await chrome.storage.local.remove(keys);
  return done;
}
