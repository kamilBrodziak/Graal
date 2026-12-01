// <g-paid-cell what="price|date|order">: what an item (or bundle) was paid, read-only – prices, dates and links belong to
// orders, edited on the Orders page. price: the amount and, in another currency, the amount in the page's; without a
// price "+ add to an order…" (a new order with it). date: when it was bought. order: its order and the shop's page.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { formatMoney, priced, effectivePrice } from '../../costs.js';
import { tabOf, niceDate } from '../../view.js';
import { raw, orderKind, converted } from '../../games-data.js';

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
        return this.isPriced ? formatMoney(effectivePrice(p).total, (p.currency || 'PLN').toUpperCase()) : '';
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

    get order() {
        const p = this.paid;
        const o = p?.orderId && raw().orders?.[p.orderId];
        return o ? { href: `#/orders?open=${encodeURIComponent(o.id)}`, name: o.name || o.shop || this.labels.order } : null;
    }
}
