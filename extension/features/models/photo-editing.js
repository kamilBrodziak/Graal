// Editing the photos of a list (a model's: <g-model-photos>, an offer's: <g-sell-offer-photos>): what both do around
// <g-photo-editor>, as a mixin – opening a photo, saving it the way Settings say (photo-edits.js MODES), going back to
// the original. When a photo's file is replaced, every other model and offer using that folder gets its new name. A
// component using it has `list` (withEdits' items), `where` it was read from, and says:
//   editKind   "models" | "sell": whose setting
//   photosHeld what holds the order, the ones left out, the copies (photo-edits.js Photos)
//   photosDir()  -> the photos folder
//   photosSaved(name, now)  a photo was saved: read the folder again, save the model or offer
import { toRaw } from "../../core/vendor/reactivity.js";
import { toast } from "../../core/ui/dom.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { permissionOf } from "../../core/data/store.js";
import { state, saveModel, saveSell } from "../../app/state.js";
import { noEdit, isEdited } from "../../core/photo-edit.js";
import { rs } from "../../app/reactive-state.js";
import {
  editable,
  typeFor,
  savePhoto,
  removeCopy,
  allPhotosOf,
  offerPhotosOf,
  editsOf,
  copyShared,
  setRecord,
  renamePhoto,
} from "./photo-edits.js";

const labels = await moduleLabels(import.meta.url);

/** The other models' and offers' photos: [{ photos, model? }]. ownerId: the one being edited, left out (a model's page holds a copy of it). */
export function othersPhotos(kind, ownerId) {
  const models = state.models
    .filter((m) => !(kind === "models" && m.id === ownerId) && m.files?.folder)
    .flatMap((m) => allPhotosOf(m.files).map((photos) => ({ photos, model: m })));
  const offers = Object.values(state.sell.offers || {})
    .filter((o) => !(kind === "sell" && o.id === ownerId) && o.photos?.folder)
    .map((o) => ({ photos: offerPhotosOf(o.photos) }));
  return [...models, ...offers];
}

/**
 * What's kept of this one's photos (photo-edits.js MODES): its setting. An offer on a model's own photos doesn't replace
 * them while your models' setting keeps the originals: it gets a WebP copy.
 */
export function keepMode(kind, ownerId, folder) {
  const { models, sell } = rs.settings.photoEdits;
  if (kind === "models") return models;
  const ofModel = () => othersPhotos(kind, ownerId).some((o) => o.model && o.photos.folder === folder);
  return sell === "replace" && models !== "replace" && ofModel() ? "webp" : sell;
}

/** Their photo has another name now, and they're saved with it (`also`: something more to change on a model). */
export async function renameElsewhere(list, folder, from, to, also = () => {}) {
  let sell = false;
  for (const { photos, model } of list) {
    if (photos.folder !== folder || !renamePhoto(photos, from, to)) continue;
    if (model) also(model);
    if (model) await saveModel(model, { touch: false });
    else sell = true;
  }
  if (sell) await saveSell();
}

export const PhotoEditing = (Base) =>
  class extends Base {
    /** the photo in the editor: { name, file, edit, type, replaces, edited } */
    editing = null;
    savingPhoto = false;

    get photoMode() {
      return keepMode(this.editKind, this.editOwner, this.photosHeld.folder);
    }

    /** What a photo's tile shows of it. */
    editTile(p) {
      return { canEdit: editable(p.name), edited: isEdited(p.edit || noEdit()), webp: !!p.edit && !isEdited(p.edit) };
    }

    async editPhoto(e, { t }) {
      e.stopPropagation();
      try {
        const file = await (t.p.original || t.p.handle).getFile();
        this.editing = {
          name: t.p.name,
          file,
          edit: t.p.edit || null,
          type: typeFor(this.photoMode, file.type),
          replaces: this.photoMode === "replace",
          edited: !!t.p.edit,
        };
      } catch (err) {
        toast(format(labels.cantOpen, { file: t.p.name, error: err.message }), "error");
      }
    }

    closeEditor() {
      this.editing = null;
    }

    async savePhotoEdit(e) {
      const { edit, blob } = e.detail;
      const { name } = this.editing;
      const mode = this.photoMode;
      await this.changePhoto(name, async (dir, held, list) => {
        const record = editsOf(held)[name];
        const shared = copyShared(
          list.map((o) => o.photos),
          held,
          record?.file,
        );
        const done = await savePhoto(dir, { name, blob, edit, mode, record: toRaw(record), shared });
        setRecord(held, name, done.record);
        if (done.name === name) return name;
        renamePhoto(held, name, done.name);
        await renameElsewhere(list, held.folder, name, done.name);
        return done.name;
      });
    }

    async useOriginal() {
      const { name } = this.editing;
      await this.changePhoto(name, async (dir, held, list) => {
        const record = editsOf(held)[name];
        setRecord(held, name, null);
        if (
          record &&
          !copyShared(
            list.map((o) => o.photos),
            held,
            record.file,
          )
        )
          await removeCopy(dir, record);
        return name;
      });
    }

    /** Runs a change to a photo's files (writing allowed first: this is still your click), then shows it. */
    async changePhoto(name, fn) {
      this.savingPhoto = true;
      try {
        const dir = await this.photosDir();
        if ((await permissionOf(dir, true)) !== "granted") throw new Error(labels.notAllowed);
        const held = this.photosHeld;
        const now = await fn(dir, held, othersPhotos(this.editKind, this.editOwner));
        this.editing = null;
        this.photosSaved(name, now);
      } catch (err) {
        console.error("Graal: photo", name, err);
        toast(format(labels.cantSave, { file: name, error: err.message }), "error");
      } finally {
        this.savingPhoto = false;
      }
    }
  };
