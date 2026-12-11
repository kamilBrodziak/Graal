// <g-bundle-contents editor={ed} line={l} index={i}>: a bundle's items (one price for all of them: the line's), as a
// tree under its price – each row: how many, what it saves as; clicked, its editor (a new one's name, "Saves as",
// qty, ⑂ lines); ⑂ variant, ↥ take it out (its own line again, its price as it had), × remove. "＋ Add an item" and a
// drop zone: a line dragged from the receipt becomes one of its items. Reading: the items, nothing to change.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { cleanName } from '../../reader/index.js';
import { reading, onShop, pickOnPage, keyOf } from '../../editor.js';
import { addExtra, targetInfo, issuesOfRow } from '../../review.js';
import { targetWords, issueWords } from '../../words.js';

const firstLine = t =>
    String(t ?? '')
        .split(/\n+/)[0]
        .trim();
const isNew = r => r.choice.startsWith('new:');

export class BundleContents extends Component {
    static sheets = ['../orders.css'];
    editor = prop();
    line = prop();
    index = prop(0);
    over = false;

    get cat() {
        return this.editor.s.cat;
    }

    get isReading() {
        return reading(this.editor);
    }

    get editing() {
        return !this.isReading;
    }

    get canPick() {
        return onShop(this.editor);
    }

    get list() {
        return this.line.contents || [];
    }

    /** the game its items mostly belong to: their searches show it first */
    get game() {
        return this.cat.bundleGame(this.line);
    }

    get head() {
        return format(this.labels.inBundle, { n: this.list.length });
    }

    get bits() {
        const L = this.labels;
        const count = f => this.list.filter(f).length;
        const exp = count(r => r.choice === 'new:expansion');
        const upg = count(r => r.choice === 'new:upgrade' || r.choice === 'new:universal');
        return [exp && format(L.newExpansions, { n: exp }), upg && format(L.newUpgrades, { n: upg })].filter(Boolean).join(' · ');
    }

    /** a captured bundle whose page listed nothing */
    get noList() {
        return this.editing && !this.list.length && this.line.choice === 'new:bundle' && !!this.line.bundle && !this.line.scanned?.length;
    }

    get rows() {
        const L = this.labels;
        const n = this.list.length;
        return this.list.map((r, k) => {
            // a new item names no game of its own: it's the bundle's (as it saves)
            const info = targetInfo(this.cat, { keep: r.choice !== 'skip', choice: r.choice, newName: r.name, baseId: r.baseId || this.game });
            const words = targetWords(info, L);
            const warn = issueWords(issuesOfRow(r), L);
            const open = this.editing && !!r.open;
            return {
                key: keyOf(r),
                k,
                r,
                qty: Number(r.qty) || 1,
                branch: k === n - 1 ? '└' : '├',
                cls: `titem${k === n - 1 ? ' last' : ''}${open ? ' open' : ''}${r.choice === 'skip' ? ' off' : ''}${this.editing ? '' : ' ro'}`,
                title: info.fresh || info.choose ? words : info.name || words,
                kind:
                    info.fresh || info.choose || info.skip || info.missing
                        ? ''
                        : info.game
                          ? format(L.typeOfGame, { type: L[`type_${info.type}`] || info.type, game: info.game })
                          : L[`type_${info.type}`] || '',
                warn,
                open,
                showName: isNew(r) || r.choice === 'search',
                onPage: r.text && r.text !== r.name ? format(L.onPage, { name: r.text }) : '',
                glyph: this.editor.picking === `content${this.index}.${k}` ? '…' : '⌖',
                readExtras: !open && (r.extras || []).some(e => String(e.text).trim()),
            };
        });
    }

    get dropCls() {
        return `drop${this.editor.dragging >= 0 ? ' ready' : ''}${this.over ? ' over' : ''}`;
    }

    get dropText() {
        return this.editor.dragging >= 0 ? this.labels.dropNow : this.labels.dropHint;
    }

    connectedCallback() {
        // made once (from the page's product list, from your bundle), then edited in place (Catalog.contentsOf)
        if (!this.line.contents) this.cat.contentsOf(this.line);
    }

    toggleRow(e, { x }) {
        if (this.editing) x.r.open = !x.r.open;
    }

    addVariant(e, { x }) {
        e.stopPropagation();
        addExtra(x.r, this.cat.langs);
        x.r.open = true;
    }

    takeOut(e, { x }) {
        e.stopPropagation();
        delete x.r.open;
        this.editor.s.takeOut(this.index, x.k);
        this.editor.open.add(toRaw(this.editor.s.lines[this.index + 1]));
    }

    dropRow(e, { x }) {
        e.stopPropagation();
        this.line.contents.splice(x.k, 1);
    }

    setName(e, { x }) {
        x.r.name = e.currentTarget.value;
    }

    async pickName(e, { x }) {
        const p = await pickOnPage(this.editor, `content${this.index}.${x.k}`, t => cleanName(firstLine(t)) || null);
        if (p) x.r.name = p.value;
    }

    setQty(e, { x }) {
        x.r.qty = Math.max(1, Number(e.currentTarget.value) || 1);
    }

    addItem() {
        const choice = this.cat.nextBundleItem(this.line, this.editor.s.lines);
        this.line.contents.push({ text: '', choice, name: '', baseId: '', qty: 1, match: { matches: [] }, extras: [], open: true, searching: choice === 'search' });
    }

    dragOver(e) {
        if (this.editor.dragging < 0) return;
        e.preventDefault();
        this.over = true;
    }

    dragLeave() {
        this.over = false;
    }

    dropLine(e) {
        e.preventDefault();
        this.over = false;
        const from = this.editor.dragging;
        this.editor.dragging = -1;
        if (from < 0) return;
        const b = this.index;
        this.editor.open.delete(toRaw(this.editor.s.lines[from]));
        this.editor.s.moveIntoBundle(from, b);
    }
}
