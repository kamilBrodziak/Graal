// The profiles (core/data/profiles.js) as the Graal tab offers them: the sidebar's switch, the setup screen's list,
// Settings › Folders (rename, delete). The profile open is remembered by the browser (chrome.storage `profile`): Graal opens on
// the one you used last. Opening another one opens every Graal tab again on it (app.js listens for `profile`).
import { reactive } from "../core/vendor/reactivity.js";
import { moduleLabels } from "../core/ui/component/labels.js";
import { kvGet, kvSet, clearJob } from "../core/data/store.js";
import { listProfiles, createProfile, renameProfile, trashProfile, profileKey } from "../core/data/profiles.js";
import { SITES } from "../features/publish/sites.js";
import { syncShopProfiles } from "../features/orders/panel-sync.js";
import {
  state,
  syncForumProfiles,
  applyPurchases,
  applyQueued,
  applySiteResults,
  applyTaughtPortals,
  applyListedOffers,
  applyReadCards,
} from "./state.js";

const labels = await moduleLabels(import.meta.url);

/** sessionStorage: the profile just created opens on the setup screen's next step (what you'll use, models folder). */
export const NEW_PROFILE = "mg-new-profile";

// what the panels get from the open profile (written again when one opens), and work begun in it on a site
const CHANNELS = ["gamesIndex", "modelIndex", "orderRules", "portalFill", "portalTeach", "cardRead"];
const IN_FLIGHT = ["job:", "submit:"];

/** The profiles there are and the open one, for the sidebar and the setup screen. */
export const profiles = reactive({ current: "", all: [] });

export async function readProfiles() {
  profiles.current = state.profile;
  profiles.all = state.rootHandle ? await listProfiles(state.rootHandle) : [];
}

/**
 * Opens a profile in this browser: what the panels hold of the open one is finished in it (queued orders, taught
 * rules and portals, site profiles) and cleared, then every Graal tab opens again on `name`.
 * @param {string} name
 */
export async function openProfile(name) {
  await leaveProfile();
  const same = (await chrome.storage.local.get("profile")).profile === name;
  // in one change: the tabs see `profile` and open again (app.js) before reacting to the site profiles emptied
  await chrome.storage.local.set({ profile: name, shopProfiles: {}, forumProfiles: {} });
  // the same profile (another Graal folder chosen): no change for the tabs to see
  if (same) location.reload();
}

/** The open profile is left: what the panels left for it goes into it, what they hold of it is cleared. */
async function leaveProfile() {
  if (state.store) await finishPanelWork();
  const all = await chrome.storage.local.get(null);
  const begun = Object.keys(all).filter((k) => IN_FLIGHT.some((p) => k.startsWith(p)));
  await chrome.storage.local.remove([...CHANNELS, ...begun]);
  for (const site of Object.keys(SITES)) await clearJob(site).catch(() => {});
}

/** What the panels left for the open profile goes into it before another one opens (each as when the app opens). */
async function finishPanelWork() {
  const steps = [
    applySiteResults,
    applyPurchases,
    () => syncShopProfiles(state.store),
    applyQueued,
    () => applyTaughtPortals(),
    () => applyListedOffers(),
    () => applyReadCards(),
    syncForumProfiles,
  ];
  for (const step of steps) await step().catch((e) => console.error("Graal: before opening another profile", e));
}

/** A new, empty profile, opened on the setup screen's next step. Throws "ProfileName" (its `problem`) for a bad name. */
export async function newProfile(name) {
  const made = await createProfile(state.rootHandle, name);
  sessionStorage.setItem(NEW_PROFILE, made);
  await openProfile(made);
}

/**
 * Deletes the open profile: its folder goes to the Graal folder's trash/ (core/data/profiles.js trashProfile), what this
 * browser keeps for it is forgotten, and every Graal tab opens again on the list of profiles. -> the name in trash/
 */
export async function deleteOpenProfile() {
  const name = state.profile;
  await leaveProfile();
  const kept = await trashProfile(state.rootHandle, name);
  await kvSet(profileKey("modelsRoot", name), undefined);
  await kvSet(profileKey("insertsRoot", name), undefined);
  await chrome.storage.local.remove(profileKey("bggToken", name));
  // no profile open: the setup screen's list (app.js opens every tab again)
  await chrome.storage.local.set({ profile: "", shopProfiles: {}, forumProfiles: {} });
  return kept;
}

/** Renames the open profile and its folder; what this browser keeps for it follows. Every Graal tab opens again. */
export async function renameOpenProfile(name) {
  const from = state.profile;
  const to = await renameProfile(state.rootHandle, from, name);
  if (to === from) return;
  const models = await kvGet(profileKey("modelsRoot", from));
  if (models) await kvSet(profileKey("modelsRoot", to), models);
  await kvSet(profileKey("modelsRoot", from), undefined);
  const inserts = await kvGet(profileKey("insertsRoot", from));
  if (inserts) await kvSet(profileKey("insertsRoot", to), inserts);
  await kvSet(profileKey("insertsRoot", from), undefined);
  const tokenKey = profileKey("bggToken", from);
  const token = (await chrome.storage.local.get(tokenKey))[tokenKey];
  if (token) await chrome.storage.local.set({ [profileKey("bggToken", to)]: token });
  await chrome.storage.local.remove(tokenKey);
  // every Graal tab opens again on it (app.js)
  await chrome.storage.local.set({ profile: to });
}

/** Why a name can't be a profile's, in words (core/data/profiles.js nameProblem's answer). @param {string} problem */
export const problemText = (problem) => (problem ? labels[`name_${problem}`] || problem : "");
