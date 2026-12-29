// <g-photo-editor file={File} type="image/webp" edit={edit} replaces edited onsave={…} onoriginal={…} onclose={…}>: a photo
// edited over the page – cropped (freely or to a shape), turned, straightened, its brightness, contrast and warmth –
// with the size it will have. It changes no file: `save` (detail: { edit, blob }) hands over the finished picture, in
// `type`. edit: what was done to it before (core/photo-edit.js), carried on from; replaces: saving puts it in the original's
// place (said beside the button); edited: it has an edited copy, so the original can be gone back to (`original`).
// busy: it's being saved. "Same as the last one" repeats the last edit saved on another photo.
import { Component, prop, track, format } from '../../core/ui/component/component.js';
import { toRaw } from '../../core/vendor/reactivity.js';
import { RATIOS, noEdit, isEdited, frameOf, cropFor, dragCrop, outputSize } from '../../core/photo-edit.js';
import { renderEdit, encodeEdit, EDITED_MAX } from '../../core/image.js';

/** The preview's longest side (px): quick to draw again while a slider moves. */
const PREVIEW = 1100;
const SLIDERS = { angle: [-15, 15, 0.1], brightness: [-100, 100, 1], contrast: [-100, 100, 1], warmth: [-100, 100, 1] };
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** The last edit saved, for the next photo. */
let lastEdit = null;

const copy = edit => JSON.parse(JSON.stringify(toRaw(edit)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const kb = bytes => Math.max(1, Math.round(bytes / 1024)).toLocaleString();

export class PhotoEditor extends Component {
    file = prop(null);
    type = prop('image/webp');
    edit = prop(null);
    replaces = prop(false);
    edited = prop(false);
    busy = prop(false);
    now = track(noEdit());
    start = null;
    bmp = null;
    error = '';
    /** the finished picture as it would be saved ({ edit, blob }), made a moment after a change */
    made = null;
    drag = null;
    timer = 0;

    get ready() {
        return !!this.bmp;
    }

    get loading() {
        return !this.bmp && !this.error;
    }

    get frame() {
        return this.bmp ? frameOf(this.bmp.width, this.bmp.height, this.now.turn) : { w: 4, h: 3 };
    }

    get stageStyle() {
        const { w, h } = this.frame;
        return { aspectRatio: `${w} / ${h}`, width: `min(100%, ${(62 * w) / h}vh)` };
    }

    get cropStyle() {
        const { x, y, w, h } = this.now.crop;
        return { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` };
    }

    /** A shape is kept by its corners only. */
    get handles() {
        const free = this.now.ratio === 'free';
        return HANDLES.filter(id => free || id.length === 2).map(id => ({ id, cls: `h ${id}` }));
    }

    get ratios() {
        return Object.keys(RATIOS).map(id => ({ id, label: id.includes(':') ? id : this.labels[`ratio_${id}`], cls: this.now.ratio === id ? 'on' : '' }));
    }

    get sliders() {
        return Object.entries(SLIDERS).map(([id, [min, max, step]]) => ({
            id,
            min,
            max,
            step,
            label: this.labels[id],
            value: this.now[id],
            shown: id === 'angle' ? `${this.now[id]}°` : String(this.now[id]),
        }));
    }

    get changed() {
        return this.ready && !same(copy(this.now), this.start) && isEdited(this.now);
    }

    get cantSave() {
        return !this.changed || this.busy;
    }

    get untouched() {
        return !isEdited(this.now);
    }

    get noLast() {
        return !lastEdit || !this.ready;
    }

    get sizeNow() {
        return this.bmp ? format(this.labels.size, { w: this.bmp.width, h: this.bmp.height, kb: kb(this.file.size) }) : '';
    }

    get sizeEdited() {
        if (!this.bmp || this.untouched) return '';
        const { w, h } = outputSize(this.bmp.width, this.bmp.height, this.now, EDITED_MAX);
        return format(this.labels.size, { w, h, kb: this.made ? kb(this.made.blob.size) : '…' });
    }

    get saveText() {
        if (this.busy) return this.labels.saving;
        return this.replaces ? this.labels.replace : this.labels.save;
    }

    get note() {
        return this.replaces ? format(this.labels.replaceNote, { file: this.file.name }) : this.labels.copyNote;
    }

    connectedCallback() {
        this.start = { ...noEdit(), ...(this.edit ? copy(this.edit) : {}) };
        Object.assign(this.now, copy(this.start));
        this.listen(document, 'keydown', e => e.key === 'Escape' && !this.busy && this.closeIt());
        this.watch(
            () => this.bmp && [this.now.turn, this.now.angle, this.now.brightness, this.now.contrast, this.now.warmth].join(),
            () => this.draw()
        );
        this.watch(
            () => this.bmp && JSON.stringify(this.now),
            () => this.makeSoon()
        );
        this.open();
    }

    disconnectedCallback() {
        clearTimeout(this.timer);
        this.bmp?.close();
    }

    closeIt() {
        this.dispatch('close');
    }

    dragStart(e, locals) {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        this.drag = { by: locals?.h?.id || 'move', x: e.clientX, y: e.clientY, crop: copy(this.now.crop) };
    }

    dragOn(e) {
        if (!this.drag) return;
        const box = this.refs.stage.getBoundingClientRect();
        const { by, x, y, crop } = this.drag;
        this.now.crop = dragCrop(crop, by, (e.clientX - x) / box.width, (e.clientY - y) / box.height, this.now.ratio, this.frame);
    }

    dragEnd() {
        this.drag = null;
    }

    pickRatio(e, { r }) {
        this.now.ratio = r.id;
        // free: from the crop there is
        if (r.id !== 'free') this.now.crop = cropFor(r.id, this.frame);
    }

    turnLeft() {
        this.turnBy(270);
    }

    turnRight() {
        this.turnBy(90);
    }

    slide(e, { s }) {
        this.now[s.id] = Number(e.currentTarget.value);
    }

    zero(e, { s }) {
        this.now[s.id] = 0;
    }

    likeLast() {
        const last = copy(lastEdit);
        Object.assign(this.now, last);
        // the same shape on a photo of other proportions: as large as it fits
        const { w, h } = this.frame;
        if (last.ratio !== 'free' && Math.abs(last.crop.w / last.crop.h - cropFor(last.ratio, { w, h }).w / cropFor(last.ratio, { w, h }).h) > 0.01) this.now.crop = cropFor(last.ratio, this.frame);
    }

    reset() {
        Object.assign(this.now, noEdit());
    }

    toOriginal() {
        this.dispatch('original');
    }

    async saveIt() {
        clearTimeout(this.timer);
        try {
            const edit = copy(this.now);
            const { blob } = this.made && same(this.made.edit, edit) ? this.made : await this.make(edit);
            lastEdit = edit;
            this.dispatch('save', { edit, blob });
        } catch (err) {
            this.error = err.message;
        }
    }

    async open() {
        try {
            this.bmp = await createImageBitmap(this.file);
        } catch {
            this.error = format(this.labels.unreadable, { file: this.file.name });
        }
    }

    draw() {
        if (this.bmp && this.refs.canvas) renderEdit(this.bmp, copy(this.now), this.refs.canvas, { max: PREVIEW, whole: true });
    }

    turnBy(by) {
        this.now.turn = (this.now.turn + by) % 360;
        this.now.crop = cropFor(this.now.ratio, this.frame);
    }

    async make(edit) {
        return { edit, blob: await encodeEdit(this.bmp, edit, { type: this.type, under: this.file.size }) };
    }

    /** The finished picture, for its size: once the changes stop for a moment. */
    makeSoon() {
        this.made = null;
        clearTimeout(this.timer);
        if (this.untouched) return;
        this.timer = setTimeout(async () => {
            const edit = copy(this.now);
            const made = await this.make(edit).catch(err => console.error('Graal: photo', err));
            if (made && same(copy(this.now), edit)) this.made = made;
        }, 350);
    }
}
