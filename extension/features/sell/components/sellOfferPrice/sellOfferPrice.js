// <g-sell-offer-price offer={offer}>: the offer's price – an amount in a currency (your first portal's to begin with; a
// portal showing another one gets it converted), negotiable – beside what you paid and the price suggested from it.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { changed, paidHint, currencies, suggestedPrice, moneyText } from '../../sell-data.js';
import { rs } from '../../../../app/reactive-state.js';

export class SellOfferPrice extends Component {
    static sheets = ['../../../models/components/model.css'];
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
        const p = paidHint(this.offer);
        // an insert's cost is the filament it takes
        return p ? format(this.offer.type === 'insert' ? this.labels.filament : this.labels.paid, { price: p }) : '';
    }

    get suggested() {
        return suggestedPrice(this.offer);
    }

    get suggestion() {
        const v = this.suggested;
        return v === null || v === this.price.amount ? '' : format(this.labels.suggested, { price: moneyText(v, this.price.currency) });
    }

    get suggestionHint() {
        return format(this.labels.suggestedHint, { share: Number(rs.settings.sellShare) || 60 });
    }

    setAmount(e) {
        (this.offer.price ||= {}).amount = e.target.value === '' ? null : Number(e.target.value);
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

    useSuggested() {
        (this.offer.price ||= {}).amount = this.suggested;
        changed(this.offer);
    }
}
