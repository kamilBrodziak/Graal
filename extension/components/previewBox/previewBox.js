// <g-preview-box what={text} dot="sdot printables" text={html} look="pv printables" code={bool} current={sid} oncopytext={handler}>:
// a listing as a site would show it – a header (the site's dot, what it shows, Copy) over the body: `text` as the
// app's own HTML in the `look` box (core/ui/richText), or as code (HTML, BBCode) with `code`. Copy fires `copytext`:
// the page knows what to copy (rich HTML or BBCode). Its body scrolls inside the window's height; `current` (a
// block's data-sid) is scrolled into view whenever it or the look changes – not on every edit, so your own scrolling stays.
import { Component, prop } from '../../core/ui/component/component.js';
import { deepAll } from '../../core/ui/marks.js';

export class PreviewBox extends Component {
    what = prop('');
    dot = prop('');
    text = prop('');
    look = prop('pv');
    code = prop(false);
    current = prop('');
    shownAt = '';

    renderedCallback() {
        const at = this.current && !this.code ? `${this.look}|${this.current}` : '';
        if (at === this.shownAt) return;
        this.shownAt = at;
        // the body (<g-rich-text>) has drawn the new text: its renderedCallback ran before this one
        if (at) this.showCurrent();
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
