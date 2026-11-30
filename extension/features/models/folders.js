// @ts-check
// Where a model's files are: a path inside the models folder (portable), or a folder picked anywhere on disk,
// its handle kept in IndexedDB as `dir:<ref>`.
import { kvGet, permissionOf, resolvePath } from "../../core/data/store.js";

/**
 * The directory of a model's files. `files.folderRef` set: a folder picked anywhere on disk (`files.folder` is
 * then only its display name). Otherwise `files.folder` is a path inside the models folder. Returns null when no
 * folder is chosen. Throws an error named "NeedsPermission" when Chrome wants a click to allow access again
 * (call again with ask=true from a click handler).
 * @param {FileSystemDirectoryHandle | null | undefined} modelsRoot @param {any} files @param {boolean} [ask]
 * @returns {Promise<FileSystemDirectoryHandle | null>}
 */
export async function modelDir(modelsRoot, files, ask = false) {
  if (files?.folderRef) {
    const h = await kvGet(`dir:${files.folderRef}`);
    if (!h) throw new Error(`The folder "${files.folder}" isn't known in this browser. Choose it again with Browse…`);
    if ((await permissionOf(h, ask, "read")) !== "granted") {
      const e = new Error(`Chrome needs your OK to read "${files.folder}" again.`);
      e.name = "NeedsPermission";
      throw e;
    }
    return h;
  }
  if (!files?.folder) return null;
  if (!modelsRoot)
    throw new Error(
      `"${files.folder}" is inside the models folder, which isn't set. Set it in Settings or choose the folder again with Browse…`,
    );
  return resolvePath(modelsRoot, files.folder);
}
