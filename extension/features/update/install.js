// @ts-check
// Putting a release into Graal's own folder (the one loaded in chrome://extensions): checking it's that folder,
// writing the release's files, removing the files the release before had and this one doesn't. install.json lists a
// release's files (in every release ZIP, written by .github/workflows/release.yml); the repository's own says
// { from: "git" }: a git checkout or a ZIP of the code, which gets nothing removed.
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

/**
 * What install.json says about the copy that's running: { version, files } of a release, or null when it isn't
 * from one (the repository's install.json says only { from: "git" }).
 * @returns {Promise<{ version: string, files: string[] } | null>}
 */
export async function installInfo() {
  try {
    const info = await (await fetch(chrome.runtime.getURL("install.json"))).json();
    return Array.isArray(info?.files) ? info : null;
  } catch {
    return null;
  }
}

/**
 * Throws, saying why, unless `dir` is the folder Graal runs from: its manifest.json is Graal's (or MyGrail's, its old name), at the version
 * running now. @param {FileSystemDirectoryHandle} dir @param {string} version the running version
 */
export async function checkFolder(dir, version) {
  let manifest = null;
  try {
    const f = await (await dir.getFileHandle("manifest.json")).getFile();
    manifest = JSON.parse(await f.text());
  } catch {
    throw new Error(format(labels.notExtension, { folder: dir.name }));
  }
  // (the name before 0.2 too: a copy that's updating from it)
  if (!["Graal", "MyGrail"].includes(manifest?.name))
    throw new Error(format(labels.notExtension, { folder: dir.name }));
  if (manifest.version !== version) throw new Error(format(labels.otherCopy, { folder: dir.name, version }));
}

/**
 * Writes a release's files into `dir` (manifest.json last, so a copy that stops halfway still starts as the old
 * version) and removes those of `before` it doesn't have.
 * @param {FileSystemDirectoryHandle} dir @param {Map<string, Uint8Array>} files
 * @param {string[]} before the files of the release running now (its install.json), [] when unknown
 * @param {(done: number, total: number) => void} [progress]
 */
export async function installFiles(dir, files, before = [], progress = () => {}) {
  if (!files.has("manifest.json")) throw new Error(labels.noManifest);
  const order = [...files.keys()].filter((p) => p !== "manifest.json").concat("manifest.json");
  let done = 0;
  for (const path of order) {
    await writeAt(dir, path, files.get(path));
    progress(++done, order.length);
  }
  for (const path of before) if (!files.has(path)) await removeAt(dir, path);
}

/** The folder holding `path` (made when `create`), and the file's name. */
async function parentOf(/** @type {FileSystemDirectoryHandle} */ dir, /** @type {string} */ path, create = true) {
  const segs = path.split("/");
  let d = dir;
  for (const s of segs.slice(0, -1)) d = await d.getDirectoryHandle(s, { create });
  return { d, name: segs[segs.length - 1] };
}

async function writeAt(/** @type {FileSystemDirectoryHandle} */ dir, /** @type {string} */ path, bytes) {
  const { d, name } = await parentOf(dir, path);
  const w = await (await d.getFileHandle(name, { create: true })).createWritable();
  await w.write(bytes);
  await w.close();
}

async function removeAt(/** @type {FileSystemDirectoryHandle} */ dir, /** @type {string} */ path) {
  try {
    const { d, name } = await parentOf(dir, path, false);
    await d.removeEntry(name);
  } catch {
    /* already gone */
  }
}
