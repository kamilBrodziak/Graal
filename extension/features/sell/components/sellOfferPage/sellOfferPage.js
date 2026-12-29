// <g-sell-offer-page>: an offer's page (#/sell/<id>) – what it sells, its price and exchange, the photos (from a folder),
// where it's listed and its sales, beside the preview as each portal gets it. Record a sale… opens the form as a popup
// (while there's a copy left to sell). Every change is saved by itself;
// Delete asks first.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate, toast } from '../../../../core/ui/dom.js';
import { teachStatus } from '../../teaching.js';
import { sellTemplate } from '../../../../app/state.js';
import { sv, current, removeOffer, OFFER_TABS, portals, startFill } from '../../sell-data.js';
import { offerName } from '../../offers.js';
import { soldOut } from '../../stock.js';
import { pickOfferSection } from '../../offer-sections.js';

export class SellOfferPage extends Component {
    static sheets = ['../../../models/components/page.css'];
    asking = false;
    selling = false;

    get offer() {
        return current();
    }

    get missing() {
        return !this.offer;
    }

    get missingText() {
        return format(this.labels.notFound, { id: sv.id });
    }

    get heading() {
        return offerName(this.offer) || this.labels.noGame;
    }

    get facts() {
        const o = this.offer;
        return [
            this.labels[`type_${o.type}`],
            format(this.labels.created, { date: fmtDate(o.createdAt) }),
            o.updatedAt !== o.createdAt ? format(this.labels.changed, { date: fmtDate(o.updatedAt) }) : '',
        ].filter(Boolean);
    }

    get canSell() {
        return !soldOut(this.offer);
    }

    /** Which tab's form shows. */
    get on() {
        return Object.fromEntries(OFFER_TABS.map(id => [id, sv.otab === id]));
    }

    get template() {
        return sellTemplate('sell');
    }

    get removeText() {
        return format(this.labels.removeAsk, { game: this.heading });
    }

    /** The portals you sell on: taught ones to put the offer up on (where it's listed already says so). */
    get putItems() {
        return portals().map(p => {
            const taught = teachStatus(p).state !== 'none';
            const listed = this.offer.listings?.[p.id]?.url;
            return { key: p.id, name: p.name, sub: !taught ? this.labels.notTaught : listed ? this.labels.listedThere : '' };
        });
    }

    async putUp(e) {
        const portal = portals().find(p => p.id === e.detail);
        if (!portal) return;
        try {
            const r = await startFill(this.offer, portal);
            if (r !== 'opened') toast(format(this.labels[`put_${r}`], { portal: portal.name }), 'error');
        } catch (err) {
            toast(format(this.labels.put_failed, { error: err.message }), 'error');
        }
    }

    openSale() {
        this.selling = true;
    }

    closeSale() {
        this.selling = false;
    }

    /** A section clicked in the preview: up in the form. */
    pickSection(e) {
        pickOfferSection(e.detail, { scroll: true });
    }

    askRemove() {
        this.asking = true;
    }

    cancelAsk() {
        this.asking = false;
    }

    removeIt() {
        const id = sv.id;
        location.hash = '#/sell';
        removeOffer(id);
    }
}
