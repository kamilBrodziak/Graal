// <g-paid-cell what="price|date|order">: what an item (or bundle) was paid, read-only – prices, dates and links belong to
// orders, edited on the Orders page. price: the amount (its full price crossed out before it, when it was discounted) and, in another currency, the amount in the page's; without a
// price "+ add to an order…" (a new order with it). date: when it was bought. order: its order and the shop's page.
// While privacy is on (Settings › Features) the amounts and the links are hidden.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { priced, effectivePrice } from '../../costs.js';
import { features } from '../../../../app/reactive-state.js';
import { MASK } from '../../../../app/features.js';
import { tabOf, niceDate } from '../../view.js';
import { raw, orderKind, converted, money } from '../../games-data.js';

export class PaidCell extends Component {
    static sheets = ['../games.css'];
    item = prop();
    what = prop();

    get paid() {
        return this.item.paid;
    }

    get is() {
        return { [this.what]: true };
    }

    get isPriced() {
        return priced(this.paid);
    }

    /** "+ add to an order…" where prices can be edited. */
    get addHref() {
        return !this.isPriced && tabOf().edit ? `#/orders?add=${encodeURIComponent(`${orderKind(this.item)}:${this.item.id}`)}` : '';
    }

    get amount() {
        const p = this.paid;
        return this.isPriced ? money(effectivePrice(p).total, (p.currency || 'PLN').toUpperCase()) : '';
    }

    /** Its full price, when its own discount or its share of the order's is off it. */
    get full() {
        const e = effectivePrice(this.paid);
        return this.isPriced && e.discount && !this.concealed ? money(e.price, (this.paid.currency || 'PLN').toUpperCase()) : '';
    }

    get conv() {
        const c = converted(this.item);
        if (!c) return null;
        const note = c.exact ? (c.rateDate ? format(this.labels.nbpRateOf, { date: c.rateDate }) : this.labels.nbpRateToday) : this.labels.settingsRate;
        return { amount: c.amount, note };
    }

    get date() {
        return this.paid?.date ? niceDate(this.paid.date) : '';
    }

    /** Privacy: the order and the shop's page aren't linked. */
    get concealed() {
        return features().privacy;
    }

    /** It has an order or a shop's page (hidden: shown as the mask). */
    get linked() {
        return !!(this.order || this.paid?.url);
    }

    get mask() {
        return MASK;
    }

    get order() {
        const p = this.paid;
        const o = p?.orderId && raw().orders?.[p.orderId];
        return o ? { href: `#/orders?open=${encodeURIComponent(o.id)}`, name: o.name || o.shop || this.labels.order } : null;
    }
}
