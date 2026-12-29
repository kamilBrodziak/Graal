// Convert to WebP: every photo of a model or a sale offer (their pages), or of all of them (the Models page; the Sell
// page: the offers still for sale) that isn't WebP yet, made smaller the way an edited one is (core/image.js encodeEdit:
// scaled down when it's very large). Only when their setting allows WebP: as copies beside the originals, or in their place (photo-edits.js MODES). An edited
// photo keeps its edit. `conv` is the progress, for the buttons (<g-convert-photos>).
import { reactive, toRaw } from "../../core/vendor/reactivity.js";
import { confirmModal, toast } from "../../core/ui/dom.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { permissionOf, resolvePath } from "../../core/data/store.js";
import { encodeEdit, maybeAnimated } from "../../core/image.js";
import { noEdit, isEdited } from "../../core/photo-edit.js";
import { state, modelDir, saveModel, saveSell } from "../../app/state.js";
import { rs } from "../../app/reactive-state.js";
import { photoFiles, photosIn } from "./files.js";
import { fileEntry, carryPhoto } from "./published.js";
import {
  savePhoto,
  allPhotosOf,
  offerPhotosOf,
  editsOf,
  copyShared,
  setRecord,
  renamePhoto,
  needsWebp,
} from "./photo-edits.js";
import { othersPhotos, keepMode, renameElsewhere } from "./photo-editing.js";
import { offerName } from "../sell/offers.js";
import { mp, savedQuietly } from "./model-data.js";

const labels = await moduleLabels(import.meta.url);

/** running: photos are being converted, `done` of `all`; stop: asked to stop; rev: bumped when it ends */
export const conv = reactive({ running: false, done: 0, all: 0, stop: false, rev: 0 });

/** The setting lets these photos be WebP. @param {"models" | "sell"} kind */
const webpAllowed = (kind) => rs.settings.photoEdits[kind] !== "copy";

/** The model as it's held now: the page's own when it's open there (it saves itself), else the loaded one. */
const pageHas = (id) => mp.model?.id === id && location.hash.startsWith("#/model/");

/**
 * Whose photos: held(id): the model or offer as it's held now; files: what says its folder (modelDir); sets: its photos
 * (photo-edits.js Photos, `inside`: their folder in it); save: only the photos' files changed ("last modified" stays).
 */
const OWNERS = {
  models: {
    held: (id) => (pageHas(id) ? mp.model : state.models.find((m) => m.id === id)),
    files: (m) => m.files,
    sets: (m) => allPhotosOf(m.files),
    save: (id) => (pageHas(id) ? savedQuietly() : saveModel(OWNERS.models.held(id), { touch: false })),
    nameOf: (m) => m.title || m.id,
  },
  sell: {
    held: (id) => rs.sell.offers[id],
    files: (o) => o.photos,
    sets: (o) => [{ ...offerPhotosOf(o.photos), inside: "" }],
    save: () => saveSell(),
    nameOf: (o) => offerName(o) || o.id,
  },
};

/** The photos of one folder of a model's or an offer's. */
const readPhotos = (root, inside, edits) => (inside ? photoFiles(root, inside, edits) : photosIn(root, edits));

/** A PNG that moves would become a still: left as it is. */
async function moves(handle, name) {
  if (!/\.png$/i.test(name)) return false;
  return maybeAnimated(new Uint8Array(await (await handle.getFile()).slice(0, 65536).arrayBuffer()));
}

/** Its photos to convert: [{ set (which of its sets), inside (its folder), photo }]. Throws when the folder can't be read. */
async function toConvert(kind, item, ask = false) {
  const files = toRaw(OWNERS[kind].files(item));
  if (!files?.folder) return [];
  const sets = OWNERS[kind].sets(toRaw(item));
  if (!sets.length) return [];
  const root = await modelDir(files, ask);
  const out = [];
  for (const [set, p] of sets.entries()) {
    for (const photo of await readPhotos(root, p.inside, editsOf(p)))
      if (needsWebp(photo) && !(await moves(photo.original || photo.handle, photo.name)))
        out.push({ set, inside: p.inside, folder: p.folder, photo });
  }
  return out;
}

/** How many photos of these models or offers aren't WebP yet; a folder that can't be read now counts none. */
export async function countToConvert(kind, items) {
  let n = 0;
  if (webpAllowed(kind)) for (const x of items) n += (await toConvert(kind, x).catch(() => [])).length;
  return n;
}

/** Converts one photo. -> [bytes before, bytes after], or null when it isn't this one's any more */
async function convertOne(kind, id, { set, inside, folder, photo }) {
  const { files, sets, save, held } = OWNERS[kind];
  const used = await photo.handle.getFile();
  const mine = () => sets(held(id))[set];
  // another folder was picked meanwhile: these photos aren't its any more
  const moved = () => !held(id) || mine()?.folder !== folder;
  if (moved()) return null;
  const others = othersPhotos(kind, id);
  const mode = keepMode(kind, id, folder);
  const root = await modelDir(toRaw(files(held(id))));
  const dir = inside ? await resolvePath(root, inside) : root;
  const name = photo.name;
  const record = toRaw(editsOf(mine())[name]) || null;
  // another model or offer on the same folder has converted it already: the same copy
  const theirs = others
    .filter((o) => o.photos.folder === folder)
    .map((o) => editsOf(o.photos)[name])
    .find((r) => r && /\.webp$/i.test(r.file) && !isEdited(r.edit));
  if (mode === "webp" && !record && theirs) {
    const copy = structuredClone(toRaw(theirs));
    const withCopy = (await readPhotos(root, inside, { [name]: copy })).find((p) => p.name === name);
    if (withCopy?.edit) {
      const now = await withCopy.handle.getFile();
      const [from, to] = [await fileEntry(used), await fileEntry(now)];
      if (moved()) return null;
      setRecord(mine(), name, copy);
      carryPhoto(held(id), from, to);
      await save(id);
      return [used.size, now.size];
    }
  }
  const before = await fileEntry(used); // (read now: the file may be gone afterwards)
  const edit = photo.edit ? structuredClone(toRaw(photo.edit)) : noEdit();
  const bmp = await createImageBitmap(photo.original ? await photo.original.getFile() : used);
  let blob;
  try {
    blob = await encodeEdit(bmp, edit, { type: "image/webp", under: used.size });
  } finally {
    bmp.close();
  }
  const shared = copyShared(
    others.map((o) => o.photos),
    mine(),
    record?.file,
  );
  if (moved()) return null;
  const done = await savePhoto(dir, { name, blob, edit, mode, record, shared });
  const now = await fileEntry(new File([blob], done.record?.file || done.name));
  // (no await in between: the open model's page would take a half-made change for an edit)
  if (!moved()) {
    setRecord(mine(), name, done.record);
    if (done.name !== name) renamePhoto(mine(), name, done.name);
    carryPhoto(held(id), before, now); // the sites have it, only in another format: nothing to upload again
    await save(id);
  }
  if (done.name !== name) await renameElsewhere(others, folder, name, done.name, (m) => carryPhoto(m, before, now));
  return [used.size, blob.size];
}

/** Converts these models' or offers' photos (from a click: the folders' permission is asked for). */
export async function convertPhotos(kind, items) {
  if (conv.running || !webpAllowed(kind)) return;
  const { files, nameOf } = OWNERS[kind];
  Object.assign(conv, { running: true, done: 0, all: 0, stop: false });
  const failed = [];
  let before = 0;
  let after = 0;
  let converted = 0;
  try {
    // the permission first: Chrome asks only right after a click
    if (state.modelsRoot && items.some((x) => files(x)?.folder && !files(x).folderRef))
      await permissionOf(state.modelsRoot, true);
    const work = [];
    for (const item of items) {
      try {
        const list = await toConvert(kind, item, true);
        if (!list.length) continue;
        if ((await permissionOf(await modelDir(toRaw(files(item)), true), true)) !== "granted")
          throw new Error(labels.notAllowed);
        work.push(...list.map((x) => ({ id: item.id, x })));
      } catch (err) {
        console.error("Graal: convert", item.id, err);
        failed.push(nameOf(item));
      }
    }
    conv.all = work.length;
    const gone = work.filter(({ id, x }) => keepMode(kind, id, x.folder) === "replace").length;
    if (gone) {
      const text = format(labels.replaceSure, { n: gone });
      if (!(await confirmModal(text, { title: labels.replaceTitle, ok: labels.replaceOk }))) return;
    }
    for (const { id, x } of work) {
      if (conv.stop) break;
      try {
        const sizes = await convertOne(kind, id, x); // null: removed, or its folder changed meanwhile
        if (sizes) {
          before += sizes[0];
          after += sizes[1];
          converted++;
        }
      } catch (err) {
        if (err.name !== "NotFoundError") {
          console.error("Graal: convert", x.photo.name, err);
          failed.push(x.photo.name);
        }
      }
      conv.done++;
    }
    const mb = (b) => (b / 1048576).toFixed(1);
    if (converted) toast(format(labels.converted, { n: converted, before: mb(before), after: mb(after) }));
    if (failed.length)
      toast(format(labels.failed, { n: failed.length, names: failed.slice(0, 3).join(", ") }), "error");
  } finally {
    conv.running = false;
    conv.rev++;
  }
}
