// <g-receipt-totals editor={ed}>: the receipt's foot – products, the order's discount, shipping (+ tax on shipping;
// with mixed currencies the discount's and the shipping's own currency, the totals converted at your rates),
// products + shipping, the total paid (typed in the app, picked with ⌖ on a shop's page), and the check: a stamp
// ("✓ Matches" / "Off by …") with what would make it match beside it (tax on shipping, the difference as a discount,
// a line with no price).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { formatMoney } from '../../../games/costs.js';
import { parseMoney } from '../../reader/index.js';
import { applyFix } from '../../review.js';
import { reading, onShop, pickOnPage, isOpen, toggleLine } from '../../editor.js';

const money = text => parseMoney(text)?.amount ?? null;
const num = v => (v === '' || v == null ? null : Number(v));

export class ReceiptTotals extends Component {
    static sheets = ['../orders.css'];
    editor = prop();

    get s() {
        return this.editor.s;
    }

    get t() {
        return this.editor.totals;
    }

    get cur() {
        return this.s.o.currency;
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

    get typesTotal() {
        return this.editing && this.editor.where === 'app';
    }

    get mixed() {
        return this.s.mixed;
    }

    get currencies() {
        return [...new Set([...(this.s.cat.index.currencies || []), this.cur, this.discCur, this.shipCur].filter(Boolean))];
    }

    get discCur() {
        return this.s.discCurrency();
    }

    get shipCur() {
        return this.s.shipCurrency();
    }

    /** the discount in the order's currency (what the products' sum is less) */
    get disc() {
        return this.s.inOrder(this.s.discGross(), this.discCur);
    }

    get convNote() {
        return this.t.converted ? format(this.labels.converted, { cur: this.cur }) : '';
    }

    get productsLine() {
        return format(this.labels.linesOf, { kept: this.t.kept, n: this.s.lines.length });
    }

    get products() {
        return formatMoney(this.t.sumKept + this.disc, this.cur);
    }

    get showDiscount() {
        return this.editing || this.disc > 0;
    }

    get discountText() {
        return `−${formatMoney(this.s.discGross(), this.discCur)}`;
    }

    get taxLabel() {
        return this.s.exactShipTax() != null ? this.labels.taxFromPage : format(this.labels.taxRate, { rate: this.s.taxRate });
    }

    get shipText() {
        return formatMoney(this.s.shipGross(), this.shipCur);
    }

    /** the shipping with its tax, next to the typed (net) amount */
    get shipGrossNote() {
        return this.s.o.shipTax && Number(this.s.o.shipping) ? `${this.shipText} =` : '';
    }

    get counted() {
        return formatMoney(this.t.counted, this.cur);
    }

    get totalLabel() {
        return this.t.lessSkipped ? this.labels.totalLessSkipped : this.labels.total;
    }

    get totalText() {
        return this.s.o.total != null ? formatMoney(this.s.o.total, this.cur) : this.isReading ? '–' : this.labels.notFound;
    }

    get totalGlyph() {
        return this.editor.picking === 'total' ? '…' : '⌖';
    }

    get shipGlyph() {
        return this.editor.picking === 'shipping' ? '…' : '⌖';
    }

    get discGlyph() {
        return this.editor.picking === 'discount' ? '…' : '⌖';
    }

    get stamp() {
        const t = this.t;
        const L = this.labels;
        if (t.expected == null) return this.isReading ? null : { cls: 'stamp none', text: L.noTotal };
        if (t.ok) return { cls: 'stamp ok', text: L.matches };
        const diff = Math.round((t.counted - t.expected) * 100) / 100;
        return { cls: 'stamp bad', text: format(L.offBy, { diff: `${diff > 0 ? '+' : ''}${formatMoney(diff, this.cur)}` }) };
    }

    get fixes() {
        if (this.isReading) return [];
        const L = this.labels;
        return this.editor.fixes.map((f, i) => ({
            key: `${f.kind}${i}`,
            f,
            text:
                f.kind === 'shipTax'
                    ? format(L.fixShipTax, { tax: this.taxLabel })
                    : f.kind === 'discount'
                      ? format(L.fixDiscount, { amount: formatMoney(f.amount, this.cur) })
                      : format(L.fixNoPrice, { n: f.line + 1 }),
            btn: f.kind === 'shipTax' ? L.tickIt : f.kind === 'discount' ? L.doIt : L.showIt,
        }));
    }

    get hasCheck() {
        return !!this.stamp || this.fixes.length > 0;
    }

    setDiscCur(e) {
        this.s.o.discCur = e.currentTarget.value;
    }

    setDiscount(e) {
        this.s.o.discount = num(e.currentTarget.value) ?? 0;
    }

    async pickDiscount() {
        const p = await pickOnPage(this.editor, 'discount', money);
        if (!p) return;
        this.s.o.discount = p.value;
        this.editor.hooks.picked?.('discount', p.text);
    }

    setShipTax(e) {
        this.s.o.shipTax = e.currentTarget.checked;
    }

    setShipCur(e) {
        this.s.o.shipCur = e.currentTarget.value;
    }

    setShipping(e) {
        this.s.o.shipping = num(e.currentTarget.value);
    }

    async pickShipping() {
        const p = await pickOnPage(this.editor, 'shipping', money);
        if (!p) return;
        this.s.o.shipping = p.value;
        this.editor.hooks.picked?.('shipping', p.text);
    }

    setTotal(e) {
        this.s.o.total = num(e.currentTarget.value);
    }

    async pickTotal() {
        const p = await pickOnPage(this.editor, 'total', money);
        if (!p) return;
        this.s.o.total = p.value;
        this.editor.hooks.picked?.('total', p.text);
    }

    useFix(e, { x }) {
        if (x.f.kind !== 'noPrice') return applyFix(this.s, x.f);
        const l = this.s.lines[x.f.line];
        if (l && !isOpen(this.editor, l)) toggleLine(this.editor, l);
    }
}
