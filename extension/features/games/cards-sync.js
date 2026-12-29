// @ts-check
// The app's side of reading card counts from BGG: starting it (background.js opens the first game's Card Sets page with
// the reader's panel: cards/) and taking what the panel read (`cardsRead:<time>` in chrome.storage) into bgg.json.
import { entriesWithPrefix } from "../../core/storage.js";
import { cardsUrl, pagesToRead, setCards } from "./cards.js";

/**
 * Opens the first page to read (throws "OldBackground" when the extension wasn't reloaded after an update). -> how many there are (0: nothing to read, nothing opened)
 * @param {import("./cards.js").Group[]} groups @param {{ profile: string, lang: string, again?: boolean }} opts
 */
export async function startReading(groups, { profile, lang, again = false }) {
  const { cardRead: last } = await chrome.storage.local.get("cardRead");
  const later = last?.profile === profile ? last.skipped || [] : [];
  const games = pagesToRead(groups, { again, later });
  if (!games.length) return 0;
  // what was skipped is remembered until it's read, also when only one game is read in between
  const skipped = later.filter((/** @type {string} */ id) => !games.some((g) => g.id === id));
  const read = JSON.parse(JSON.stringify({ profile, lang, games, at: 0, counted: 0, skipped }));
  const answer = await chrome.runtime.sendMessage({ type: "readCards", url: cardsUrl(games[0]), read });
  // Graal's files are newer than its background, still running from before: it doesn't know the message
  if (!answer?.opening) throw Object.assign(new Error("the background is older"), { name: "OldBackground" });
  return games.length;
}

/**
 * The cards read (or typed in the reader's panel) -> your items, saved, logged, taken off the queue. What another
 * profile's reading left stays for it. -> how many items got their cards
 * @param {{ bgg: any, profile: string, save: () => Promise<any>, log: (text: string, details: any) => Promise<any> }} to
 *   bgg: bgg.json's object as the app holds it (reactive in the app: the page shows the change)
 */
export async function applyCards(to) {
  if (!globalThis.chrome?.storage?.local || !to.bgg?.items) return 0;
  const all = await entriesWithPrefix(["cardsRead:"]);
  const keys = Object.keys(all)
    .filter((k) => all[k]?.profile === to.profile)
    .sort();
  if (!keys.length) return 0;
  const names = [];
  let checked = 0;
  for (const k of keys) {
    for (const [id, cards] of Object.entries(all[k].items || {})) {
      const it = to.bgg.items[id];
      if (!it || !Array.isArray(/** @type {any} */ (cards)?.sets)) continue;
      setCards(it, /** @type {any} */ (cards));
      names.push(it.name);
    }
    // seen against BGG's page and kept as they were
    for (const id of all[k].checked || []) {
      const cards = to.bgg.items[id]?.cards;
      if (!cards) continue;
      cards.checked = all[k].at;
      checked++;
    }
  }
  if (names.length || checked) await to.save();
  if (names.length) await to.log(`Card counts: ${names.join(", ")}`, { items: names.length });
  await chrome.storage.local.remove(keys);
  return names.length;
}
