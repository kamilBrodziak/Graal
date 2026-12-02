// <g-line-editor editor={ed} line={l} index={i}>: one line of the receipt, open – editing: keep it, its name (a new
// item's own name: the page's text shows under it), ⌖ (on a shop's page), Move to… (a saved order), ⑂ variant / name
// in a language, ⇆ split, × remove; what it's wrong about; "Saves as" (your items, the game's family, search your
// collection, a new one, skip), a new item's game and a bundle's contents; its price (qty, unit, tax on top) and its
// line total with its shipping share. Reading: what it saves as (a link to it on the Games page), qty, unit price, line
// total and shipping share.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { formatMoney } from '../../../games/costs.js';
import { search } from '../../../games/bgg.js';
import { parseMoney, cleanName } from '../../reader/index.js';
import { choicesOf, targetInfo, issuesOfLine, shipShare, addExtra } from '../../review.js';
import { reading, onShop, pickOnPage, allocOf } from '../../editor.js';
import { targetWords, issueWords } from '../../words.js';

const money = text => parseMoney(text)?.amount ?? null;
const firstLine = t =>
    String(t ?? '')
        .split(/\n+/)[0]
        .trim();
const r2 = x => Math.round(Number(x || 0) * 100) / 100;
const localOf = it => Object.values(it.myNames || {})[0] || Object.values(it.names || {})[0] || '';

export class LineEditor extends Component {
    static sheets = ['../orders.css'];
    editor = prop();
    line = prop();
    index = prop(0);
    changingGame = false;

    get s() {
        return this.editor.s;
    }

    get cat() {
        return this.editor.s.cat;
    }

    get l() {
        return this.line;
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

    get isNew() {
        return this.l.keep && this.l.choice.startsWith('new:');
    }

    get rootCls() {
        return `le${this.l.keep ? '' : ' off'}`;
    }

    get nameValue() {
        return this.isNew ? this.l.newName : this.l.name;
    }

    get nameTitle() {
        return this.isNew ? this.labels.nameNewTitle : this.labels.nameTitle;
    }

    get nameGlyph() {
        return this.editor.picking === `name${this.index}` ? '…' : '⌖';
    }

    get onPage() {
        return this.isNew && this.l.newName !== this.l.name && this.l.name ? format(this.labels.onPage, { name: this.l.name }) : '';
    }

    /** Move to… (a saved order being edited): its other orders; the line moves when you save */
    get moveOpts() {
        const ed = this.editor;
        if (!this.editing || !ed.orderId || !ed.hooks.moveTargets || !/^(bgg|extra|bundle):/.test(this.l.choice)) return [];
        return [{ id: '', label: this.labels.moveTo }, { id: 'new', label: this.labels.moveNew }, ...ed.hooks.moveTargets()];
    }

    get moveValue() {
        return this.editor.moves.get(toRaw(this.l)) || '';
    }

    get movingNote() {
        const to = this.moveValue;
        if (!to) return '';
        const target = to === 'new' ? this.labels.moveNew : this.moveOpts.find(o => o.id === to)?.label || '';
        return format(this.labels.moving, { order: target });
    }

    get hasExtras() {
        return (this.l.extras || []).some(e => this.editing || String(e.text).trim());
    }

    get issues() {
        return issueWords(issuesOfLine(this.l, this.s.lines), this.labels);
    }

    get issuesText() {
        return this.issues ? format(this.labels.toFix, { what: this.issues }) : '';
    }

    get choices() {
        const L = this.labels;
        return choicesOf(this.cat, this.l).map((c, i) => {
            if (c.group !== undefined) return { key: `g${i}`, value: '', label: format(L.groupOf, { game: c.group || L.theGame }), off: true };
            if (c.kind) return { key: c.value, value: c.value, label: L[`opt_${c.kind.replace(':', '_')}`], off: false };
            const info = targetInfo(this.cat, { keep: true, choice: c.value });
            const local = localOf(c.item.it);
            return { key: c.value, value: c.value, label: targetWords({ ...info, name: local && local !== info.name ? `${info.name} · ${local}` : info.name }, L), off: false };
        });
    }

    get saved() {
        const info = targetInfo(this.cat, this.l);
        if (info.skip || info.missing || info.fresh) return { text: targetWords(info, this.labels), link: false };
        const type = this.labels[`type_${info.type}`] || info.type;
        return { text: info.name, kind: info.game ? format(this.labels.typeOfGame, { type, game: info.game }) : type, link: !!this.editor.hooks.showItem };
    }

    /** "choose from your collection…": your games, expansions and upgrades, in any language */
    get findItem() {
        const pool = [
            ...this.cat.items.map(it => ({ kind: 'bgg', id: it.id, name: it.name, names: { ...(it.names || {}), ...(it.myNames || {}) }, type: it.type })),
            ...this.cat.extras.map(x => ({ kind: 'extra', id: x.id, name: x.name, names: x.names || {}, type: x.kind })),
        ];
        return q => search(pool, q, { limit: 8 });
    }

    get itemLabel() {
        return m => targetWords(targetInfo(this.cat, { keep: true, choice: `${m.kind}:${m.id}` }), this.labels);
    }

    get twin() {
        const l = this.l;
        if (!l.keep || !/^(bgg|extra):/.test(l.choice)) return '';
        const i = this.s.lines.findIndex(x => x !== l && x.keep && x.choice === l.choice);
        return i >= 0 ? format(this.labels.twin, { n: i + 1, name: this.s.lines[i].name }) : '';
    }

    get had() {
        const l = this.l;
        if (!this.editing || !l.keep || l.fromOrder) return null;
        const p = this.cat.existingPaid(this.cat.targetOf(l));
        if (p?.price == null) return null;
        return format(p.date ? this.labels.replace : this.labels.replaceNoDate, { price: formatMoney(p.price, p.currency), date: p.date || '' });
    }

    get showGame() {
        return this.isNew && this.l.choice !== 'new:universal';
    }

    get game() {
        return this.l.baseId ? this.cat.byId.get(this.l.baseId) || null : null;
    }

    get gameLocal() {
        const g = this.game;
        const local = g ? localOf(g) : '';
        return local && local !== g.name ? local : '';
    }

    get searchingGame() {
        return this.editing && (this.changingGame || !this.game);
    }

    get findGame() {
        return q => search(this.cat.games, q, { limit: 8 });
    }

    get gameSub() {
        return g => {
            const local = localOf(g);
            return local && local !== g.name ? local : '';
        };
    }

    get showContents() {
        return this.l.keep && this.l.choice === 'new:bundle' && !!this.l.baseId;
    }

    get rate() {
        return this.s.taxRate;
    }

    get unitText() {
        const l = this.l;
        return l.unpriced && !Number(l.price) ? this.labels.noPrice : formatMoney(r2(Number(l.price) + Number(l.tax || 0)), this.s.o.currency);
    }

    get unitCls() {
        return this.l.unpriced && !Number(this.l.price) ? 'rv warn' : 'rv';
    }

    get alloc() {
        return allocOf(this.editor, this.l);
    }

    get lineTotal() {
        const a = this.alloc;
        if (!a || (this.l.unpriced && !Number(this.l.price))) return '–';
        return formatMoney(a.price - a.discount, this.s.o.currency);
    }

    /** how the line total is made: "2 × €20.00 − €1.20 order discount" (nothing when it's just the price) */
    get lineHow() {
        const a = this.alloc;
        if (!a) return '';
        const cur = this.s.o.currency;
        return [
            a.qty > 1 ? format(this.labels.qtyTimes, { qty: a.qty, unit: formatMoney(a.unit, cur) }) : '',
            a.discount ? format(this.labels.lessDiscount, { amount: formatMoney(a.discount, cur) }) : '',
        ]
            .filter(Boolean)
            .join(' ');
    }

    get share() {
        const t = this.editor.totals;
        const v = shipShare(t);
        if (!v || !this.l.keep) return null;
        const cur = this.s.o.currency;
        return { how: format(this.labels.shareHow, { ship: formatMoney(t.ship, cur), n: t.kept }), amount: formatMoney(v, cur) };
    }

    get taxValue() {
        return Number(this.l.tax) ? this.l.tax : '';
    }

    get priceGlyph() {
        return this.editor.picking === `price${this.index}` ? '…' : '⌖';
    }

    get taxGlyph() {
        return this.editor.picking === `tax${this.index}` ? '…' : '⌖';
    }

    setKeep(e) {
        const l = this.l;
        l.keep = e.currentTarget.checked;
        l.userSkipped = !l.keep; // your choice (teaching counts it)
        l.choice = l.keep && l.choice === 'skip' ? 'new:upgrade' : l.keep ? l.choice : 'skip';
    }

    setName(e) {
        if (this.isNew) this.l.newName = e.currentTarget.value;
        else this.l.name = e.currentTarget.value;
    }

    /** a page name changed: match it again (a new item's own name doesn't) */
    rematch() {
        if (!this.isNew) this.l.match = this.cat.match(this.l.name);
    }

    async pickName() {
        const p = await pickOnPage(this.editor, `name${this.index}`, t => firstLine(t) || null);
        if (!p) return;
        if (this.isNew) this.l.newName = cleanName(p.value);
        else {
            this.l.name = p.value;
            this.rematch();
        }
    }

    setMove(e) {
        const v = e.currentTarget.value;
        if (v) this.editor.moves.set(toRaw(this.l), v);
        else this.editor.moves.delete(toRaw(this.l));
    }

    addVariant() {
        addExtra(this.l, this.cat.langs);
    }

    split() {
        this.s.splitLine(this.index);
        this.editor.open.add(toRaw(this.s.lines[this.index + 1]));
    }

    removeLine() {
        this.editor.open.delete(toRaw(this.l));
        this.s.removeLine(this.index);
    }

    setChoice(e) {
        const v = e.currentTarget.value;
        const l = this.l;
        if (v === 'search') {
            l.searching = true;
            return;
        }
        l.choice = v;
        l.keep = v !== 'skip';
        l.userSkipped = !l.keep;
        l.searching = false;
        if (v === 'new:bundle' && l.baseId) this.cat.contentsOf(l);
    }

    pickItem(e) {
        const m = e.detail;
        Object.assign(this.l, { picked: { kind: m.kind, id: m.id }, choice: `${m.kind}:${m.id}`, keep: true, userSkipped: false, searching: false });
    }

    cancelSearch() {
        this.l.searching = false;
    }

    setReplace(e) {
        this.l.replace = e.currentTarget.checked;
    }

    changeGame() {
        this.changingGame = true;
    }

    pickGame(e) {
        this.l.baseId = e.detail.id;
        this.l.contents = null;
        this.changingGame = false;
        if (this.l.choice === 'new:bundle') this.cat.contentsOf(this.l);
    }

    keepGame() {
        this.changingGame = false;
    }

    setQty(e) {
        this.l.qty = Number(e.currentTarget.value) || 1;
    }

    setPrice(e) {
        this.l.price = Number(e.currentTarget.value) || 0;
        this.taxFromRate();
    }

    async pickPrice() {
        const p = await pickOnPage(this.editor, `price${this.index}`, money);
        if (!p) return;
        this.l.price = p.value;
        this.taxFromRate();
    }

    setTaxRated(e) {
        this.l.taxRated = e.currentTarget.checked;
        this.taxFromRate();
    }

    setTax(e) {
        this.l.tax = Number(e.currentTarget.value) || 0;
    }

    async pickTax() {
        const p = await pickOnPage(this.editor, `tax${this.index}`, money);
        if (!p) return;
        this.l.taxRated = false;
        this.l.tax = p.value;
    }

    showItem() {
        this.editor.hooks.showItem?.(this.l.choice);
    }

    /** tax on top worked out from the price (the rate is in Settings › Currencies) while its box is ticked */
    taxFromRate() {
        if (this.l.taxRated) this.l.tax = Math.round(Number(this.l.price || 0) * this.rate) / 100;
    }
}
