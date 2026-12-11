// <g-sell-offer-rail offer={offer}>: the offer page's left column – its tabs (what it sells, price, description,
// photos, listings), each with what it holds so far (how many items, the price, where it's listed).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { sv, OFFER_TABS, moneyText, coverOf } from '../../sell-data.js';
import { offerState } from '../../offers.js';

export class SellOfferRail extends Component {
    static sheets = ['../../../models/components/model.css'];
    offer = prop(null);
    sv = sv;

    get cover() {
        return coverOf(this.offer);
    }

    get tabs() {
        const o = this.offer;
        const st = offerState(o);
        const counts = {
            contents: String((o.items || []).length + (o.inserts || []).length),
            price: moneyText(o.price?.amount, o.price?.currency, currentLanguage()),
            listings: st.sold ? this.labels.sold : st.listed ? String(st.listed) : '',
        };
        return OFFER_TABS.map(id => ({ id, label: this.labels[`tab_${id}`], count: counts[id] || '', warn: id === 'price' && !counts.price }));
    }

    get state() {
        const st = offerState(this.offer);
        return st.sold ? this.labels.stateSold : st.draft ? this.labels.stateDraft : format(this.labels.stateListed, { n: st.listed });
    }

    pickTab(e) {
        sv.otab = e.detail;
        const top = this.getBoundingClientRect().top + scrollY - 20;
        if (scrollY > top) scrollTo({ top: Math.max(0, top) });
    }
}
