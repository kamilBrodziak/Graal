// <g-forum-editor-toolbar>: the rich editor's buttons – only what this forum's page offers: bold, italic…, quote,
// code, lists, the forum's own tags (spoiler, user… each wraps what you select), a link, a picture or media from an
// address you type in, a colour, a size, a smiley – Forum editor (the forum's own box), and the preview's tabs (As you
// type, As on the forum) with ↻. The buttons keep the selection in the text (they don't take the focus).
import { Component, format } from '../../../../core/ui/component/component.js';
import { fe, forumPreview, forumBox } from '../../editor/editor-data.js';
import { command, wrap, insert, restore, caretRect } from '../../editor/surface.js';
import { editorHtml, safeUrl } from '../../render.js';

/** The forum's tags the toolbar has a button of its own for (the rest get a [tag] button). */
const OWN = new Set(['b', 'i', 'u', 's', 'quote', 'code', 'list', 'img', 'url', 'media', 'flash', 'size', 'color', 'email', 'spoiler']);
/** phpBB's colour palette, a row of it. */
const COLOURS = [
    '#000000',
    '#404040',
    '#808080',
    '#bfbfbf',
    '#ffffff',
    '#bf0000',
    '#ff0000',
    '#ff8000',
    '#ffbf00',
    '#ffff00',
    '#00bf00',
    '#00ff00',
    '#008080',
    '#00bfff',
    '#0000bf',
    '#0040ff',
    '#4000bf',
    '#8000ff',
    '#bf00bf',
    '#ff00ff',
];
/** The first button of each group (a little space before it). */
const GROUP_START = new Set(['quote', 'url']);
const TABS = ['local', 'forum'];
const BROWSER = { b: 'bold', i: 'italic', u: 'underline', s: 'strikeThrough', list: 'insertUnorderedList', olist: 'insertOrderedList' };

export class ForumEditorToolbar extends Component {
    fe = fe;
    address = '';
    bad = false;

    get page() {
        return fe.page || {};
    }

    get tags() {
        return new Set(this.page.tags || []);
    }

    get buttons() {
        const has = t => this.tags.has(t);
        const ids = ['b', 'i', 'u'];
        if (has('s')) ids.push('s');
        ids.push('quote', 'code', 'list', 'olist');
        if (has('spoiler')) ids.push('spoiler');
        if (this.page.url !== false) ids.push('url');
        if (this.page.img !== false) ids.push('img');
        if (has('media')) ids.push('media');
        const own = ids.map(id => ({ id, text: this.labels[`btn_${id}`], title: this.labels[`hint_${id}`], cls: `b-${id}${GROUP_START.has(id) ? ' gs' : ''}`, tag: '' }));
        const custom = [...this.tags]
            .filter(t => !OWN.has(t))
            .map((t, i) => ({ id: `tag:${t}`, text: `[${t}]`, title: format(this.labels.hint_tag, { tag: t }), cls: i ? 'b-tag' : 'b-tag gs', tag: t }));
        return [...own, ...custom];
    }

    get sizes() {
        return this.page.sizes || [];
    }

    get hasSizes() {
        return this.sizes.length > 0;
    }

    get canColor() {
        return this.page.color !== false;
    }

    get swatches() {
        return COLOURS.map(c => ({ c, style: { background: c } }));
    }

    get smilies() {
        return this.page.smilies || [];
    }

    get hasSmilies() {
        return this.smilies.length > 0;
    }

    get askHint() {
        return this.labels[`ask_${fe.asking}`] || '';
    }

    /** The address field opens where the caret is in the text (where the link or picture goes). */
    get askStyle() {
        void fe.asking;
        const r = caretRect();
        const left = Math.max(8, Math.min(r.left, window.innerWidth - 440));
        return `left:${Math.round(left)}px;top:${Math.round(r.bottom + 6)}px`;
    }

    get addressCls() {
        return { bad: this.bad };
    }

    get tabs() {
        return TABS.map(id => ({ id, label: this.labels[`tab_${id}`], title: this.labels[`tabHint_${id}`] }));
    }

    get onForum() {
        return fe.tab === 'forum';
    }

    /** A button's press keeps the caret in the text. */
    keep(e) {
        e.preventDefault();
    }

    press(e, { b }) {
        if (b.tag) return wrap(b.tag);
        if (BROWSER[b.id]) return command(BROWSER[b.id]);
        if (b.id === 'quote' || b.id === 'code' || b.id === 'spoiler') return wrap(b.id);
        fe.asking = b.id;
        this.address = '';
        this.bad = false;
    }

    pickSize(e) {
        const v = e.currentTarget.value;
        e.currentTarget.value = '';
        if (v) wrap('size', `=${v}`);
    }

    pickColor(e, { s }) {
        wrap('color', `=${s.c}`);
    }

    pickOwnColor(e) {
        wrap('color', `=${e.currentTarget.value}`);
    }

    pickSmiley(e, { s }) {
        insert(editorHtml([{ t: 'text', v: s.code }], { smilies: [s] }));
    }

    typeAddress(e) {
        this.address = e.currentTarget.value;
        this.bad = false;
    }

    addressKey(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            this.putAddress();
        } else if (e.key === 'Escape') this.cancelAddress();
    }

    putAddress() {
        const u = safeUrl(this.address);
        if (!u) {
            this.bad = true;
            return;
        }
        const kind = fe.asking;
        fe.asking = '';
        const text = { t: 'text', v: u };
        if (kind === 'url') {
            const picked = restore()?.toString() || '';
            if (picked.trim()) wrap('url', `=${u}`);
            else insert(editorHtml([{ t: 'tag', name: 'url', arg: '', kids: [text] }]));
        } else insert(editorHtml([{ t: 'tag', name: kind, arg: '', kids: [text] }]));
    }

    cancelAddress() {
        fe.asking = '';
        restore();
    }

    toForum() {
        fe.asking = '';
        forumBox();
    }

    pickTab(e) {
        fe.tab = e.detail;
        if (this.onForum) forumPreview();
    }

    refresh() {
        forumPreview(true);
    }
}
