// <g-sell-offer-listings offer={offer}>: where the offer is up – the address of its listing on each portal you sell on
// (the list post links them) – and the sales recorded (Record a sale… is at the top of the page): each to correct – when,
// for how much, what it cost you, what went with it – or to remove, which puts the copy back for sale.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { priv } from '../../../../app/reactive-state.js';
import { formatMoney } from '../../../games/costs.js';
import { changed, portals } from '../../sell-data.js';
import { saleLines, countsOf, saleCost, correctSale, removeSale, costShown } from '../../sale-data.js';
import { copiesLeft, salesOf } from '../../stock.js';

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

    get sales() {
        return salesOf(this.offer).map(s => {
            // the one thing the offer sells: a line only when there's a number to correct
            const lines = saleLines(this.offer, countsOf(this.offer, s), { sale: s }).filter(l => !l.main || l.max > 1);
            const cost = costShown() ? saleCost(this.offer, s) : null;
            return { s, lines, hasLines: lines.length > 0, cost: cost === null ? '' : priv(formatMoney(cost, this.currency)) };
        });
    }

    get hasSales() {
        return salesOf(this.offer).length > 0;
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

    setSaleAmount(e, { r }) {
        correctSale(this.offer, r.s, { amount: e.target.value === '' ? null : Number(e.target.value) });
    }

    setWent(e, { r }) {
        correctSale(this.offer, r.s, { item: e.detail.id, qty: e.detail.qty });
    }

    setSaleAt(e, { r }) {
        correctSale(this.offer, r.s, { at: e.target.value });
    }

    removeSale(e, { r }) {
        removeSale(this.offer, r.s);
    }
}
