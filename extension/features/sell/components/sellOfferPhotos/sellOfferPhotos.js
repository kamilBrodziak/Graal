// <g-sell-offer-photos offer={offer}>: the offer's photos, read from a folder the way a model's are – one inside your
// models folder (kept as its path) or any folder you pick (Browse…). They show in the order they'll be uploaded: drag
// one to move it, ✕ leaves it out, ✎ edits it (models/photo-editing.js); the first is the cover.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { toast, debounce } from '../../../../core/ui/dom.js';
import { state, modelDir, setModelDir } from '../../../../app/state.js';
import { orderPhotos, photosIn, thumbnailOf } from '../../../models/files.js';
import { offerPhotosOf } from '../../../models/photo-edits.js';
import { PhotoEditing } from '../../../models/photo-editing.js';
import { conv } from '../../../models/photo-convert.js';
import { changed, setCover } from '../../sell-data.js';

/** Thumbnails already made: `<folder>/<name>` -> a promise of its object URL. */
const THUMBS = new Map();

export class SellOfferPhotos extends PhotoEditing(Component) {
    static sheets = ['../../../models/components/model.css'];
    static uses = { 'g-convert-photos': '../../../models/components/convertPhotos/convertPhotos.js' };
    offer = prop(null);
    list = [];
    urls = {};
    error = '';
    needsOk = false;
    loadedFor = '';
    dragFrom = null;
    over = -1;
    editKind = 'sell';
    /** bumped when the photos were read (Convert to WebP counts them again) */
    rev = 0;

    get photos() {
        return this.offer.photos || { folder: '', order: [], excluded: [] };
    }

    get editOwner() {
        return this.offer.id;
    }

    get photosHeld() {
        return offerPhotosOf(this.photos);
    }

    get offers() {
        return [this.offer];
    }

    get folder() {
        return this.photos.folder;
    }

    get noFolder() {
        return !this.folder;
    }

    get where() {
        if (this.photos.folderRef) return this.labels.ownFolder;
        return state.modelsRoot ? format(this.labels.inRoot, { root: state.modelsRoot.name }) : '';
    }

    get count() {
        const n = this.list.filter(p => !p.excluded).length;
        return this.list.length ? format(this.labels.count, { n }) : '';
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
                cls: ['photo', p.excluded ? 'excluded' : '', this.over === i ? 'drag-over' : ''].filter(Boolean).join(' '),
                style: this.urls[p.name] ? { backgroundImage: `url("${this.urls[p.name]}")` } : null,
                btn: p.excluded ? '+' : '✕',
                ...this.editTile(p),
            };
        });
    }

    connectedCallback() {
        // the folder: read on opening and whenever it changes
        this.watch(
            () => (this.noFolder ? '' : `${this.photos.folderRef || ''}:${this.folder}`),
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
                THUMBS.clear();
                this.read(this.loadedFor);
            }
        );
    }

    async browse() {
        try {
            const d = await showDirectoryPicker({ id: 'mg-sell', ...(state.modelsRoot ? { startIn: state.modelsRoot } : {}) });
            const photos = { order: [], excluded: [], ...toRaw(this.photos) };
            delete photos.folderRef;
            await setModelDir(photos, d);
            this.offer.photos = { ...photos, order: [], excluded: [], edits: {} };
            changed(this.offer);
        } catch (err) {
            if (err.name !== 'AbortError') toast(err.message, 'error');
        }
    }

    async allow() {
        try {
            await modelDir(toRaw(this.photos), true);
            this.read(this.loadedFor);
        } catch (err) {
            toast(err.message, 'error');
        }
    }

    clearFolder() {
        this.offer.photos = { folder: '', order: [], excluded: [] };
        changed(this.offer);
    }

    toggleOut(e, { t }) {
        e.stopPropagation();
        t.p.excluded = !t.p.excluded;
        this.photos.excluded = this.list.filter(x => x.excluded).map(x => x.name);
        this.list = [...this.list];
        changed(this.offer);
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
        this.photos.order = list.map(x => x.name);
        changed(this.offer);
        this.cover();
    }

    photosDir() {
        return modelDir(toRaw(this.photos), true);
    }

    async photosSaved(...names) {
        for (const n of names) THUMBS.delete(`${this.loadedFor}/${n}`);
        changed(this.offer);
        await this.read(this.loadedFor);
        this.cover();
    }

    /** The folder's photos, in your order, with small thumbnails. */
    async read(where) {
        this.list = [];
        this.error = '';
        this.needsOk = false;
        if (!where) return;
        const ph = toRaw(this.photos);
        let files;
        try {
            files = await photosIn(await modelDir(ph), ph.edits);
        } catch (err) {
            this.error = err.message;
            this.needsOk = err.name === 'NeedsPermission';
            return;
        }
        if (where !== this.loadedFor) return;
        this.list = orderPhotos(files, ph.order, ph.excluded);
        this.rev++;
        for (const p of this.list) this.thumb(p, where).then(u => (this.urls = { ...this.urls, [p.name]: u }));
        const first = this.list.find(p => !p.excluded);
        if (first && first.name !== ph.cover) this.cover();
    }

    /** The first photo is the cover: the Sell page's picture and the rail's. */
    cover = debounce(async () => {
        const first = this.list.find(p => !p.excluded);
        if (!first) return;
        try {
            await setCover(this.offer, await thumbnailOf(await first.handle.getFile()), first.name);
        } catch (err) {
            console.error(err);
        }
    }, 800);

    thumb(p, where) {
        const key = `${where}/${p.name}`;
        if (!THUMBS.has(key))
            THUMBS.set(
                key,
                p.handle
                    .getFile()
                    .then(file => thumbnailOf(file, 240))
                    .then(b => URL.createObjectURL(b))
            );
        return THUMBS.get(key);
    }
}
