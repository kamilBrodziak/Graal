// <g-model-photos>: the photos of the model's photos folder in the order they're uploaded – drag one to move it, ✕
// leaves it out, ✎ edits it (photo-editing.js); the first is the cover on both sites (and the Models page's picture), MakerWorld takes the first 16.
import { Component } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { debounce } from '../../../../core/ui/dom.js';
import { modelDir, setThumb, thumbUrl } from '../../../../app/state.js';
import { photoFiles, orderPhotos, thumbnailOf } from '../../files.js';
import { modelPhotosOf } from '../../photo-edits.js';
import { PhotoEditing } from '../../photo-editing.js';
import { conv } from '../../photo-convert.js';
import { photoThumb, forgetPhotoThumb, photoCache } from '../../model-actions.js';
import { resolvePath } from '../../../../core/data/store.js';
import { mp } from '../../model-data.js';
import { thumbs } from '../../models-data.js';

export class ModelPhotos extends PhotoEditing(Component) {
    static sheets = ['../model.css'];
    list = [];
    urls = {};
    error = '';
    loadedFor = '';
    dragFrom = null;
    over = -1;
    editKind = 'models';
    /** bumped when the photos were read (Convert to WebP counts them again) */
    rev = 0;

    get files() {
        return mp.model.files;
    }

    get editOwner() {
        return mp.model.id;
    }

    get photosHeld() {
        return modelPhotosOf(this.files);
    }

    get models() {
        return [mp.model];
    }

    get noFolder() {
        return !this.files.folder || !this.files.photosDir;
    }

    get tiles() {
        let n = 0;
        return this.list.map((p, i) => {
            const num = p.excluded ? null : ++n;
            return {
                key: p.name,
                i,
                p,
                n: num ? String(num) : '',
                mw: !!num && num <= 16,
                cls: ['photo', p.excluded ? 'excluded' : '', this.over === i ? 'drag-over' : ''].filter(Boolean).join(' '),
                style: this.urls[p.name] ? { backgroundImage: `url("${this.urls[p.name]}")` } : null,
                btn: p.excluded ? '+' : '✕',
                ...this.editTile(p),
            };
        });
    }

    connectedCallback() {
        // the photos folder: read on opening and whenever it changes
        this.watch(
            () => (this.noFolder ? '' : `${this.files.folderRef || this.files.folder}/${this.files.photosDir}`),
            want => {
                this.loadedFor = want;
                this.read(want);
            },
            { now: true }
        );
        // photos were converted: other files, and other names when they were replaced
        this.watch(
            () => conv.rev,
            () => {
                photoCache.clear();
                this.read(this.loadedFor);
            }
        );
    }

    toggleOut(e, { t }) {
        e.stopPropagation();
        t.p.excluded = !t.p.excluded;
        this.files.photoExcluded = this.list.filter(x => x.excluded).map(x => x.name);
        this.list = [...this.list];
        this.cover();
    }

    dragStart(e, { t }) {
        this.dragFrom = t.i;
    }

    dragOver(e, { t }) {
        e.preventDefault();
        this.over = t.i;
    }

    dragLeave() {
        this.over = -1;
    }

    drop(e, { t }) {
        e.preventDefault();
        this.over = -1;
        if (this.dragFrom === null || this.dragFrom === t.i) return;
        const list = [...this.list];
        const [moved] = list.splice(this.dragFrom, 1);
        list.splice(t.i, 0, moved);
        this.dragFrom = null;
        this.list = list;
        this.files.photoOrder = list.map(x => x.name);
        this.cover();
    }

    async photosDir() {
        const f = toRaw(this.files);
        return resolvePath(await modelDir(f, true), f.photosDir);
    }

    async photosSaved(...names) {
        for (const n of names) forgetPhotoThumb(n, this.loadedFor);
        await this.read(this.loadedFor);
        this.cover();
    }

    /** The photos of the folder, in your order, with small thumbnails. */
    async read(where) {
        this.list = [];
        this.error = '';
        if (!where) return;
        const f = toRaw(this.files);
        let files;
        try {
            files = await photoFiles(await modelDir(f), f.photosDir, f.photoEdits);
        } catch (err) {
            this.error = err.message;
            return;
        }
        if (where !== this.loadedFor) return;
        this.list = orderPhotos(files, f.photoOrder, f.photoExcluded);
        this.rev++;
        for (const p of this.list) photoThumb(p, where).then(u => (this.urls = { ...this.urls, [p.name]: u }));
        const first = this.list.find(p => !p.excluded);
        if (first && (f.coverPhoto !== first.name || !(await thumbUrl(mp.model.id)))) this.cover();
    }

    /** The first photo is the cover: the Models page's picture and the site panel's. */
    cover = debounce(async () => {
        const first = this.list.find(p => !p.excluded);
        if (!first) return;
        try {
            await setThumb(mp.model.id, await thumbnailOf(await first.handle.getFile()));
            thumbs.delete(mp.model.id);
            this.files.coverPhoto = first.name;
        } catch (err) {
            console.warn(err);
        }
    }, 800);
}
