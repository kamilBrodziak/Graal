// <g-sell-offer-page>: an offer's page (#/sell/<id>) – what it sells, its price and exchange, the photos (from a folder),
// where it's listed and whether it sold, beside the preview as each portal gets it. Every change is saved by itself;
// Delete asks first.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { latestSellTemplate } from '../../../../app/state.js';
import { sv, current, removeOffer, OFFER_TABS } from '../../sell-data.js';

export class SellOfferPage extends Component {
    static sheets = ['../../../models/components/page.css'];
    asking = false;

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
        return this.offer.game || this.labels.noGame;
    }

    get facts() {
        const o = this.offer;
        return [
            this.labels[`type_${o.type}`],
            format(this.labels.created, { date: fmtDate(o.createdAt) }),
            o.updatedAt !== o.createdAt ? format(this.labels.changed, { date: fmtDate(o.updatedAt) }) : '',
        ].filter(Boolean);
    }

    /** Which tab's form shows. */
    get on() {
        return Object.fromEntries(OFFER_TABS.map(id => [id, sv.otab === id]));
    }

    get template() {
        return latestSellTemplate('sell');
    }

    get removeText() {
        return format(this.labels.removeAsk, { game: this.heading });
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
