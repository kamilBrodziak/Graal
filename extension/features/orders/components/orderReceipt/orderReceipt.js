// <g-order-receipt editor={ed}>: an order as a receipt – the shop on the left, its date (and currency, editing) or its
// date and link (reading) on the right; a row per line (how many, its name on the page, what it saves as, its
// amount; click it to open <g-line-editor> under it; drag one onto a bundle to put it in); "+ Add a line", "+ Add a
// bundle"; the totals and the check against what you paid
// (<g-receipt-totals>); editing, a save bar. The same on the Orders page (read, ✎ edit, a new order) and in the
// capture panel on a shop's page: the editor (features/orders/editor.js) says which.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { formatMoney } from '../../../games/costs.js';
import { parseDate } from '../../reader/index.js';
import { variantOf, isBundle } from '../../capture/catalog.js';
import { targetInfo, lineStatus, amountOf, offOf } from '../../review.js';
import { keyOf, isOpen, toggleLine, reading, onShop, pickOnPage, allocOf } from '../../editor.js';
import { shortDate, targetWords } from '../../words.js';

export class OrderReceipt extends Component {
    static sheets = ['../orders.css'];
    editor = prop();

    get s() {
        return this.editor.s;
    }

    get isReading() {
        return reading(this.editor);
    }

    get editing() {
        return !this.isReading;
    }

    get isApp() {
        return this.editor.where === 'app';
    }

    get canPick() {
        return onShop(this.editor);
    }

    get rootCls() {
        return `rcpt${this.isApp ? ' page' : ''}`;
    }

    get shopName() {
        const o = this.s.o;
        const host = (String(o.url || '').match(/^https?:\/\/(?:www\.)?([^/]+)/) || [])[1];
        return this.editor.shop || o.name || host || (this.editor.orderId ? this.labels.order : this.labels.newOrder);
    }

    /** on a shop's page the shop is in the panel's header: the date on the left, the currency on the right */
    get showShop() {
        return this.isApp;
    }

    get rightCls() {
        return this.showShop ? 'rh-r' : 'rh-r split';
    }

    get dateText() {
        return this.s.o.date ? shortDate(this.s.o.date) : this.labels.noDate;
    }

    get dateCls() {
        return this.s.o.date ? '' : 'warn';
    }

    get pickGlyph() {
        return this.editor.picking === 'date' ? '…' : '⌖';
    }

    get currencies() {
        return [...new Set([...(this.s.cat.index.currencies || []), this.s.o.currency].filter(Boolean))];
    }

    get linkFields() {
        return this.isApp && this.editing;
    }

    /** "04/11/25" could be March or October: the other date, until you pick one */
    get dateOr() {
        const { dateOr, order, o } = this.s;
        return this.editing && dateOr && o.date === order.date ? format(this.labels.dateOr, { date: shortDate(o.date), other: shortDate(dateOr) }) : '';
    }

    get note() {
        if (this.isApp || this.isReading) return '';
        const known = this.s.lines.filter(l => l.known).length;
        return [this.s.o.date ? '' : this.labels.noDateFound, known ? format(this.labels.savedBefore, { n: known }) : ''].filter(Boolean).join(' ');
    }

    get rows() {
        const L = this.labels;
        const lines = this.s.lines;
        return lines.map((l, i) => {
            const st = lineStatus(l, lines, this.s.cat);
            const bundle = isBundle(l);
            const open = isOpen(this.editor, l);
            allocOf(this.editor, l);
            const amount = amountOf(l);
            return {
                key: keyOf(l),
                i,
                l,
                open,
                cls: `row ${st}${open ? ' open' : ''}${bundle ? ' bundle' : ''}${bundle && this.editor.dragging >= 0 ? ' dropok' : ''}`,
                bundle,
                // a line (not a bundle) can be dragged onto a bundle
                drag: this.editing && !bundle ? 'true' : null,
                pillCls: `pill ${st}`,
                label: L[`st_${st}`],
                qty: Number(l.qty) || 1,
                name: l.removed ? L.removedItem : l.name || (bundle && l.newName) || L.unnamed,
                target: [targetWords(targetInfo(this.s.cat, l), L), variantOf(l)].filter(Boolean).join(' · '),
                // its full price, when something is off it
                full: offOf(l) ? formatMoney(l.alloc.price, this.s.curOf(l)) : '',
                amount: l.unpriced && !Number(l.price) ? '–' : amount === null ? '–' : formatMoney(amount, this.s.curOf(l)),
            };
        });
    }

    /** still to be paid or added: what you noted (reading) */
    get unfinishedText() {
        const o = this.s.o;
        return o.unfinished ? [this.labels.unfinished, o.unfinishedNote].filter(Boolean).join(': ') : '';
    }

    get noLines() {
        return !this.s.lines.length;
    }

    get emptyText() {
        return this.isApp ? this.labels.emptyApp : this.labels.emptyShop;
    }

    /** the save bar's check: a short form of the totals' stamp, in view while you scroll */
    get chip() {
        const t = this.editor.totals;
        const cur = this.s.o.currency;
        const L = this.labels;
        if (t.expected == null) return { cls: 'chipline none', text: L.chipNone };
        if (t.ok) return { cls: 'chipline ok', text: format(L.chipOk, { amount: formatMoney(t.counted, cur) }) };
        const diff = Math.round((t.counted - t.expected) * 100) / 100;
        return {
            cls: 'chipline bad',
            text: format(L.chipOff, { counted: formatMoney(t.counted, cur), expected: formatMoney(t.expected, cur), diff: `${diff > 0 ? '+' : ''}${formatMoney(diff, cur)}` }),
        };
    }

    /** the save's progress in words (the capture panel's: saved into the config folder, or queued for the app) */
    get statusText() {
        const st = this.editor.status;
        if (!st) return '';
        if (st.kind === 'error') return st.text;
        return format(this.labels[`status_${st.kind}`], { n: st.n, m: st.m });
    }

    get statusTitle() {
        const st = this.editor.status;
        return st?.why ? format(this.labels.notDirect, { why: st.why }) : '';
    }

    get saveOff() {
        return this.editor.busy || this.editor.saved || !this.editor.totals.kept;
    }

    get saveText() {
        return this.editor.saved ? this.labels.saved : format(this.labels.save, { n: this.editor.totals.kept });
    }

    toggle(e, { r }) {
        toggleLine(this.editor, r.l);
    }

    dragStart(e, { r }) {
        if (!r.drag) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(r.i));
        this.editor.dragging = r.i;
    }

    dragEnd() {
        this.editor.dragging = -1;
    }

    /** a bundle's row takes a dragged line too (not only the drop zone in its editor) */
    dragOver(e, { r }) {
        if (r.bundle && this.editor.dragging >= 0) e.preventDefault();
    }

    dropOn(e, { r }) {
        const from = this.editor.dragging;
        this.editor.dragging = -1;
        if (!r.bundle || from < 0) return;
        e.preventDefault();
        this.editor.open.delete(toRaw(this.s.lines[from]));
        this.s.moveIntoBundle(from, r.i);
    }

    setDate(e) {
        this.s.o.date = e.currentTarget.value;
    }

    async pickDate() {
        const p = await pickOnPage(this.editor, 'date', t => parseDate(t));
        if (!p) return;
        this.s.o.date = p.value;
        this.editor.hooks.picked?.('date', p.text);
    }

    setCurrency(e) {
        this.s.o.currency = e.currentTarget.value;
    }

    setMixed(e) {
        this.s.setMixed(e.currentTarget.checked);
    }

    setUrl(e) {
        this.s.o.url = e.currentTarget.value.trim();
    }

    setName(e) {
        this.s.o.name = e.currentTarget.value;
    }

    useOtherDate() {
        this.s.o.date = this.s.dateOr;
    }

    setUnfinished(e) {
        this.s.o.unfinished = e.currentTarget.checked;
    }

    setUnfinishedNote(e) {
        this.s.o.unfinishedNote = e.currentTarget.value;
    }

    async addLine() {
        await this.editor.hooks.addLine?.();
        const l = this.s.lines[this.s.lines.length - 1];
        if (l && !isOpen(this.editor, l)) toggleLine(this.editor, l);
    }

    addBundle() {
        this.s.addBundle();
        const l = this.s.lines[this.s.lines.length - 1];
        if (!isOpen(this.editor, l)) toggleLine(this.editor, l);
    }

    cancel() {
        this.editor.hooks.cancel?.();
    }

    save() {
        this.editor.hooks.save?.();
    }
}
