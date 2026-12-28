// <g-preview-box what={text} dot="sdot printables" text={html} look="pv printables" code={bool} current={sid} hint={note} oncopytext={handler}>:
// a listing as a site would show it – a header (the site's dot, what it shows, Copy) over the body: `text` as the
// app's own HTML in the `look` box (core/ui/richText), or as code (HTML, BBCode) with `code`. Copy fires `copytext`:
// the page knows what to copy (rich HTML or BBCode). `hint`: a note about what's shown, on the ? beside Copy. Its body scrolls inside the window's height; `current` (a
// block's data-sid) is scrolled into view whenever it or the look changes – not on every edit, so your own scrolling stays.
import { Component, prop } from '../../core/ui/component/component.js';
import { deepAll } from '../../core/ui/marks.js';

export class PreviewBox extends Component {
    what = prop('');
    dot = prop('');
    text = prop('');
    hint = prop('');
    code = prop(false);
    static api = ['look', 'current'];
    _look = 'pv';
    _current = '';

    get look() {
        return this._look;
    }

    set look(v) {
        this._look = v;
        this.followCurrent();
    }

    get current() {
        return this._current;
    }

    set current(v) {
        this._current = v;
        this.followCurrent();
    }

    /** The current block or the look changed: once the body has drawn (this batch of renders), it's scrolled to. */
    async followCurrent() {
        await Promise.resolve();
        if (this.current && !this.code) this.showCurrent();
    }

    copy() {
        this.dispatch('copytext');
    }

    /** Scrolls the body (not the window) so the current block shows: its top, or all of it when it fits. */
    showCurrent() {
        const box = this.refs.body;
        const el = box && deepAll(this.shadowRoot, `[data-sid="${CSS.escape(this.current)}"]`)[0];
        if (!el) return;
        const b = box.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const pad = 16;
        if (r.top >= b.top + pad && r.bottom <= b.bottom - pad) return;
        const up = r.top - b.top - pad;
        const fits = r.height + 2 * pad <= b.height;
        box.scrollBy({ top: fits && r.bottom > b.bottom ? r.bottom - b.bottom + pad : up, behavior: 'smooth' });
    }
}
