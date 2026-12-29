// @ts-check
// Edited photos on disk. A photo's edited copy is in the photos folder's own graal-edited/ (files.js EDITED_DIR), and
// what was done to it is kept with the model (files.photoEdits) or the offer (photos.edits): photo -> { file, edit }, so
// it can be changed later, starting from the original. Settings say what is kept (MODES), models and offers each:
//   copy     the original and an edited copy in its format
//   webp     the original and an edited copy as WebP
//   replace  the edited photo as WebP, in the original's place
import { EDITED_DIR } from "./files.js";

export const MODES = ["copy", "webp", "replace"];

/** The format an edited photo is saved in. @param {string} mode @param {string} type the original's */
export const typeFor = (mode, type) =>
  mode === "copy" && (type === "image/jpeg" || type === "image/png") ? type : "image/webp";

/** Photos the editor takes: one that may move (GIF) would lose that. @param {string} name */
export const editable = (name) => /\.(jpe?g|png|webp)$/i.test(name);

const EXT = { "image/webp": ".webp", "image/png": ".png" };
/** @param {string} name @param {string} type the name kept, its ending as the format's */
const nameFor = (name, type) => {
  const ext = /** @type {string} */ (name.match(/\.[^.]+$/)?.[0] || "");
  const fits = type === "image/jpeg" ? /^\.jpe?g$/i.test(ext) : ext.toLowerCase() === EXT[type];
  return fits ? name : name.slice(0, name.length - ext.length) + (EXT[type] || ".jpg");
};

/** A name no file in `dir` has yet: "a.webp", "a-2.webp"… `own`: one that may be written over. @param {any} dir @param {string} name @param {string} [own] */
async function freeName(dir, name, own) {
  const taken = new Set();
  for await (const [n] of dir.entries()) if (n !== own) taken.add(n.toLowerCase());
  const dot = name.lastIndexOf(".");
  let out = name;
  for (let i = 2; taken.has(out.toLowerCase()); i++) out = `${name.slice(0, dot)}-${i}${name.slice(dot)}`;
  return out;
}

/** Writes it and reads it back: the same size, or it throws. @param {any} dir @param {string} name @param {Blob} blob */
async function writeChecked(dir, name, blob) {
  const h = await dir.getFileHandle(name, { create: true });
  const w = await h.createWritable();
  await w.write(blob);
  await w.close();
  if ((await h.getFile()).size !== blob.size) throw new Error(`${name}: not written completely`);
}

/**
 * Saves an edited photo. The new file is written and checked before anything is removed.
 * @param {any} dir the photos folder
 * @param {{ name: string, blob: Blob, edit: any, mode: string, record?: { file: string } | null, shared?: boolean }} photo
 *   record: the copy it has already; shared: another model or offer uses that copy (it's left alone)
 * @returns {Promise<{ name: string, record: { file: string, edit: any } | null }>} the photo's name now (another one when
 *   it was replaced) and its copy
 */
export async function savePhoto(dir, { name, blob, edit, mode, record = null, shared = false }) {
  if (mode === "replace") {
    const now = await freeName(dir, nameFor(name, "image/webp"), name);
    await writeChecked(dir, now, blob);
    if (now !== name) await dir.removeEntry(name);
    if (record && !shared) await removeCopy(dir, record);
    return { name: now, record: null };
  }
  const copies = await dir.getDirectoryHandle(EDITED_DIR, { create: true });
  const file = await freeName(copies, nameFor(name, blob.type), shared ? undefined : record?.file);
  await writeChecked(copies, file, blob);
  if (record && !shared && record.file !== file) await copies.removeEntry(record.file).catch(() => {});
  return { name, record: { file, edit } };
}

/** Removes a photo's edited copy, and the copies' folder with the last one. @param {any} dir @param {{ file: string }} record */
export async function removeCopy(dir, record) {
  const copies = await dir.getDirectoryHandle(EDITED_DIR).catch(() => null);
  if (!copies) return;
  await copies.removeEntry(record.file).catch(() => {});
  for await (const _ of copies.entries()) return;
  await dir.removeEntry(EDITED_DIR).catch(() => {});
}

/* ---------- what a model and an offer keep about their photos ---------- */

/** The same things under each one's own names. */
const MODEL = { order: "photoOrder", excluded: "photoExcluded", cover: "coverPhoto", edits: "photoEdits" };
const OFFER = { order: "order", excluded: "excluded", cover: "cover", edits: "edits" };

/** @typedef {{ at: any, keys: typeof MODEL, folder: string }} Photos at: the object holding them; folder: which one */

/** @param {any} files a model's `files` @returns {Photos} */
export const modelPhotosOf = (files) => ({ at: files, keys: MODEL, folder: folderKey(files, files.photosDir) });
/**
 * All the photos a model uploads: its photos folder's and its extra sets' (each keeps its own copies). `inside`: the
 * folder's path in the model's. @param {any} files @returns {(Photos & { inside: string })[]}
 */
export function allPhotosOf(files) {
  const sets = [files, ...(files.extraSets || [])].filter((s) => s.photosDir);
  return sets
    .filter((s, i) => sets.findIndex((x) => x.photosDir === s.photosDir) === i)
    .map((s) => ({ at: s, keys: MODEL, folder: folderKey(files, s.photosDir), inside: s.photosDir }));
}
/** What's used of it (the copy, or the photo itself) isn't WebP yet. @param {{ name: string, handle: { name: string } }} photo */
export const needsWebp = (photo) => editable(photo.name) && !/\.webp$/i.test(photo.handle.name);
/** @param {any} photos an offer's `photos` @returns {Photos} */
export const offerPhotosOf = (photos) => ({ at: photos, keys: OFFER, folder: folderKey(photos, "") });

const folderKey = (/** @type {any} */ f, /** @type {string} */ inside) =>
  f?.folder ? [f.folderRef ? `dir:${f.folderRef}` : f.folder, inside].filter(Boolean).join("/") : "";

/** @param {Photos} p @returns {Record<string, { file: string, edit: any }>} */
export const editsOf = (p) => p.at[p.keys.edits] || {};

/** Another one's photo has this copy (a duplicated model). @param {Photos[]} others @param {Photos} mine @param {string} [file] */
export const copyShared = (others, mine, file) =>
  !!file && others.some((o) => o.folder === mine.folder && Object.values(editsOf(o)).some((r) => r.file === file));

/** Keeps (or, with null, forgets) a photo's copy. @param {Photos} p @param {string} name @param {{ file: string, edit: any } | null} record */
export function setRecord(p, name, record) {
  const { [name]: _, ...rest } = editsOf(p);
  // (plain data: the model or offer may be a reactive one, and its parts proxies)
  p.at[p.keys.edits] = JSON.parse(JSON.stringify(record ? { ...rest, [name]: record } : rest));
}

/** The photo's file has another name now: its place, whether it's left out, its copy follow. -> something changed @param {Photos} p @param {string} from @param {string} to */
export function renamePhoto(p, from, to) {
  let changed = false;
  for (const k of [p.keys.order, p.keys.excluded]) {
    if (!p.at[k]?.includes(from)) continue;
    p.at[k] = p.at[k].map((/** @type {string} */ n) => (n === from ? to : n));
    changed = true;
  }
  if (p.at[p.keys.cover] === from) {
    p.at[p.keys.cover] = to;
    changed = true;
  }
  const record = editsOf(p)[from];
  if (record) {
    setRecord(p, from, null);
    setRecord(p, to, record);
    changed = true;
  }
  return changed;
}
