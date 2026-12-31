// <g-order-row order={o}>: one order on the Orders page – its date, shop (link), items, products, shipping, paid
// (and what the shop says, when it doesn't add up), ⚠ problems, ✎ edit and × delete (both asking here, no dialog:
// <g-confirm-bar>). A <g-fold-card>: open, it's the order as a receipt (<g-order-receipt>): read, or editable in place
// after ✎; reading, "Merge into…" under it.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { formatMoney } from '../../../games/costs.js';
import { view, productsOf, paidOf, shippingOf, shopOf, problemsOf, namesOf, readerOf, startEdit, markFinished, deleteOrder, mergeOrders, otherOrders, orderLabel } from '../../orders-data.js';
import { shortDate } from '../../words.js';

export class OrderRow extends Component {
    static sheets = ['../orders.css'];
    order = prop();

    get o() {
        return this.order;
    }

    get isOpen() {
        return view.open.has(this.o.id);
    }

    /** open / editing on the card itself too (the e2e test and the page find an order being edited by them) */
    get stateCls() {
        return [this.isOpen ? 'open' : '', this.editing ? 'editing' : ''].filter(Boolean).join(' ');
    }

    get tone() {
        return this.editing ? 'accent' : '';
    }

    get editing() {
        return view.edit[this.o.id] || null;
    }

    get editor() {
        return this.editing || readerOf(this.o);
    }

    get arrow() {
        return this.isOpen ? '▾' : '▸';
    }

    get dateText() {
        return this.o.date ? shortDate(this.o.date) : this.labels.noDate;
    }

    get dateCls() {
        return this.o.date ? 'odate' : 'odate warn';
    }

    get shop() {
        return shopOf(this.o) || this.labels.order;
    }

    get summary() {
        const names = namesOf(this.o);
        return format(names.length === 1 ? this.labels.item : this.labels.items, { n: names.length, names: `${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}` });
    }

    get cur() {
        return (this.o.currency || 'PLN').toUpperCase();
    }

    get products() {
        return formatMoney(productsOf(this.o), this.cur);
    }

    get shipping() {
        return this.o.shippingUnset ? this.labels.notSet : formatMoney(shippingOf(this.o), this.cur);
    }

    get shippingCls() {
        return this.o.shippingUnset ? 'warn' : '';
    }

    get paid() {
        return formatMoney(paidOf(this.o), this.cur);
    }

    /** what the shop says you paid, when the products and shipping don't add up to it */
    get shopSays() {
        const t = this.o.total;
        return t != null && Math.abs(paidOf(this.o) - Number(t)) > 0.05 ? format(this.labels.shopSays, { amount: formatMoney(t, this.cur) }) : '';
    }

    get issues() {
        return problemsOf(this.o);
    }

    get issueTitle() {
        return this.issues.join('\n');
    }

    get issueRows() {
        return this.issues.map((t, k) => ({ key: k, text: t }));
    }

    get showIssues() {
        return this.isOpen && !this.editing && this.issues.length > 0;
    }

    get badge() {
        return this.issues.length ? `⚠ ${this.issues.length}` : '';
    }

    get openTitle() {
        return this.o.unfinishedNote || this.labels.notCompletedTitle;
    }

    get askingDelete() {
        return view.confirm?.kind === 'delete' && view.confirm.id === this.o.id;
    }

    get askingMerge() {
        return view.confirm?.kind === 'merge' && view.confirm.id === this.o.id;
    }

    get deleteText() {
        const n = (this.o.items || []).length;
        return format(shopOf(this.o) ? this.labels.deleteAsk : this.labels.deleteAskNoShop, { shop: shopOf(this.o), n });
    }

    get mergeText() {
        const to = otherOrders(this.o).find(x => x.id === view.confirm?.to);
        return to ? format(this.labels.mergeAsk, { order: orderLabel(to) }) : '';
    }

    get mergeOpts() {
        return [{ id: '', label: this.labels.mergeInto }, ...otherOrders(this.o).map(x => ({ id: x.id, label: orderLabel(x) }))];
    }

    get reading() {
        return this.isOpen && !this.editing;
    }

    toggle() {
        if (this.isOpen) view.open.delete(this.o.id);
        else view.open.add(this.o.id);
    }

    edit() {
        startEdit(this.o);
    }

    complete() {
        markFinished(this.o);
    }

    askDelete() {
        view.confirm = { kind: 'delete', id: this.o.id };
    }

    async confirmDelete() {
        view.confirm = null;
        await deleteOrder(this.o);
    }

    cancelAsk() {
        view.confirm = null;
    }

    askMerge(e) {
        const to = e.currentTarget.value;
        e.currentTarget.value = '';
        if (to) view.confirm = { kind: 'merge', id: this.o.id, to };
    }

    async confirmMerge() {
        const to = view.confirm?.to;
        view.confirm = null;
        await mergeOrders(this.o, to);
    }
}
