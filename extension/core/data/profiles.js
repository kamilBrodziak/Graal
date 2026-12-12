// @ts-check
// Profiles: one Graal folder (the folder you choose at setup, its handle in IndexedDB `configDir`) holds a folder per
// profile, each a whole config folder of its own (store.js's layout), and what every profile shares:
//
//   <Graal folder>/
//     rates.json               NBP exchange rates per day (fetched once for every profile)
//     backups/rates.json/…     its earlier versions
//     profiles/<name>/         a profile: settings.json, bgg.json, models/… (the folder's name is the profile's name)
//     trash/<name>-<time>/     a deleted profile (never removed for good: move it back to profiles/ to restore it)
//
// One profile is open in the whole browser at a time: its name is chrome.storage `profile`. What this browser keeps for
// a profile (its models folder, its BGG token) is kept under its name (`modelsRoot:<name>`, `bggToken:<name>`).

import { kvGet } from "./store.js";

export const PROFILES_DIR = "profiles";
const TRASH_DIR = "trash";

// what Windows (and so a folder) can't have in a name (and characters below a space)
const BAD_CHARS = /[<>:"/\\|?*]/;
const hasControl = (/** @type {string} */ s) => [...s].some((c) => c.charCodeAt(0) < 32);
const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
const MAX_LENGTH = 40;

/** Two names are the same profile when they differ only in case (Windows sees one folder). */
export const sameName = (/** @type {string} */ a, /** @type {string} */ b) =>
  a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;

/**
 * Why a profile can't be called this, or "" when it can. `taken`: the profiles there are (`except`: the profile being
 * renamed, so a change of case only is allowed).
 * @param {string} name @param {string[]} taken @param {string} [except]
 * @returns {"" | "empty" | "chars" | "reserved" | "long" | "taken"}
 */
export function nameProblem(name, taken, except = "") {
  const n = String(name || "").trim();
  if (!n) return "empty";
  if (BAD_CHARS.test(n) || hasControl(n) || /[. ]$/.test(n) || n === "..") return "chars";
  if (RESERVED.test(n)) return "reserved";
  if (n.length > MAX_LENGTH) return "long";
  if (taken.some((t) => sameName(t, n) && !(except && sameName(t, except)))) return "taken";
  return "";
}

/** @param {FileSystemDirectoryHandle} root @param {boolean} [create] */
const profilesDir = (root, create = false) => root.getDirectoryHandle(PROFILES_DIR, { create });

/** The profiles in the Graal folder, by name. @param {FileSystemDirectoryHandle} root @returns {Promise<string[]>} */
export async function listProfiles(root) {
  /** @type {any} lib.dom has no entries() on a folder */
  let d;
  try {
    d = await profilesDir(root);
  } catch {
    return [];
  }
  const out = [];
  for await (const [name, h] of d.entries()) if (h.kind === "directory") out.push(name);
  return out.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

/** A profile's folder, or null when there's none. @param {FileSystemDirectoryHandle} root @param {string} name */
export async function profileDir(root, name) {
  if (!name) return null;
  try {
    return await (await profilesDir(root)).getDirectoryHandle(name);
  } catch {
    return null;
  }
}

/**
 * A new, empty profile. Throws when the name can't be used (the error's `problem`: nameProblem's answer).
 * @param {FileSystemDirectoryHandle} root @param {string} name -> the name as saved (trimmed)
 */
export async function createProfile(root, name) {
  const n = String(name || "").trim();
  refuse(nameProblem(n, await listProfiles(root)));
  await (await profilesDir(root, true)).getDirectoryHandle(n, { create: true });
  return n;
}

/**
 * Renames a profile: its folder gets the new name (moved; copied and the old one removed where Chrome can't move a
 * folder). A change of case only goes through a passing name (Windows sees one folder).
 * @param {FileSystemDirectoryHandle} root @param {string} from @param {string} to -> the new name (trimmed)
 */
export async function renameProfile(root, from, to) {
  const n = String(to || "").trim();
  if (n === from) return n;
  refuse(nameProblem(n, await listProfiles(root), from));
  const parent = await profilesDir(root);
  if (sameName(from, n)) {
    const passing = `${n}.renaming`;
    await moveDir(parent, from, passing);
    await moveDir(parent, passing, n);
  } else await moveDir(parent, from, n);
  return n;
}

/**
 * Deletes a profile: its folder goes to the Graal folder's trash/ (`<name>-<time>`), from where moving it back to
 * profiles/ restores it. -> the name it has in trash/
 * @param {FileSystemDirectoryHandle} root @param {string} name
 */
export async function trashProfile(root, name) {
  const trash = await root.getDirectoryHandle(TRASH_DIR, { create: true });
  const kept = `${name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}`;
  const parent = await profilesDir(root);
  const h = await parent.getDirectoryHandle(name);
  try {
    // @ts-ignore move() isn't in lib.dom yet
    await h.move(trash, kept);
    return kept;
  } catch (e) {
    if (e?.name !== "NotSupportedError" && e?.name !== "InvalidModificationError" && e?.name !== "TypeError") throw e;
  }
  await copyDir(h, await trash.getDirectoryHandle(kept, { create: true }));
  await parent.removeEntry(name, { recursive: true });
  return kept;
}

/** @param {string} problem */
function refuse(problem) {
  if (problem) throw Object.assign(new Error(`Profile name: ${problem}`), { name: "ProfileName", problem });
}

/** @param {FileSystemDirectoryHandle} parent @param {string} from @param {string} to */
async function moveDir(parent, from, to) {
  const h = await parent.getDirectoryHandle(from);
  try {
    // @ts-ignore move() isn't in lib.dom yet
    await h.move(to);
    return;
  } catch (e) {
    if (e?.name !== "NotSupportedError" && e?.name !== "InvalidModificationError" && e?.name !== "TypeError") throw e;
  }
  await copyDir(h, await parent.getDirectoryHandle(to, { create: true }));
  await parent.removeEntry(from, { recursive: true });
}

/** @param {any} from @param {FileSystemDirectoryHandle} to */
async function copyDir(from, to) {
  for await (const [name, h] of from.entries()) {
    if (h.kind === "directory") {
      await copyDir(h, await to.getDirectoryHandle(name, { create: true }));
      continue;
    }
    const w = await (await to.getFileHandle(name, { create: true })).createWritable();
    await w.write(await h.getFile());
    await w.close();
  }
}

/** What this browser keeps for a profile, under its name: `modelsRoot:<name>`. */
export const profileKey = (/** @type {string} */ key, /** @type {string} */ profile) => `${key}:${profile}`;

/** The profile open in this browser (chrome.storage `profile`), or "". */
export async function activeProfile() {
  return (await globalThis.chrome?.storage?.local.get("profile"))?.profile || "";
}

/**
 * The open profile as this browser knows it: the Graal folder, the profile's name, its folder (null: no such profile
 * there) and its models folder (or null). Access to the folders isn't asked here.
 * @returns {Promise<{ root: FileSystemDirectoryHandle | null, name: string, dir: FileSystemDirectoryHandle | null, modelsRoot: FileSystemDirectoryHandle | null }>}
 */
export async function openedProfile() {
  const root = (await kvGet("configDir")) || null;
  const name = await activeProfile();
  const dir = root && name ? await profileDir(root, name).catch(() => null) : null;
  const modelsRoot = name ? (await kvGet(profileKey("modelsRoot", name))) || null : null;
  return { root, name, dir, modelsRoot };
}
