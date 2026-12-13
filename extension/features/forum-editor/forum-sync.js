// @ts-check
// The app's side of the rich editor: the forums (forums.json in the config folder and chrome.storage `forumProfiles`,
// which background.js and the forum pages read – recognising a forum and Teach these write there) kept the same, and
// Settings › Features copied to chrome.storage `appFeatures` (whether the editor is on, whether orders are captured,
// the app's language).
import { mergeForums } from "./profiles.js";
import { featuresOf } from "../../app/features.js";

/**
 * forums.json and chrome.storage `forumProfiles` -> both the same (per forum, the copy changed last).
 * @param {{ forums: () => Promise<any>, saveForums: (p: any) => Promise<any> }} store -> the forums, or null
 */
export async function syncForums(store) {
  if (!globalThis.chrome?.storage?.local || !store) return null;
  const file = (await store.forums()) || {};
  const local = (await chrome.storage.local.get("forumProfiles")).forumProfiles || {};
  const merged = mergeForums(file, local);
  if (JSON.stringify(merged) !== JSON.stringify(file)) await store.saveForums(merged);
  if (JSON.stringify(merged) !== JSON.stringify(local)) await chrome.storage.local.set({ forumProfiles: merged });
  return merged;
}

/** Settings › Features (and the app's language) for background.js and the forum pages. @param {any} settings */
export async function writeAppFeatures(settings) {
  if (!globalThis.chrome?.storage?.local) return;
  const want = {
    forumEditor: !!settings?.features?.forumEditor,
    quoteSpoilerOver: Number(settings?.features?.quoteSpoilerOver) || 0,
    orders: featuresOf(settings).orders,
    models: featuresOf(settings).models,
    lang: settings?.uiLanguage || "en",
  };
  const { appFeatures } = await chrome.storage.local.get("appFeatures");
  if (JSON.stringify(appFeatures) !== JSON.stringify(want)) await chrome.storage.local.set({ appFeatures: want });
}
