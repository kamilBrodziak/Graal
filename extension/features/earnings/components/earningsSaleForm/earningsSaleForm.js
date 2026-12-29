// <g-earnings-sale-form sale-id={id} onclose={…}>: Record a sale… on Market › Sales. First what it's from: one of your
// offers still for sale (its own form then: <g-sell-sale-form>, the sale stays with the offer) or nothing with an offer –
// a game, expansion, accessory or insert of yours, one you had too, or anything you type. Then what went, a line each with
// how many (<g-sell-sale-parts>): the thing and, with a game, its expansions, upgrades, insert and sleeves; what it cost you is told from your orders. With `sale-id`
// it changes a sale recorded this way, under its row in the table. Fires `close` when done.
import { Component, prop, track, format } from '../../../../core/ui/component/component.js';
import { isoToday } from '../../../../app/state.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { offerName } from '../../../sell/offers.js';
import { openOffers, saleById, saveSale, costOf, costNote, partsOf, findThings, currency, currencies, money } from '../../earnings-data.js';
import { costShown, piecesLeft, thumbOf } from '../../../sell/sale-data.js';
import { partName } from '../../../sell/sale-materials.js';
import { isInsert } from '../../../sell/stock.js';
import { SALE_KINDS } from '../../book.js';

const amount = v => (String(v).trim() === '' ? null : Number(v));

export class EarningsSaleForm extends Component {
    static sheets = ['../earnings.css'];
    static uses = {
        'g-sell-sale-form': '../../../sell/components/sellSaleForm/sellSaleForm.js',
        'g-sell-sale-parts': '../../../sell/components/sellSaleParts/sellSaleParts.js',
    };
    saleId = prop(null);
    /** the offer sold from; "": without one */
    from = '';
    draft = track({});
    /** the sale as it was saved (`sale-id`), or null */
    old = null;
    /** the note is one line until it's clicked */
    noteOpen = false;

    get changing() {
        return !!this.saleId;
    }

    /** A card of its own on top of the page; under its row when it changes a sale. */
    get formCls() {
        return this.changing ? 'saleform inrow' : 'saleform card';
    }

    get offerList() {
        return openOffers().map(o => ({ id: o.id, name: `${offerName(o)} (${this.labels[`what_${o.type || 'game'}`]})` }));
    }

    get canPickOffer() {
        return !this.changing && this.offerList.length > 0;
    }

    get offer() {
        return this.from ? openOffers().find(o => o.id === this.from) || null : null;
    }

    get kinds() {
        return SALE_KINDS.filter(id => id !== 'insert' || features().myModels || this.draft.what === 'insert').map(id => ({ id, label: this.labels[`what_${id}`] }));
    }

    get findThing() {
        const what = this.draft.what;
        return q => (what === 'other' ? [] : findThings(q, what));
    }

    /** Beside each suggestion: an upgrade's or an insert's game, and whether it's one you had. */
    get thingMeta() {
        return x => {
            const game = x.model ? x.game : rs.bgg.items[x.baseId]?.name;
            const had = ['had', 'gone'].includes(x.how) && this.labels[`had_${x.how}`];
            return [game && { key: 'game', cls: 'small muted', label: game }, had && { key: 'had', cls: 'badge muted', label: had }].filter(Boolean);
        };
    }

    /** What the sale is of, a line each: the thing, then what can go with the game – yours now, and what this sale has. */
    get lines() {
        const { what, ref, name, count, parts = [] } = this.draft;
        if (!name) return [];
        const main = { thumb: thumbOf(ref), id: '', main: true, on: true, name, qty: count, max: ref && what !== 'insert' ? Math.max(1, count, this.most(ref)) : null };
        const mine = ref ? partsOf(what, ref) : [];
        const all = [...mine, ...parts.filter(x => partName(x) && !mine.some(m => m.id === x.id))];
        return [
            main,
            ...all.map(x => {
                const qty = parts.find(p => p.id === x.id)?.qty || 0;
                const on = parts.some(p => p.id === x.id);
                return { id: x.id, name: partName(x), thumb: thumbOf(x.id), on, qty: qty || (on ? 1 : 0), max: Math.max(1, qty, isInsert(x.id) ? count : this.most(x.id)), take: x.take };
            }),
        ];
    }

    get hasLines() {
        return this.lines.length > 0;
    }

    get currencyList() {
        return [...new Set([...currencies(), this.draft.currency])].map(id => ({ id }));
    }

    /** What it cost you, in words ("" with Orders & prices off or privacy on, and before something's picked). */
    get cost() {
        if (!costShown() || !this.draft.ref) return '';
        const v = this.paid;
        if (v === null) return this.labels.costUnknown;
        return `${format(this.labels.cost, { amount: money(v, this.draft.currency) })} ${costNote(this.draft)}`.trim();
    }

    /** What its orders say it cost; when they don't, what the sale was saved with. */
    get paid() {
        return costOf(this.draft) ?? (this.old?.ref === this.draft.ref ? (this.old?.paid ?? null) : null);
    }

    get noteCls() {
        return this.noteOpen ? 'note' : 'note closed';
    }

    get noteRows() {
        return this.noteOpen ? 4 : 1;
    }

    get cantSave() {
        const d = this.draft;
        return !d.name?.trim() || !d.at || d.amount === null || !(d.amount >= 0);
    }

    connectedCallback() {
        const old = saleById(this.saleId);
        this.old = old;
        this.draft = old
            ? { ...old, parts: (old.parts || []).map(x => ({ ...x })) }
            : { what: 'game', name: '', ref: '', at: isoToday(), count: 1, amount: null, currency: currency(), note: '', parts: [] };
    }

    setFrom(e) {
        this.from = e.currentTarget.value;
    }

    setWhat(e) {
        this.draft.what = e.currentTarget.value;
        this.unpick();
    }

    pickThing(e) {
        const { id, name, model } = e.detail;
        Object.assign(this.draft, { name, ref: model || id, count: 1 });
        this.draft.parts = partsOf(this.draft.what, id)
            .filter(x => x.on)
            .map(x => ({ id: x.id, name: x.name, qty: x.take }));
    }

    typeThing(e) {
        this.draft.name = String(e.detail || '').trim();
        this.unpick();
    }

    setQty(e) {
        const { id, qty } = e.detail;
        if (!id) {
            this.draft.count = qty;
            return;
        }
        // in the lines' order
        const hidden = (this.draft.parts || []).filter(x => !partName(x));
        this.draft.parts = this.lines
            .filter(l => l.id)
            .map(l => ({ id: l.id, name: l.name, qty: l.id === id ? qty : l.qty }))
            .filter(x => x.qty)
            .concat(hidden);
    }

    setDate(e) {
        this.draft.at = e.currentTarget.value;
    }

    openNote() {
        this.noteOpen = true;
    }

    setNote(e) {
        this.draft.note = e.currentTarget.value;
    }

    setAmount(e) {
        this.draft.amount = amount(e.currentTarget.value);
    }

    setCurrency(e) {
        this.draft.currency = e.currentTarget.value;
    }

    save() {
        if (this.cantSave) return;
        saveSale({ ...this.draft, paid: this.paid, parts: (this.draft.parts || []).map(({ id, name, qty }) => ({ id, name, qty: qty || 1 })) });
        this.done();
    }

    done() {
        this.dispatch('close');
    }

    unpick() {
        Object.assign(this.draft, { ref: '', count: 1, parts: [] });
    }

    /** How many of something can go: what's left, and what this sale took (it's yours again while you change it). */
    most(ref) {
        const o = this.old?.follows ? this.old : null;
        const own = !!rs.bgg.extras?.[ref];
        const took = !own || !o ? 0 : o.ref === ref ? o.count : o.parts?.find(x => x.id === ref)?.qty || 0;
        return (piecesLeft(ref) ?? 1) + took;
    }
}
