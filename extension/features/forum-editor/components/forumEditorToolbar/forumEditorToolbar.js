// <g-forum-editor-toolbar>: the rich editor's buttons – only what this forum's page offers: bold, italic…, quote,
// spoiler, a link, More (a picture or media from an address you type in, lists, code, the forum's own tags: each wraps
// what you select), a size, a colour, a smiley – Forum editor (the forum's own box), and the preview's tabs (As you
// type, As on the forum) with ↻. The buttons keep the selection in the text (they don't take the focus).
import { Component, format } from '../../../../core/ui/component/component.js';
import { fe, forumPreview, forumBox, uploadPictures } from '../../editor/editor-data.js';
import { commandList, commandName, runCommand } from '../../editor/commands.js';
import { wrap, insert, restore, caretRect, surface } from '../../editor/surface.js';
import { editorHtml } from '../../render.js';
import { linkAddress } from '../../../../core/ui/rich-links.js';
import { besideStyle, whenMoved } from '../../../../core/ui/beside.js';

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
/** Always in the toolbar; the rest is in the More menu. */
const MAIN = new Set(['b', 'i', 'u', 's', 'quote', 'spoiler', 'url']);
const TABS = ['local', 'forum'];

export class ForumEditorToolbar extends Component {
    fe = fe;
    address = '';
    bad = false;
    askStyle = '';

    get page() {
        return fe.page || {};
    }

    get buttons() {
        return commandList()
            .filter(c => MAIN.has(c.id))
            .map(c => ({ ...c, text: this.labels[`btn_${c.id}`], title: this.labels[`hint_${c.id}`], cls: `b-${c.id}${GROUP_START.has(c.id) ? ' gs' : ''}` }));
    }

    /** What's used less, by name in the More menu ("/" lists it too). */
    get more() {
        return commandList()
            .filter(c => !MAIN.has(c.id))
            .map(c => ({
                ...c,
                text: commandName(c),
                title: c.tag ? format(this.labels.hint_tag, { tag: c.tag }) : this.labels[`hint_${c.id}`],
                cls: c.tag ? 'item b-tag' : `item b-${c.id}`,
            }));
    }

    get sizes() {
        // phpBB's own sizes in the app's language; one the forum added, as the forum names it
        return (this.page.sizes || []).map(z => ({ ...z, text: this.labels[`size_${z.value}`] || z.text }));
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

    /** A picture can also be a file: uploaded in Postimages' window. */
    get canUpload() {
        return fe.asking === 'img' && fe.uploads;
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

    connectedCallback() {
        this.line = null;
        this.placed = () => this.placeAsk();
    }

    renderedCallback() {
        this.placeAsk();
    }

    disconnectedCallback() {
        this.unmoved?.();
    }

    /** A button's press keeps the caret in the text. */
    keep(e) {
        e.preventDefault();
    }

    press(e, { b }) {
        runCommand(b);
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
        const u = linkAddress(this.address);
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
            else {
                // typed without https://: the link shows it as you typed it
                const typed = this.address.trim();
                const own = u.endsWith(typed) && u !== typed;
                insert(editorHtml([{ t: 'tag', name: 'url', arg: own ? `=${u}` : '', kids: [own ? { t: 'text', v: typed } : text] }]));
            }
        } else insert(editorHtml([{ t: 'tag', name: kind, arg: '', kids: [text] }]));
    }

    cancelAddress() {
        fe.asking = '';
        restore();
    }

    upload() {
        fe.asking = '';
        uploadPictures();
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

    /** The address field stays at the line the caret is in (where the link or picture goes), scrolling with it. */
    placeAsk() {
        const area = surface();
        if (!fe.asking || !area) {
            this.line = null;
            this.unmoved?.();
            this.unmoved = null;
            return;
        }
        // a field just opened (a button, Ctrl+K, "/") starts empty
        if (this.line?.kind !== fe.asking) {
            this.address = '';
            this.bad = false;
        }
        // the caret's line is measured once for each field opened: measuring touches the text
        // (again when the editor's width changed: the lines wrap elsewhere)
        if (this.line?.kind !== fe.asking || this.line.width !== area.clientWidth) this.line = { kind: fe.asking, at: caretRect(), scroll: area.scrollTop, width: area.clientWidth };
        this.unmoved ||= whenMoved(area, this.placed);
        const moved = this.line.scroll - area.scrollTop;
        const { left, top, bottom } = this.line.at;
        const box = this.refs.ask?.getBoundingClientRect() || { width: 0, height: 0 };
        const win = { width: window.innerWidth, height: window.innerHeight };
        const style = besideStyle({ left, top: top + moved, bottom: bottom + moved }, box, area.getBoundingClientRect(), win);
        if (style !== this.askStyle) this.askStyle = style;
    }
}
