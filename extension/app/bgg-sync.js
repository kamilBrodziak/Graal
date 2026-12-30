// Whether BGG sync works here: your BGG username and an API token (Settings › Accounts). Without it the collection
// comes from BGG's CSV export, which has no plays one by one, designers, mechanics, descriptions, box sizes, covers or
// a game's other expansions: what's built on those is hidden, or `syncNote` says in a line what it needs.
import { ref } from "../core/vendor/reactivity.js";
import { profileKey } from "../core/data/profiles.js";
import { moduleLabels } from "../core/ui/component/labels.js";
import { state, bggToken } from "./state.js";
import { rs } from "./reactive-state.js";

const labels = await moduleLabels(import.meta.url);

/** The open profile has a token (taken as true until it's read, a moment after the start). */
const hasToken = ref(true);
let readFor = "";

async function readToken() {
  hasToken.value = !!(await bggToken());
}

// saved or removed in Settings, in any tab
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && profileKey("bggToken", state.profile) in changes) readToken();
});

/** ↻ Sync can read your collection from BGG. */
export function bggSync() {
  if (readFor !== state.profile) {
    readFor = state.profile;
    readToken();
  }
  return hasToken.value && !!rs.settings.bggUsername?.trim();
}

/**
 * What to say where BGG's data is missing: `text` (it comes with ↻ Sync) while sync works, else what needs it.
 * @param {"details" | "makeup" | "plays" | "played" | "expansions" | "decades" | "ratings"} what @param {string} text
 */
export const syncNote = (what, text) => (bggSync() ? text : labels[`needs_${what}`]);
