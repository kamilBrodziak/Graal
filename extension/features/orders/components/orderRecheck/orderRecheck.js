// <g-order-recheck>: the Orders page's Recheck tab – ↻ Recheck reads every saved order link again and lists what
// differs from what you saved: a row per order (the shop, what differs, Open / Retry / the page's price), filtered by
// result; beside it the results per shop (↻ only that shop) and what to do about orders that couldn't be read. The run
// and its fixes are ../../recheck-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { recheck, runRecheck, stopRecheck, usePagePrice, datesToFill, fillDates, problems, priceOff, hostOf } from '../../recheck-data.js';
import { shortDate } from '../../words.js';

const FILTERS = ['problems', 'unreadable', 'fine', 'all'];
const kindOf = r => (!r.readable ? 'unreadable' : problems(r) ? 'problems' : 'fine');

export class OrderRecheck extends Component {
    static sheets = ['../orders.css'];
    recheck = recheck;

    get results() {
        return this.recheck.results;
    }

    get hasResults() {
        return this.results.length > 0;
    }

    get runLabel() {
        return this.recheck.running ? format(this.labels.checking, { n: Math.min(this.recheck.done + 1, this.recheck.total), total: this.recheck.total }) : this.labels.runAll;
    }

    get progressStyle() {
        return `width: ${this.recheck.total ? Math.round((this.recheck.done / this.recheck.total) * 100) : 0}%`;
    }

    get ranText() {
        return this.recheck.ranAt ? format(this.labels.ranAt, { date: shortDate(this.recheck.ranAt.slice(0, 10)), time: this.recheck.ranAt.slice(11, 16) }) : '';
    }

    get denied() {
        return this.recheck.note === 'denied';
    }

    get filters() {
        return FILTERS.map(id => ({ id, label: this.labels[`f_${id}`], count: id === 'all' ? this.results.length : this.results.filter(r => kindOf(r) === id).length }));
    }

    get rows() {
        const L = this.labels;
        const list = this.recheck.filter === 'all' ? this.results : this.results.filter(r => kindOf(r) === this.recheck.filter);
        return list.map(r => ({
            url: r.url,
            r,
            host: hostOf(r.url),
            when: r.date ? shortDate(r.date) : '',
            markCls: `mark ${kindOf(r) === 'fine' ? 'ok' : kindOf(r) === 'unreadable' ? 'bad' : 'warn'}`,
            openTitle: r.reason?.kind === 'signin' ? L.signInTitle : '',
            lines: this.linesOf(r),
        }));
    }

    get empty() {
        return this.hasResults && !this.rows.length;
    }

    get shops() {
        const by = new Map();
        for (const r of this.results) {
            const h = hostOf(r.url);
            const e = by.get(h) || { fine: 0, problems: 0, unreadable: 0 };
            e[kindOf(r)]++;
            by.set(h, e);
        }
        return [...by].map(([host, e]) => ({
            host,
            title: format(this.labels.shopTitle, { fine: e.fine, problems: e.problems, unreadable: e.unreadable }),
            parts: [
                { key: 'fine', style: `flex: ${e.fine}; background: var(--color-success)` },
                { key: 'problems', style: `flex: ${e.problems}; background: var(--color-warning)` },
                { key: 'unreadable', style: `flex: ${e.unreadable}; background: var(--color-critical)` },
            ].filter(p => !p.style.startsWith('flex: 0;')),
        }));
    }

    get unreadable() {
        return this.results.filter(r => !r.readable);
    }

    get canRetryUnreadable() {
        return this.unreadable.length > 0 && !this.recheck.running;
    }

    get retryUnreadableLabel() {
        return format(this.labels.retryUnreadable, { n: this.unreadable.length });
    }

    get signInText() {
        const shops = [...new Set(this.unreadable.filter(r => r.reason?.kind === 'signin').map(r => hostOf(r.url)))];
        return shops.length ? format(this.labels.signIn, { shops: shops.join(', ') }) : '';
    }

    get dateCount() {
        return this.recheck.running ? 0 : datesToFill().length;
    }

    get fillDatesLabel() {
        return format(this.labels.fillDates, { n: this.dateCount });
    }

    runAll() {
        runRecheck();
    }

    stop() {
        stopRecheck();
    }

    pickFilter(e) {
        this.recheck.filter = e.detail;
    }

    usePrice(e, { r, l }) {
        usePagePrice(r.r, l.pair);
    }

    retryOne(e, { r }) {
        runRecheck([r.url]);
    }

    retryShop(e, { s }) {
        runRecheck(this.results.filter(r => hostOf(r.url) === s.host).map(r => r.url));
    }

    retryAllUnreadable() {
        runRecheck(this.unreadable.map(r => r.url));
    }

    fillAllDates() {
        fillDates();
    }

    /** What differs in one result, a line each; a price line carries its pair (the page's price can be saved). */
    linesOf(r) {
        const L = this.labels;
        const names = list => list.map(x => x.name).join('; ');
        const out = [];
        if (!r.readable) out.push({ key: 'why', cls: 'bad', text: r.reason?.text || L.notReadable });
        if (r.check && !r.check.ok) out.push({ key: 'total', cls: 'warn', text: format(L.totalOff, { counted: r.check.counted, total: r.check.total }) });
        r.pairs.forEach((p, i) => {
            if (priceOff(p)) out.push({ key: `p${i}`, cls: '', text: format(L.priceOff, { name: p.saved.name, saved: p.saved.price, page: p.gross }), pair: p });
        });
        if (r.newOnPage.length) out.push({ key: 'new', cls: '', text: format(L.newOnPage, { list: r.newOnPage.map(l => `${l.name} (${l.price})`).join('; ') }) });
        if (r.readable && r.notOnPage.length) out.push({ key: 'gone', cls: 'muted', text: format(L.notOnPage, { list: names(r.notOnPage) }) });
        if (r.missingDates.length) out.push({ key: 'dates', cls: '', text: format(L.noDate, { list: names(r.missingDates), date: r.date }) });
        if (!out.length) out.push({ key: 'fine', cls: 'muted', text: L.allFine });
        return out;
    }
}
