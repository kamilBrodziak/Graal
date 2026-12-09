// @ts-check
// The app's side of teaching a sale portal (Settings › Portals › Teach…): starting it – access to the portal's pages,
// then its "new offer" page in a new tab with the teaching panel (background.js puts the panel in again at every page
// of that tab) – and taking in what the panel saved (`portalTaught:<portal>` in chrome.storage) into portals.json.
import { entriesWithPrefix } from "../../core/storage.js";
import { limitsFrom, newDraft } from "./teaching.js";

/**
 * Opens the portal's "new offer" page with the teaching panel. Call it from your click: Chrome asks for access to
 * the portal's pages first (the panel must come back on each page of a form that spans several).
 * @param {any} portal (portals.js portalList) @param {string} lang the app's language (the panel's words)
 * @returns {Promise<"opened" | "noUrl" | "refused">}
 */
export async function startTeaching(portal, lang) {
  // a plain copy: the Settings page holds the portal as a reactive proxy, which structuredClone (newDraft, from what
  // was taught before) and messages can't take
  portal = JSON.parse(JSON.stringify(portal));
  let origin;
  try {
    origin = new URL(portal.url).origin;
  } catch {
    return "noUrl";
  }
  if (!/^https?:/.test(origin)) return "noUrl";
  const ok = await chrome.permissions.request({ origins: [`${origin}/*`] });
  if (!ok) return "refused";
  const teach = {
    portal: {
      id: portal.id,
      name: portal.name,
      url: portal.url,
      fields: portal.fields,
      titleMax: portal.titleMax,
      textMax: portal.textMax,
    },
    draft: newDraft(portal),
    lang,
  };
  await chrome.runtime.sendMessage({ type: "teachPortal", url: portal.url, teach });
  return "opened";
}

/**
 * What the teaching panel saved -> your changes to the portals (`taught`, and the limits its form showed when you
 * haven't set them), saved; taken off the queue once saved. -> the names of the portals taught
 * @param {{ portals: any, save: () => Promise<any>, log: (text: string, details: any) => Promise<any> }} to
 *   portals: portals.json's object as the app holds it (reactive in the app: the page shows the change)
 */
export async function applyTaught(to) {
  if (!globalThis.chrome?.storage?.local) return [];
  const all = await entriesWithPrefix(["portalTaught:"]);
  const keys = Object.keys(all);
  if (!keys.length) return [];
  const names = [];
  to.portals.portals ||= {};
  for (const k of keys) {
    const v = all[k];
    if (!v?.portalId || !v.taught) continue;
    const own = (to.portals.portals[v.portalId] ||= {});
    own.taught = v.taught;
    Object.assign(own, limitsFrom(v.portal, v.taught));
    names.push(v.name || v.portalId);
  }
  await to.save();
  for (const k of keys) {
    const v = all[k];
    if (v?.taught)
      await to.log(`Taught how to fill in ${v.name || v.portalId}'s "new offer" form`, {
        portal: v.portalId,
        screens: v.taught.screens.length,
        fields: v.taught.screens.flatMap((/** @type {any} */ s) => s.fields.map((/** @type {any} */ f) => f.id)),
      });
  }
  await chrome.storage.local.remove(keys);
  return names;
}
