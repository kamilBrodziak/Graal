// <g-sell-offer-options offer={offer}>: what an offer rarely changes, on one line – how many copies, sold as a set or
// apart, exchange – and Change, which opens it: copies (or as many as asked for: you can get or make more), made to order
// and in how many days, only as a set, all in, what the items cost one by one, whether you'd swap and for what.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { changed, moneyText } from '../../sell-data.js';
import { EXCHANGE_MODES } from '../../template/defaults.js';
import { copiesOf, copiesLeft, salesOf } from '../../stock.js';

export class SellOfferOptions extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    offer = prop(null);
    open = false;

    get openLabel() {
        return this.open ? this.labels.done : this.labels.change;
    }

    get price() {
        return this.offer.price || {};
    }

    get unlimited() {
        return copiesOf(this.offer) === null;
    }

    get copies() {
        return copiesOf(this.offer) ?? '';
    }

    get toOrder() {
        return !!this.offer.toOrder;
    }

    get days() {
        return this.offer.days ?? '';
    }

    get several() {
        return (this.offer.items || []).length + (this.offer.inserts || []).length > 1;
    }

    get summary() {
        const o = this.offer;
        const days = Number(o.days) > 0 ? format(this.labels.inDays, { n: Number(o.days) }) : '';
        return [
            this.unlimited ? this.labels.unlimited : format(this.labels.nCopies, { n: this.copies }),
            this.toOrder ? [this.labels.toOrder, days].filter(Boolean).join(', ') : '',
            this.several ? (o.setOnly ? this.labels.asSet : this.labels.apart) : '',
            o.allIn ? this.labels.allIn : '',
            this.price.sum ? format(this.labels.sumIs, { price: moneyText(this.price.sum, this.price.currency) }) : '',
            this.labels[`exchange_${o.exchange || 'no'}`],
        ]
            .filter(Boolean)
            .join(' · ');
    }

    /** "2 sold – 1 left", "2 sold" (unlimited), or "" before any sale. */
    get stockNote() {
        const sold = salesOf(this.offer).length;
        if (!sold) return '';
        const left = copiesLeft(this.offer);
        return left === null ? format(this.labels.soldSoFar, { n: sold }) : format(this.labels.soldLeft, { n: sold, left });
    }

    get modes() {
        return Object.keys(EXCHANGE_MODES).map(id => ({ id, label: this.labels[`exchange_${id}`] }));
    }

    get wants() {
        return (this.offer.exchange || 'no') !== 'no';
    }

    flip() {
        this.open = !this.open;
    }

    setCopies(e) {
        const n = Math.floor(Number(e.target.value));
        if (n >= 1) this.offer.copies = n;
        changed(this.offer);
    }

    setUnlimited(e) {
        this.offer.copies = e.detail ? null : Math.max(1, salesOf(this.offer).length);
        changed(this.offer);
    }

    setToOrder(e) {
        this.offer.toOrder = e.detail;
        changed(this.offer);
    }

    setDays(e) {
        const n = Number(e.target.value);
        this.offer.days = e.target.value === '' || !(n > 0) ? null : n;
        changed(this.offer);
    }

    setSetOnly(e) {
        this.offer.setOnly = e.detail;
        changed(this.offer);
    }

    setAllIn(e) {
        this.offer.allIn = e.detail;
        changed(this.offer);
    }

    setSum(e) {
        (this.offer.price ||= {}).sum = e.target.value === '' ? null : Number(e.target.value);
        changed(this.offer);
    }

    pickExchange(e) {
        this.offer.exchange = e.target.value;
        changed(this.offer);
    }

    setWanted(e) {
        this.offer.wanted = e.target.value;
        changed(this.offer);
    }
}
