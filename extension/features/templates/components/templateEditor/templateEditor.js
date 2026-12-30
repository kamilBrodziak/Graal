// <g-template-editor text={text} template={template} readonly onchange={handler}>: a section template's rich text
// editor – the forum editor's surface (core/ui/rich-surface.js: bold, lists, links with the usual shortcuts, undo) with
// the templates' own pieces: a variable is a pill showing its name (put in with Variable), a repeat and a condition
// are boxes with their settings in a header (Repeat, Only if; what they go over or check is picked there). What can
// be picked comes from `template` (the model's variables and the template's inputs: models/sections/scope.js
// catalog, named in this editor's labels). `values`: { variable: its value } – a record's own text, not a template's:
// the pills show the values, Repeat and Only if aren't offered, the toolbar shows while you're in it. `readonly`: shown, not edited (no toolbar). Every change fires `change`
// (detail: the template's text).
import { Component } from '../../../../core/ui/component/component.js';
import { RichSurface, element } from '../../../../core/ui/rich-surface.js';
import { linkAddress } from '../../../../core/ui/rich-links.js';
import { fromDom } from '../../../forum-editor/from-dom.js';
import { templateHtml, pillHtml, newBoxHtml, elsePart, readBack } from '../../engine/editor-html.js';
import { eachArgs, eachArg, ifArg, itemName } from '../../engine/syntax.js';
import { catalog, MODEL_VARS } from '../../../models/sections/scope.js';
import { OFFER_VARS, LIST_VARS } from '../../../sell/sections/scope.js';
import { MONTH_VARS, YEAR_VARS, WANT_VARS } from '../../../posts/scope.js';

/** What a record of each kind of template has (a model's variables, an offer's, a list post's, a summary's, the want to buy post's). */
const KIND_VARS = { model: MODEL_VARS, sell: OFFER_VARS, list: LIST_VARS, month: MONTH_VARS, year: YEAR_VARS, want: WANT_VARS };

const FORMAT = [
    { id: 'b', cmd: 'bold', cls: 'b-b' },
    { id: 'i', cmd: 'italic', cls: 'b-i' },
    { id: 'u', cmd: 'underline', cls: 'b-u' },
    { id: 's', cmd: 'strikeThrough', cls: 'b-s' },
    { id: 'h', cmd: 'heading', cls: 'b-h' },
    { id: 'ul', cmd: 'insertUnorderedList', cls: '' },
    { id: 'ol', cmd: 'insertOrderedList', cls: '' },
    { id: 'spoiler', cmd: 'spoiler', cls: '' },
];

/** Keys with Ctrl (⌘ on a Mac) -> the toolbar's command; by the key's place, so any keyboard layout works. */
const SHORTCUTS = { KeyB: 'bold', KeyI: 'italic', KeyU: 'underline', 'Shift+KeyX': 'strikeThrough', 'Shift+Digit7': 'insertOrderedList', 'Shift+Digit8': 'insertUnorderedList' };

/** The catalog of a template's inputs, made again only when they or the language change (a new one draws the editors again). */
const cache = { key: '', value: null };
/** The clipboard's own type for a block copied here (its template text). */
const COPIED = 'application/x-graal-template';

const WORDS = ['repeat', 'between', 'betweenNone', 'onlyIf', 'otherwise', 'addOtherwise', 'removeOtherwise', 'remove', 'op_has', 'op_not', 'op_gt', 'op_is'];

export class TemplateEditor extends Component {
    static sheets = ['../../../../core/ui/rich-surface.css'];
    static api = ['text', 'template', 'readonly', 'values'];
    _text = '';
    _template = null;
    _readonly = false;
    _values = null;
    rich = new RichSurface();
    /** the text this editor sent last (the parent passing it back isn't a change to draw) */
    sent = null;
    loops = [];
    address = '';

    get text() {
        return this._text;
    }

    set text(v) {
        this._text = v ?? '';
        if (this._text === this.sent) return;
        // another text (another section): its own history
        this.rich.resetHistory(this._text);
        this.redraw();
    }

    get template() {
        return this._template;
    }

    set template(v) {
        const before = this.catalog();
        this._template = v;
        if (this.catalog() !== before) this.redraw();
    }

    get readonly() {
        return this._readonly;
    }

    set readonly(v) {
        this._readonly = v !== null && v !== undefined && v !== false;
    }

    get values() {
        return this._values;
    }

    set values(v) {
        const same = JSON.stringify(v) === JSON.stringify(this._values);
        this._values = v || null;
        if (!same) this.redraw();
    }

    get logic() {
        return !this._values;
    }

    get editable() {
        return this._readonly ? 'false' : 'true';
    }

    get teCls() {
        return this._readonly ? 'te ro' : this._values ? 'te plain' : 'te';
    }

    get formatButtons() {
        return FORMAT.map(b => ({ ...b, text: this.labels[`btn_${b.id}`], title: this.labels[`hint_${b.id}`] }));
    }

    /** The variables for the caret's place (a repeat's item first), in their groups. */
    get varGroups() {
        return this.groups(this.cat()?.vars(this.loops) || []);
    }

    /** The variables a link can go to (a model's Tip link, its pages). */
    get linkVars() {
        return this.cat()?.links() || [];
    }

    get listGroups() {
        return this.groups(this.cat()?.lists(this.loops) || []);
    }

    renderedCallback() {
        const el = this.refs.surface;
        if (!el || this.rich.el === el) return;
        this.rich.attach(el);
        this.rich.useBlocks('.bbtag.block, .tbox');
        this.rich.useHistory({
            read: () => this.currentText(),
            show: text => {
                this._text = text;
                this.draw();
                this.dispatch('change', text);
            },
        });
        this.rich.resetHistory(this._text);
        this.draw();
    }

    /** A toolbar button keeps the selection in the text (a mousedown would take it). */
    keep(e) {
        e.preventDefault();
    }

    press(e, { b }) {
        this.run(b.cmd);
    }

    typeAddress(e) {
        this.address = e.currentTarget.value;
    }

    addressKey(e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        this.putLink();
        this.refs.link?.hide();
    }

    putLink() {
        const typed = this.address.trim();
        const url = linkAddress(typed);
        this.address = '';
        if (!url) return;
        this.linkTo(url, typed.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
    }

    putLinkVar(e, { c }) {
        const raw = `{{${c.path}}}`;
        this.linkTo(raw, pillHtml(raw, c.label));
    }

    /** The link the caret is in goes to `url`; else the selected text does, or `shown` put in at the caret. */
    linkTo(url, shown) {
        const r = this.rich.restore();
        const link = this.rich.caretElement()?.closest('a');
        if (link) {
            link.setAttribute('href', url);
            link.dataset.bb = 'url';
            link.dataset.arg = `=${url}`;
            this.rich.changed();
        } else if (r?.collapsed) this.rich.insert(`<a href="${url.replace(/"/g, '%22')}">${shown}</a>`);
        else this.rich.command('createLink', url);
    }

    /** Opening a picker: what the caret's place offers (inside a repeat, its item's fields). */
    caretPlace() {
        this.loops = this.loopsAt(this.rich.caretElement());
    }

    putVar(e, { c }) {
        this.rich.insertElement(element(pillHtml(`{{${c.path}}}`, c.label)));
    }

    putRepeat(e, { c }) {
        this.putBox('each', eachArg({ list: c.path, as: this.freeName(itemName(c.path)), sep: null }));
    }

    putCondition(e, { c }) {
        this.putBox('if', ifArg({ path: c.path, op: 'has', value: '' }));
    }

    edit(e) {
        // a box's settings are read when they're done (change)
        if (e.target?.closest?.('[data-ui]')) return;
        this.send();
    }

    /** A box's setting changed: its tag follows, and the editor draws again (the pills' names may change). */
    headChanged(e) {
        const head = e.target?.closest?.('[data-ui]');
        if (!head) return;
        const box = head.parentElement;
        const val = k => head.querySelector(`[data-k="${k}"]`)?.value ?? '';
        if (box.dataset.bb === 'each') {
            const before = eachArgs(box.dataset.arg);
            const list = val('list');
            const as = list === before.list ? before.as : this.freeName(itemName(list), box);
            if (as !== before.as) renameItem(box, before.as, as);
            const sep = val('sep');
            box.dataset.arg = eachArg({ list, as, sep: sep === '' ? null : sep });
        } else {
            box.dataset.arg = ifArg({ path: val('path'), op: val('op'), value: val('value') });
        }
        this.send();
        this.rich.record();
        this.draw();
    }

    /** A box's header button: take the box away (its content stays), add or drop "otherwise". */
    headClick(e) {
        const btn = e.target?.closest?.('[data-act]');
        if (!btn) return;
        e.preventDefault();
        const act = btn.dataset.act;
        const part = btn.closest('[data-bb="then"], [data-bb="else"], [data-bb="each"], [data-bb="if"]');
        const box = act === 'dropElse' ? part?.parentElement : btn.closest('[data-ui]')?.parentElement;
        if (!box) return;
        if (act === 'unwrap') {
            const body = box.dataset.bb === 'if' ? box.querySelector(':scope > [data-bb="then"]') : box;
            const kids = [...(body?.childNodes || [])].filter(n => !(n.nodeType === 1 && n.hasAttribute('data-ui')));
            box.replaceWith(...kids);
        } else if (act === 'addElse') {
            const el = box.tagName === 'DIV' ? 'div' : 'span';
            box.append(element(elsePart(el === 'div' ? '<br>' : '\u200b', this.cat(), el)));
            btn.hidden = true;
        } else if (act === 'dropElse') {
            part.remove();
            const add = box.querySelector(':scope > [data-ui] [data-act="addElse"]');
            if (add) add.hidden = false;
        }
        this.send();
        this.rich.record();
        this.draw();
    }

    keys(e) {
        if (e.target?.closest?.('[data-ui]')) return;
        if (this.shortcut(e)) return;
        if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && !e.metaKey && this.rich.unwrapAtStart('[data-bb="spoiler"]')) {
            e.preventDefault();
            return;
        }
        if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey && this.rich.inList()) {
            e.preventDefault();
            this.rich.command(e.shiftKey ? 'outdent' : 'indent');
            return;
        }
        if (e.key === 'Enter' && !e.shiftKey && this.enterInItemBox(e)) return;
        if (e.key !== 'Enter' || e.shiftKey || this.rich.inList()) return;
        e.preventDefault();
        // Enter ends a heading: the next line is plain text
        const h = this.rich.caretElement()?.closest('h3');
        if (h) return this.afterHeading(h);
        this.rich.command('insertLineBreak');
    }

    /** A block selected by its heading, copied or cut: its template text, and for pasting it here whole. */
    copyOut(e) {
        const block = this.rich.pickedBlock();
        if (!block || !e.clipboardData) return;
        e.preventDefault();
        const box = document.createElement('div');
        box.append(this.rich.selectedFragment());
        const text = readBack(fromDom(box));
        e.clipboardData.setData('text/plain', text);
        e.clipboardData.setData(COPIED, text);
        if (e.type === 'cut' && !this._readonly) this.rich.command('delete');
    }

    /** A block copied here, as a block again; anything else the browser pastes. */
    pasteIn(e) {
        const text = e.clipboardData?.getData(COPIED);
        if (!text || this._readonly || e.target?.closest?.('[data-ui]')) return;
        e.preventDefault();
        const block = element(templateHtml(text, this.cat()));
        if (block) this.rich.insertElement(block);
        // drawn again: its settings' lists and names are this place's
        const at = this.rich.caretOffset();
        this.draw();
        this.rich.placeCaret(at);
    }

    shortcut(e) {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
        const cmd = SHORTCUTS[`${e.shiftKey ? 'Shift+' : ''}${e.code}`];
        if (!cmd) return false;
        e.preventDefault();
        this.run(cmd);
        return true;
    }

    /**
     * Enter in a box inside a list's line: at the line's end a new, empty line under it (the browser would copy the
     * box into it); elsewhere a line break inside the box. -> true when it handled the key
     */
    enterInItemBox(e) {
        const at = this.rich.caretElement();
        const box = at?.closest('.tbox');
        const li = at?.closest('li');
        if (!box || !li || !li.contains(box)) return false;
        e.preventDefault();
        const r = this.rich.range();
        const after = document.createRange();
        if (r) {
            after.setStart(r.endContainer, r.endOffset);
            after.setEnd(li, li.childNodes.length);
        }
        const rest = r ? after.cloneContents() : null;
        const atEnd = !!r && !after.toString().replace(/[\u200b\s]/g, '') && !rest?.querySelector?.('[data-raw], img');
        if (!atEnd) {
            this.rich.command('insertLineBreak');
            return true;
        }
        const line = document.createElement('li');
        line.append(document.createElement('br'));
        li.after(line);
        const caret = document.createRange();
        caret.setStart(line, 0);
        caret.collapse(true);
        this.rich.select(caret);
        this.rich.changed();
        return true;
    }

    /** What can be picked, for the template's inputs, named in this editor's labels (cached: every editor shares it). */
    catalog() {
        if (!this._template) return null;
        const k = KIND_VARS[this._template.kind] ? this._template.kind : 'model';
        const key = JSON.stringify([k, this.labels.var_game, (this._template.inputs || []).map(i => [i.id, i.label, i.kind])]);
        if (key !== cache.key || !cache.value) {
            cache.key = key;
            cache.value = catalog(
                this._template,
                {
                    name: id => (`var_${k}_${id}` in this.labels ? this.labels[`var_${k}_${id}`] : `var_${id}` in this.labels ? this.labels[`var_${id}`] : id),
                    field: (list, field) => (`field_${list}_${field}` in this.labels ? this.labels[`field_${list}_${field}`] : `field_${field}` in this.labels ? this.labels[`field_${field}`] : field),
                    part: id => this.labels[`part_${id}`] || this.labels[`var_${id}`] || id,
                    item: this.labels.itemField,
                    groups: { model: this.labels[`group_${k}`] || this.labels.group_model, inputs: this.labels.group_inputs, item: this.labels.group_item },
                },
                KIND_VARS[k]
            );
        }
        return cache.value;
    }

    cat() {
        const c = this.catalog();
        if (!c) return null;
        const label = this._values ? (path, loops) => this._values[path] || c.label(path, loops) : c.label;
        return { ...c, label, words: Object.fromEntries(WORDS.map(k => [k, this.labels[`box_${k}`]])) };
    }

    groups(choices) {
        const out = [];
        for (const c of choices) {
            const id = c.group || '';
            let g = out.find(x => x.id === id);
            if (!g) out.push((g = { id, name: id, items: [] }));
            if (!g.items.some(x => x.path === c.path)) g.items.push(c);
        }
        return out;
    }

    run(cmd) {
        if (cmd === 'heading') {
            const h = this.rich.caretElement()?.closest('h3');
            this.rich.command('formatBlock', h ? 'div' : 'h3');
        } else if (cmd === 'spoiler') {
            this.rich.wrapIn(element('<div class="bbtag block" data-bb="spoiler" data-arg="" data-label="spoiler"></div>'));
        } else this.rich.command(cmd);
        this.send();
    }

    afterHeading(h) {
        const line = document.createTextNode('\u200b');
        h.after(line);
        const r = document.createRange();
        r.setStart(line, 1);
        r.collapse(true);
        this.rich.select(r);
        this.send();
    }

    /** A box at the caret, around what's selected: a block on a line of its own or in a list's empty item, inline within a sentence. */
    putBox(kind, arg) {
        const r = this.rich.restore();
        if (!r) return;
        const frag = r.collapsed ? null : r.cloneContents();
        const multi = frag?.querySelector?.('br, div, ul, ol, h3, li');
        const li = this.rich.caretElement()?.closest('li');
        // in a list's item: the whole item (empty, or all of it selected) looks like a block, a few words stay inline
        const rest = li ? li.textContent.replace(r.toString(), '').replace(/[\u200b\s]/g, '') : '';
        const look = multi ? 'block' : !li ? (r.collapsed ? 'block' : 'inline') : rest ? 'inline' : 'line';
        const box = element(newBoxHtml(kind, arg, this.cat(), this.loopsAt(this.rich.caretElement()), look));
        const head = box.querySelector(':scope > [data-ui]');
        if (kind === 'if') this.rich.wrapIn(box, { into: box.querySelector(':scope > [data-bb="then"]') });
        else {
            this.rich.wrapIn(box);
            if (head && !box.contains(head)) box.prepend(head);
        }
        this.send();
    }

    /** The repeats around an element, outermost first. */
    loopsAt(el) {
        const out = [];
        for (let n = el?.closest?.('[data-bb="each"]'); n && this.refs.surface?.contains(n); n = n.parentElement?.closest('[data-bb="each"]')) {
            const a = eachArgs(n.dataset.arg);
            out.unshift({ list: a.list, as: a.as });
        }
        return out;
    }

    /** A name for a repeat's item that the repeats around it don't use. */
    freeName(base, box = null) {
        const taken = new Set(this.loopsAt(box ? box.parentElement : this.rich.caretElement()).map(l => l.as));
        let name = base;
        for (let n = 2; taken.has(name); n++) name = `${base}${n}`;
        return name;
    }

    /** What's in the editor -> the template's text, sent to the parent (and kept for undo). */
    send() {
        const el = this.refs.surface;
        if (!el) return;
        const text = this.currentText();
        if (text === this.sent) return;
        this.sent = text;
        this._text = text;
        this.dispatch('change', text);
    }

    /** What the editor shows, as the template's text (a heading the browser made gets its tag first). */
    currentText() {
        const el = this.refs.surface;
        if (!el) return this._text;
        for (const h of el.querySelectorAll('h3:not([data-bb])')) {
            h.dataset.bb = 'h';
            h.dataset.arg = '';
        }
        return readBack(fromDom(el));
    }

    async redraw() {
        await Promise.resolve();
        this.draw();
    }

    /** The text drawn in the editor (pills, boxes); the caret isn't kept. */
    draw() {
        const el = this.refs.surface;
        const cat = this.cat();
        if (!el || !cat) return;
        this.sent = this._text;
        el.innerHTML = templateHtml(this._text, cat);
    }
}

/** A repeat's item renamed (feature -> expansion): the pills and boxes inside that read it follow. */
function renameItem(box, from, to) {
    const re = new RegExp(`^(\\{\\{|=!?)${from}(?=[.}|>=]|$)`);
    for (const el of box.querySelectorAll('[data-raw]')) el.dataset.raw = el.dataset.raw.replace(re, `$1${to}`);
    for (const el of box.querySelectorAll('[data-bb="each"], [data-bb="if"]')) el.dataset.arg = el.dataset.arg.replace(re, `$1${to}`);
}
