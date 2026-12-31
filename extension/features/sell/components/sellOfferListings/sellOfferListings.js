// <g-sell-offer-listings offer={offer}>: where the offer is up, on one line – each portal you sell on, a link to the
// listing there and since when, or not listed; ✎ has the listing's address (the list post links it; a fill records it by
// itself) – and under it the sales recorded, a line each; Correct opens one: when, for how much, what it cost you, what
// went with it – or remove it, which puts the copy back for sale.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { priv } from '../../../../app/reactive-state.js';
import { formatMoney } from '../../../games/costs.js';
import { changed, portals, moneyText } from '../../sell-data.js';
import { saleLines, countsOf, saleCost, correctSale, removeSale, costShown } from '../../sale-data.js';
import { copiesLeft, salesOf } from '../../stock.js';

const today = () => new Date().toISOString().slice(0, 10);

export class SellOfferListings extends Component {
    static sheets = ['../../../models/components/model.css'];
    offer = prop(null);
    /** the sale corrected */
    correcting = '';

    get rows() {
        const own = this.offer.listings || {};
        return portals().map(p => {
            const l = own[p.id];
            return {
                id: p.id,
                name: p.name,
                url: l?.url || '',
                state: !l?.url ? this.labels.notListed : l.at ? format(this.labels.since, { date: fmtDate(l.at) }) : this.labels.listed,
                cls: l?.url ? 'site on' : 'site',
            };
        });
    }

    get currency() {
        return this.offer.price?.currency || '';
    }

    get sales() {
        return salesOf(this.offer).map(s => {
            // the one thing the offer sells: a line only when there's a number to correct
            const lines = saleLines(this.offer, countsOf(this.offer, s), { sale: s }).filter(l => !l.main || l.max > 1);
            const cost = costShown() ? saleCost(this.offer, s) : null;
            const open = this.correcting === s.id;
            return {
                s,
                lines,
                hasLines: lines.length > 0,
                open,
                text: format(s.amount === null || s.amount === undefined ? this.labels.soldNoPrice : this.labels.soldFor, { date: fmtDate(s.at) || '–', price: moneyText(s.amount, this.currency) }),
                openLabel: open ? this.labels.done : this.labels.correct,
                cost: cost === null ? '' : priv(formatMoney(cost, this.currency)),
            };
        });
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

    flipSale(e, { r }) {
        this.correcting = r.open ? '' : r.s.id;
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
