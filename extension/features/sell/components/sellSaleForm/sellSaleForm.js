// <g-sell-sale-form offer={offer} ondone={…} oncancel={…}>: records copies of an offer sold – what went, a line each with
// how many, when, the price, and (told, from your orders) what it cost you – and, when some would be left, whether that
// was all: the offer is sold out then. In the popup on an offer and on Market › Sales.
import { Component, format } from '../../../../core/ui/component/component.js';
import { isoToday } from '../../../../app/state.js';
import { priv } from '../../../../app/reactive-state.js';
import { formatMoney } from '../../../games/costs.js';
import { saleLines, firstWent, costBefore, noteBefore, sellCopies, costShown } from '../../sale-data.js';
import { copiesLeft } from '../../stock.js';

export class SellSaleForm extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    static api = ['offer'];
    _offer = null;
    count = 1;
    at = isoToday();
    price = null;
    /** how many of the offer's expansions and upgrades go with a copy: { <item>: n } (0: kept) */
    went = {};
    close = false;

    get offer() {
        return this._offer;
    }

    /** Another offer: its price, everything in it. */
    set offer(o) {
        this._offer = o;
        this.count = 1;
        this.close = false;
        this.price = o?.price?.amount ?? null;
        this.went = o ? firstWent(o) : {};
    }

    get currency() {
        return this._offer?.price?.currency || '';
    }

    get left() {
        return copiesLeft(this._offer);
    }

    get several() {
        return this.left !== 1;
    }

    get lines() {
        return this._offer ? saleLines(this._offer, this.went, { count: this.count }) : [];
    }

    get priceLabel() {
        return this.several ? this.labels.priceEach : this.labels.price;
    }

    /** What it cost you, in words ("" with Orders & prices off or privacy on). */
    get cost() {
        if (!costShown() || !this._offer) return '';
        const v = costBefore(this._offer, this.went, this.at);
        if (v === null) return this.labels.costUnknown;
        const text = format(this.several ? this.labels.costEach : this.labels.cost, { amount: priv(formatMoney(v, this.currency)) });
        return `${text} ${noteBefore(this._offer, this.went)}`.trim();
    }

    /** Copies would be left: selling can end here. */
    get canClose() {
        return this.left === null || this.left - this.count > 0;
    }

    get cantSave() {
        return !this.at || this.left === 0 || !(this.price === null || this.price >= 0);
    }

    setQty(e) {
        const { id, qty } = e.detail;
        if (id) this.went = { ...this.went, [id]: qty };
        else this.count = qty;
    }

    setAt(e) {
        this.at = e.currentTarget.value;
    }

    setPrice(e) {
        const v = e.currentTarget.value;
        this.price = v.trim() === '' ? null : Number(v);
    }

    setClose(e) {
        this.close = e.detail;
    }

    save() {
        if (this.cantSave) return;
        sellCopies(this._offer, { count: this.count, at: this.at, amount: this.price, close: this.close && this.canClose, counts: { ...this.went } });
        this.dispatch('done');
    }

    cancel() {
        this.dispatch('cancel');
    }
}
