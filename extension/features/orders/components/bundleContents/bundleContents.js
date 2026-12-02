// <g-bundle-contents editor={ed} line={l}>: a new bundle's contents – one row per product on the page (what you have /
// a new upgrade / a new expansion / not saved), editable, each with its ⑂ lines, and "＋ add an item". One price for
// all of them (the line's).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { cleanName } from '../../reader/index.js';
import { reading, onShop, pickOnPage } from '../../editor.js';
import { addExtra } from '../../review.js';

const firstLine = t =>
    String(t ?? '')
        .split(/\n+/)[0]
        .trim();
const isNew = r => r.choice.startsWith('new:');

export class BundleContents extends Component {
    static sheets = ['../orders.css'];
    editor = prop();
    line = prop();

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

    get open() {
        return this.line.contentsOpen !== false;
    }

    get list() {
        return this.line.contents || [];
    }

    get head() {
        return format(this.labels.inBundle, { arrow: this.open ? '▾' : '▸', n: this.list.length });
    }

    get bits() {
        const L = this.labels;
        const count = f => this.list.filter(f).length;
        const matched = count(r => !isNew(r) && r.choice !== 'skip');
        const exp = count(r => r.choice === 'new:expansion');
        const upg = count(r => r.choice === 'new:upgrade');
        const off = count(r => r.choice === 'skip');
        return [matched && format(L.matched, { n: matched }), exp && format(L.newExpansions, { n: exp }), upg && format(L.newUpgrades, { n: upg }), off && format(L.notSaved, { n: off })]
            .filter(Boolean)
            .join(' · ');
    }

    get noList() {
        return !this.line.scanned?.length;
    }

    get rows() {
        const fam = this.cat.bundleCandidates(this.line.baseId);
        const L = this.labels;
        return this.list.map((r, k) => {
            const shown = new Set();
            const opts = [...(r.match?.matches || []), ...fam]
                .map(c => ({ value: `${c.kind}:${c.id}`, label: `${c.name}${c.local && c.local !== c.name ? ` · ${c.local}` : ''}` }))
                .filter(o => !shown.has(o.value) && shown.add(o.value));
            if (/^(bgg|extra|bundle):/.test(r.choice) && !shown.has(r.choice)) opts.unshift({ value: r.choice, label: this.cat.itemOf(r.choice)?.it.name || r.choice });
            opts.push({ value: 'new:upgrade', label: L.newUpgrade }, { value: 'new:expansion', label: L.newExpansion }, { value: 'skip', label: L.skip });
            return {
                key: k,
                k,
                r,
                opts,
                cls: `crow${r.choice === 'skip' ? ' off' : ''}`,
                fresh: isNew(r) && this.editing,
                text: isNew(r) ? r.name : r.text || L.byYou,
                title: r.text ? format(L.onPage, { name: r.text }) : '',
                glyph: this.editor.picking === `content${k}` ? '…' : '⌖',
            };
        });
    }

    connectedCallback() {
        // made once from the page's product list, then edited in place (Catalog.contentsOf)
        if (!this.line.contents) this.cat.contentsOf(this.line);
    }

    toggleOpen() {
        this.line.contentsOpen = !this.open;
    }

    setName(e, { x }) {
        x.r.name = e.currentTarget.value;
    }

    async pickName(e, { x }) {
        const p = await pickOnPage(this.editor, `content${x.k}`, t => cleanName(firstLine(t)) || null);
        if (p) x.r.name = p.value;
    }

    setChoice(e, { x }) {
        x.r.choice = e.currentTarget.value;
    }

    addVariant(e, { x }) {
        addExtra(x.r, this.cat.langs);
    }

    dropRow(e, { x }) {
        this.line.contents.splice(x.k, 1);
    }

    addItem() {
        const fam = this.cat.bundleCandidates(this.line.baseId);
        this.line.contents.push({ text: '', choice: fam[0] ? `${fam[0].kind}:${fam[0].id}` : 'new:upgrade', name: '', match: { matches: [] }, extras: [] });
    }
}
