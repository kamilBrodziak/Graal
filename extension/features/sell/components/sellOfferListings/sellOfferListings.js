// <g-sell-offer-listings offer={offer}>: where the offer is up – the address of its listing on each portal you sell on
// (the list post links them) – and whether it sold: when and for how much. A sold offer drops out of the list post.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { changed, portals, paidAmount } from '../../sell-data.js';

const today = () => new Date().toISOString().slice(0, 10);

export class SellOfferListings extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    offer = prop(null);

    get rows() {
        const own = this.offer.listings || {};
        return portals().map(p => ({ id: p.id, name: p.name, url: own[p.id]?.url || '', since: own[p.id]?.at ? format(this.labels.since, { date: fmtDate(own[p.id].at) }) : '' }));
    }

    get currency() {
        return this.offer.price?.currency || '';
    }

    get sold() {
        return !!this.offer.sold;
    }

    setUrl(e, { r }) {
        const url = e.target.value.trim();
        const own = (this.offer.listings ||= {});
        if (!url) delete own[r.id];
        else own[r.id] = { at: own[r.id]?.at || today(), ...own[r.id], url };
        changed(this.offer);
    }

    setSold(e) {
        // what you paid is kept with the sale: the statistics stay as they were when you sold it
        this.offer.sold = e.detail ? { at: today(), amount: this.offer.price?.amount ?? null, paid: paidAmount(this.offer) } : null;
        changed(this.offer);
    }

    setSoldAmount(e) {
        this.offer.sold.amount = e.target.value === '' ? null : Number(e.target.value);
        changed(this.offer);
    }

    setSoldField(e) {
        this.offer.sold[e.target.name] = e.target.value;
        changed(this.offer);
    }
}
