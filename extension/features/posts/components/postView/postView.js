// <g-post-view kind="month">: a post (a month's or a year's summary, the want to buy post) as it goes to the place
// picked – the forum, Facebook, BGG –, in the language that place gets: its title and text as they'll look, or as code
// (BBCode, BGG's markup), and Copy (the title and the text). It's read-only: it's written from your data, changed in its
// template or where you post it. ../../posts-data.js.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { escapeHtml } from '../../../../core/md.js';
import { computed } from '../../../../core/vendor/reactivity.js';
import { LANGS } from '../../../../core/lang.js';
import { PLACES } from '../../render.js';
import { view, post, placeLang, setPlaceLang, wantCount } from '../../posts-data.js';

export class PostView extends Component {
    view = view;
    kind = prop('month');
    asCode = false;
    /** the post, written once per change */
    written = computed(() => post(this.kind));

    get places() {
        return PLACES.map(p => ({ id: p.id, label: p.name }));
    }

    get place() {
        return PLACES.find(p => p.id === view.place);
    }

    get langs() {
        return LANGS.map(l => ({ id: l.id, label: l.short }));
    }

    get manyLangs() {
        return LANGS.length > 1;
    }

    get postLang() {
        return placeLang(view.place);
    }

    get canCode() {
        return this.place.format !== 'text';
    }

    get code() {
        return this.asCode && this.canCode;
    }

    get views() {
        return [
            { id: 'look', label: this.labels.viewLook },
            { id: 'code', label: this.labels[`viewCode_${this.place.format}`] },
        ];
    }

    get shownView() {
        return this.code ? 'code' : 'look';
    }

    /** Nothing of yours to show (the want to buy post's intro alone says nothing). */
    get empty() {
        return !this.written.value.blocks.length || (this.kind === 'want' && !wantCount());
    }

    get emptyText() {
        return this.labels[`empty_${this.kind}`];
    }

    get what() {
        return `${this.place.name} · ${this.written.value.title}`;
    }

    get look() {
        return `pv ${this.canCode ? 'forum' : 'plain'}`;
    }

    get shown() {
        const p = this.written.value;
        if (this.code) return p.text;
        const body = p.blocks.map(b => `<div class="blk">${b.html}</div>`).join('');
        return `<p class="pv-title">${escapeHtml(p.title)}</p>${this.canCode ? `<div class="bb">${body}</div>` : body}`;
    }

    get templateHref() {
        return `#/templates/${this.kind}`;
    }

    pickPlace(e) {
        view.place = e.detail;
    }

    pickLang(e) {
        setPlaceLang(view.place, e.detail);
    }

    pickView(e) {
        this.asCode = e.detail === 'code';
    }

    async copy() {
        const p = this.written.value;
        try {
            await navigator.clipboard.writeText([p.title, p.text].filter(Boolean).join('\n\n'));
            toast(this.labels.copied);
        } catch (e) {
            toast(format(this.labels.clipboardBlocked, { error: e.message }), 'error');
        }
    }
}
