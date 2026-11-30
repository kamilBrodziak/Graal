// @ts-check
// chrome.storage.local entries by key prefix ("purchase:", "result:"…) without reading everything: the storage
// also holds the site panel's model index with thumbnails, which the app's queue checks don't need.

/**
 * The entries whose key starts with one of `prefixes`. @param {string[]} prefixes
 * @returns {Promise<Record<string, any>>}
 */
export async function entriesWithPrefix(prefixes) {
  /** @type {any} chrome.storage.local (getKeys is newer than the type definitions) */
  const area = chrome.storage.local;
  // getKeys: Chrome 130+; older Chrome reads everything once
  if (typeof area.getKeys !== "function") {
    const all = await area.get(null);
    return Object.fromEntries(Object.entries(all).filter(([k]) => prefixes.some((p) => k.startsWith(p))));
  }
  const keys = (await area.getKeys()).filter((k) => prefixes.some((p) => k.startsWith(p)));
  return keys.length ? area.get(keys) : {};
}
