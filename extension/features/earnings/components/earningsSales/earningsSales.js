// <g-earnings-sales>: Market › Sales – what your sales brought, what the things cost you and the gain or loss: figures,
// per kind and over time, and a table of every sale (a copy your offers sold links to its offer; one recorded here can be
// changed – the form opens under its row – or removed). Record a sale… opens the form on top. What things cost shows with Orders & prices on.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { view, sales, money, currency, convert, showCost, ofYear, yearIn, timeBars, ratesFor, removeSale, saleFigures } from '../../earnings-data.js';
import { gainOf, yearsOf } from '../../book.js';
import { tally } from '../../../stats/tally.js';

export class EarningsSales extends Component {
    static sheets = ['../earnings.css'];
    static uses = { 'g-market-head': '../../../sell/components/marketHead/marketHead.js' };
    view = view;
    /** the form on top is open, for a new sale */
    adding = false;
    /** the sale changed under its row, and the one asked about before it's removed (ids; null: none) */
    editing = null;
    asking = null;

    get all() {
        return sales();
    }

    get shown() {
        return ofYear(this.all);
    }

    get years() {
        return yearsOf(this.all);
    }

    get year() {
        return yearIn(this.all);
    }

    get none() {
        return !this.all.length;
    }

    get cost() {
        return showCost();
    }

    get tiles() {
        const t = saleFigures(this.shown);
        const L = this.labels;
        const tiles = [
            { id: 'count', k: L.st_count, v: String(t.count) },
            { id: 'sold', k: L.st_sold, v: money(t.sold) },
        ];
        if (!this.cost) return tiles;
        return [
            ...tiles,
            { id: 'paid', k: L.st_paid, v: money(t.paid) },
            { id: 'gain', k: t.gain < 0 ? L.st_lost : L.st_gained, v: money(Math.abs(t.gain)), s: t.unknown ? format(L.unknownCost, { n: t.unknown }) : '' },
        ];
    }

    /** The table's columns: what opens under a row spans them. */
    get cols() {
        return this.cost ? 7 : 5;
    }

    get tileCols() {
        return this.cost ? 4 : 2;
    }

    get kinds() {
        return tally(
            this.shown,
            r => r.what,
            r => this.inMain(r, r.amount)
        ).map(r => ({ key: r.key, name: this.labels[`what_${r.key}`], sub: String(r.count), value: r.value, text: money(r.value) }));
    }

    get time() {
        return timeBars(this.shown, r => this.inMain(r, r.amount));
    }

    get rows() {
        return this.shown.map(r => {
            const gain = gainOf(r);
            const editing = !r.offer && r.id === this.editing;
            const asking = !r.offer && r.id === this.asking;
            return {
                key: r.key,
                id: r.id,
                own: !r.offer,
                editing,
                asking,
                cls: editing || asking ? 'salerow open' : 'salerow',
                ask: asking ? format(this.labels.removeAsk, { name: r.name }) : '',
                href: r.offer ? `#/sell/${r.offer}` : '',
                date: r.at ? fmtDate(r.at) : '–',
                name: r.count > 1 ? `${r.name} × ${r.count}` : r.name,
                parts: this.partsText(r),
                note: r.note,
                what: this.labels[`what_${r.what}`],
                amount: r.amount === null ? '–' : money(r.amount, r.currency),
                paid: r.paid === null ? '–' : money(r.paid, r.currency),
                gain: gain === null ? '–' : money(gain, r.currency, true),
                gainCls: gain === null || !gain ? 'num' : gain > 0 ? 'num gain' : 'num loss',
            };
        });
    }

    connectedCallback() {
        ratesFor(this.all);
    }

    add() {
        this.closeForm();
        this.adding = true;
    }

    change(e, { r }) {
        this.closeForm();
        this.editing = r.id;
    }

    closeForm() {
        this.adding = false;
        this.editing = null;
        this.asking = null;
    }

    askRemove(e, { r }) {
        this.asking = r.id;
    }

    cancelAsk() {
        this.asking = null;
    }

    takeOut(e, { r }) {
        this.asking = null;
        removeSale(r.id);
    }

    /** "with: …" and "kept: …", or "". */
    partsText(r) {
        const L = this.labels;
        return [r.parts.length && format(L.withParts, { names: r.parts.join(', ') }), r.kept.length && format(L.keptParts, { names: r.kept.join(', ') })].filter(Boolean).join(' · ');
    }

    inMain(r, amount) {
        return convert(amount ?? 0, r.currency, currency(), r.at);
    }
}
