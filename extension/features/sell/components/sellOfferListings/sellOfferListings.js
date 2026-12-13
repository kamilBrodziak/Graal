// <g-sell-offer-listings offer={offer}>: where the offer is up – the address of its listing on each portal you sell on
// (the list post links them) – and its sales: a copy sold each, when and for how much. Once every copy has sold the
// offer drops out of the list post (one copy: "Sold" is its one sale; unlimited: it never sells out).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { newId } from '../../../../core/id.js';
import { changed, portals, salePaid } from '../../sell-data.js';
import { copiesOf, copiesLeft, salesOf } from '../../stock.js';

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

    /** One copy: the "Sold" switch, as before copies. */
    get single() {
        return copiesOf(this.offer) === 1;
    }

    get sold() {
        return salesOf(this.offer).length > 0;
    }

    get sales() {
        return salesOf(this.offer);
    }

    get soldOut() {
        return copiesLeft(this.offer) === 0;
    }

    get salesHint() {
        const left = copiesLeft(this.offer);
        return left === null ? this.labels.salesHintUnlimited : format(this.labels.salesHint, { left });
    }

    setUrl(e, { r }) {
        const url = e.target.value.trim();
        const own = (this.offer.listings ||= {});
        if (!url) delete own[r.id];
        else own[r.id] = { at: own[r.id]?.at || today(), ...own[r.id], url };
        changed(this.offer);
    }

    setSold(e) {
        this.offer.sales = e.detail ? [this.newSale()] : [];
        changed(this.offer);
    }

    addSale() {
        (this.offer.sales ||= []).push(this.newSale());
        changed(this.offer);
    }

    setSaleAmount(e, { s }) {
        s.amount = e.target.value === '' ? null : Number(e.target.value);
        changed(this.offer);
    }

    setSaleAt(e, { s }) {
        s.at = e.target.value;
        changed(this.offer);
    }

    removeSale(e, { s }) {
        this.offer.sales = this.sales.filter(x => x !== s);
        changed(this.offer);
    }

    /** A copy sold today at the offer's price, with what it cost you (sell-data.js salePaid). */
    newSale() {
        return { id: newId('s'), at: today(), amount: this.offer.price?.amount ?? null, paid: salePaid(this.offer, this.single) };
    }
}
