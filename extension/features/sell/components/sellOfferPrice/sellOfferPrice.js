// <g-sell-offer-price offer={offer}>: the offer's price – an amount in a currency (your first portal's to begin
// with; a portal showing another one gets it converted), what the items would cost one by one, negotiable – beside
// what you paid; exchange (whether you'd swap, and for what) and your own notes (never shown on a portal).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { changed, paidHint, currencies } from '../../sell-data.js';
import { EXCHANGE_MODES } from '../../template/defaults.js';

export class SellOfferPrice extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    offer = prop(null);

    get price() {
        return this.offer.price || {};
    }

    get currencies() {
        const all = currencies();
        const cur = this.price.currency;
        return (cur && !all.includes(cur) ? [cur, ...all] : all).map(id => ({ id }));
    }

    get paid() {
        const p = paidHint(this.offer, currentLanguage());
        return p ? format(this.labels.paid, { price: p }) : '';
    }

    get modes() {
        return Object.keys(EXCHANGE_MODES).map(id => ({ id, label: this.labels[`exchange_${id}`] }));
    }

    get wants() {
        return this.offer.exchange !== 'no';
    }

    setAmount(e) {
        (this.offer.price ||= {})[e.target.name] = e.target.value === '' ? null : Number(e.target.value);
        changed(this.offer);
    }

    pickCurrency(e) {
        (this.offer.price ||= {}).currency = e.target.value;
        changed(this.offer);
    }

    setNegotiable(e) {
        (this.offer.price ||= {}).negotiable = e.detail;
        changed(this.offer);
    }

    pickExchange(e) {
        this.offer.exchange = e.target.value;
        changed(this.offer);
    }

    setField(e) {
        this.offer[e.target.name] = e.target.value;
        changed(this.offer);
    }
}
