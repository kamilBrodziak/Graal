// <g-line-editor editor={ed} line={l} index={i}>: one line of the receipt, open – editing: keep it, its name (only
// while it's nothing of yours: a new item's own name, a new bundle's; the page's text shows under it), ⌖ (on a shop's
// page), Move to… (a saved order), ⑂ variant / name in a language, × remove; what it's wrong about; "Saves as" (one
// search: <g-item-picker>); its price (qty, unit, tax on top; its currency with mixed currencies), a bundle's items
// (<g-bundle-contents>), its line total with its shipping share. Reading: what it saves as (a link to it on the Games
// page), qty, unit price, line total and shipping share.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { formatMoney } from '../../../games/costs.js';
import { parseMoney, cleanName } from '../../reader/index.js';
import { isBundle, splitChoice } from '../../capture/catalog.js';
import { targetInfo, issuesOfLine, amountOf, chooseAs, shipShare, addExtra } from '../../review.js';
import { reading, onShop, pickOnPage, allocOf } from '../../editor.js';
import { targetWords, issueWords } from '../../words.js';

const money = text => parseMoney(text)?.amount ?? null;
const firstLine = t =>
    String(t ?? '')
        .split(/\n+/)[0]
        .trim();
const r2 = x => Math.round(Number(x || 0) * 100) / 100;

export class LineEditor extends Component {
    static sheets = ['../orders.css'];
    editor = prop();
    line = prop();
    index = prop(0);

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

    get bundle() {
        return isBundle(this.l);
    }

    /** the name is typed only while the line is nothing of yours yet (a new item, a new bundle, one to choose) */
    get showName() {
        return this.isNew || this.l.choice === 'search';
    }

    get namePlaceholder() {
        return this.l.choice === 'new:bundle' ? this.labels.bundlePlaceholder : this.labels.namePlaceholder;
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

    /** the shop's words for it, when the name field doesn't show them (capturing) */
    get onPage() {
        const l = this.l;
        if (!l.name || !this.canPick) return '';
        if (this.isNew ? l.newName === l.name : this.showName) return '';
        return format(this.labels.onPage, { name: l.name });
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
        return issueWords(issuesOfLine(this.l, this.s.lines, this.cat), this.labels);
    }

    get issuesText() {
        return this.issues ? format(this.labels.toFix, { what: this.issues }) : '';
    }

    /** a new bundle has no "Saves as" (it's the bundle); one of yours says which */
    get showSavesAs() {
        return this.l.choice !== 'new:bundle';
    }

    /** the game the search shows first: the line's own, its guessed one */
    get ctxGame() {
        const l = this.l;
        if (/^(bgg|extra|bundle):/.test(l.choice)) return this.cat.gameOf(...splitChoice(l.choice));
        return l.baseId || l.match?.baseGuess?.id || '';
    }

    get saved() {
        const info = targetInfo(this.cat, this.l);
        if (info.skip || info.choose || info.missing || info.fresh) return { text: targetWords(info, this.labels), link: false };
        const type = this.labels[`type_${info.type}`] || info.type;
        return { text: info.name, kind: info.game ? format(this.labels.typeOfGame, { type, game: info.game }) : type, link: !!this.editor.hooks.showItem };
    }

    /** what it may be ("TMB: 40 waves"), for you to pick */
    get hints() {
        return this.cat.hintsOf(this.l).map(h => ({ ...h, kind: this.labels[`type_${h.type}`] || h.type }));
    }

    /** "Split: Undertow + Unbreakable", when each part is something of yours */
    get splitText() {
        const parts = this.cat.partsOf(this.l);
        return parts ? format(this.labels.split, { parts: parts.join(' + ') }) : '';
    }

    get hasHints() {
        return this.editing && (this.hints.length > 0 || !!this.splitText);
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

    /** Bought once more in this order (not an order seen before: the item's price may be from it). */
    get canAgain() {
        return !!this.had && !this.l.known;
    }

    get mixed() {
        return this.s.mixed;
    }

    get lineCur() {
        return this.s.curOf(this.l);
    }

    get currencies() {
        return [...new Set([...(this.cat.index.currencies || []), this.s.o.currency, this.lineCur].filter(Boolean))];
    }

    get rate() {
        return this.s.taxRate;
    }

    get unitText() {
        const l = this.l;
        return l.unpriced && !Number(l.price) ? this.labels.noPrice : formatMoney(r2(Number(l.price) + Number(l.tax || 0)), this.lineCur);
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
        return formatMoney(amountOf(this.l), this.lineCur);
    }

    /** how the line total is made: "2 × €20.00 − €1.20 order discount" (nothing when it's just the price) */
    get lineHow() {
        const a = this.alloc;
        if (!a) return '';
        const cur = this.lineCur;
        return [
            a.qty > 1 ? format(this.labels.qtyTimes, { qty: a.qty, unit: formatMoney(a.unit, cur) }) : '',
            a.off ? format(this.labels.lessOwn, { amount: formatMoney(a.off, cur) }) : '',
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
        // unticked and ticked again: back to what it was
        if (!l.keep) l.skippedChoice = l.choice === 'skip' ? l.skippedChoice : l.choice;
        l.choice = l.keep ? (l.choice === 'skip' ? l.skippedChoice || 'search' : l.choice) : 'skip';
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

    takeHint(e, { h }) {
        chooseAs(this.cat, this.l, h.value);
        this.l.keep = true;
    }

    splitLine() {
        this.s.splitLine(this.index);
    }

    removeLine() {
        this.editor.open.delete(toRaw(this.l));
        this.s.removeLine(this.index);
    }

    setReplace(e) {
        this.l.replace = e.currentTarget.checked;
        if (this.l.replace) this.l.again = false;
    }

    setAgain(e) {
        this.l.again = e.currentTarget.checked;
        if (this.l.again) this.l.replace = false;
    }

    setCur(e) {
        this.l.cur = e.currentTarget.value;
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
