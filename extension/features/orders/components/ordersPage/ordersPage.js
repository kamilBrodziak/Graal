// <g-orders-page>: the Orders page (#/orders) – the toolbar ("Totals in", + New order), the tabs (All orders /
// Problems), what the shown orders add up to (tiles), search with the filters that are on, the new order being typed
// (<g-order-new>), the column headers (sort; filter by date and shop) and a row per order (<g-order-row>); the
// Recheck tab is <g-order-recheck>. While privacy is on (Settings › Features) the page shows none of it, only the way to
// turn privacy off. What the components share is in ../../orders-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { state, saveSettings } from '../../../../app/state.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { formatMoney } from '../../../games/costs.js';
import { recheck, problems } from '../../recheck-data.js';
import { view, raw, filtered, shown, shopOf, paidOf, shippingOf, problemsOf, inCurrency, periods, periodRange, startNew, loadRates } from '../../orders-data.js';
import { shortDate } from '../../words.js';
import { ordersOf } from '../../data.js';

/** shades of the accent for the Top shop tile's bar (most spent first) */
const SHADES = [100, 70, 45, 28, 16];

export class OrdersPage extends Component {
    static sheets = ['../orders.css'];
    view = view;
    recheck = recheck;

    /** Privacy: your orders aren't shown. */
    get concealed() {
        return features().privacy;
    }

    get currencies() {
        return [...new Set([...(state.settings.currencies || []), view.currency].filter(Boolean))];
    }

    get all() {
        return filtered();
    }

    get problemCount() {
        return this.all.filter(o => (o.items || []).length && problemsOf(o).length).length;
    }

    get tabs() {
        const L = this.labels;
        const n = this.problemCount;
        return [
            { id: 'all', label: L.tab_all, count: this.all.length, title: L.tab_allTitle },
            { id: 'problems', label: L.tab_problems, count: n, warn: n > 0, title: L.tab_problemsTitle },
            { id: 'recheck', label: L.tab_recheck, count: this.recheckCount, warn: !!this.recheckCount, title: L.tab_recheckTitle },
        ];
    }

    /** results of ↻ Recheck that want a look (none before a run: no count) */
    get recheckCount() {
        const R = this.recheck.results;
        return R.length ? R.filter(problems).length : '';
    }

    get onRecheck() {
        return view.tab === 'recheck';
    }

    get rows() {
        return shown();
    }

    get tiles() {
        const L = this.labels;
        const list = this.rows;
        const cur = view.currency || 'PLN';
        const m = v => formatMoney(Math.round(v * 100) / 100, cur);
        const spent = list.reduce((a, o) => a + inCurrency(paidOf(o), o), 0);
        const ship = list.reduce((a, o) => a + inCurrency(shippingOf(o), o), 0);
        const items = list.reduce((a, o) => a + (o.items || []).length, 0);
        const big = list.reduce((b, o) => (!b || inCurrency(paidOf(o), o) > inCurrency(paidOf(b), b) ? o : b), null);
        const byShop = new Map();
        for (const o of list) {
            const k = shopOf(o) || L.noShop;
            const e = byShop.get(k) || { n: 0, v: 0 };
            e.n += 1;
            e.v += inCurrency(paidOf(o), o);
            byShop.set(k, e);
        }
        const shops = [...byShop].sort((a, b) => b[1].v - a[1].v);
        const top = shops[0];
        const total = shops.reduce((a, [, e]) => a + e.v, 0) || 1;
        return [
            { id: 'spent', k: L.spent, v: m(spent), s: format(L.spentSub, { orders: list.length, items }) },
            {
                id: 'shipping',
                k: L.shipping,
                v: m(ship),
                s: spent ? format(L.shippingSub, { pct: Math.round((ship / spent) * 100), avg: m(list.length ? ship / list.length : 0) }) : '–',
            },
            {
                id: 'biggest',
                k: L.biggest,
                v: big ? m(inCurrency(paidOf(big), big)) : '–',
                s: big ? `${shopOf(big) || L.noShop} · ${big.date ? shortDate(big.date) : L.noDate}` : '–',
            },
            {
                id: 'top',
                k: L.topShop,
                v: top ? top[0] : '–',
                s: top ? format(L.topShopSub, { amount: m(top[1].v), n: top[1].n, shops: byShop.size }) : '–',
                bar:
                    shops.length > 1
                        ? shops.slice(0, 5).map(([k, e], i) => ({ w: (e.v / total) * 100, color: `color-mix(in srgb, var(--accent) ${SHADES[i]}%, var(--soft))`, hint: `${k}: ${m(e.v)}` }))
                        : [],
            },
        ];
    }

    /** a note when some orders are in another currency than the totals */
    get convNote() {
        const others = [...new Set(this.rows.map(o => o.currency || 'PLN'))].filter(c => c !== (view.currency || 'PLN'));
        return others.length ? format(this.labels.converted, { currencies: others.join(', ') }) : '';
    }

    get chips() {
        const L = this.labels;
        const out = [];
        if (view.period !== 'all') out.push({ id: 'date', label: L.col_date, text: this.periodText });
        if (view.shops.length) out.push({ id: 'shop', label: L.col_shop, text: view.shops.join(', ') });
        return out;
    }

    get periodText() {
        const p = view.period;
        if (p === 'range') {
            const [a, b] = periodRange();
            return `${view.from ? shortDate(a) : '…'} – ${view.to ? shortDate(b) : '…'}`;
        }
        return this.periodWord(p);
    }

    get cols() {
        const L = this.labels;
        const counts = new Map();
        for (const o of ordersOf(raw())) counts.set(shopOf(o) || L.noShop, (counts.get(shopOf(o) || L.noShop) || 0) + 1);
        return [
            { id: '_tog' },
            {
                id: 'date',
                label: L.col_date,
                fn: true,
                fnOn: view.period !== 'all',
                fnTitle: L.filterDate,
                menuTitle: L.datesTitle,
                opts: periods().map(p => ({ value: p, label: this.periodWord(p), on: view.period === p })),
                range: view.period === 'range' ? { from: view.from, to: view.to } : null,
                menuNote: L.noDateNote,
                foot: true,
            },
            {
                id: 'shop',
                label: L.col_shop,
                fn: true,
                fnOn: view.shops.length > 0,
                fnTitle: L.filterShop,
                menuTitle: L.shopsTitle,
                multi: true,
                opts: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, n]) => ({ value: k, label: k, on: view.shops.includes(k), count: n })),
                foot: true,
            },
            { id: 'products', label: L.col_products, align: 'r' },
            { id: 'shipping', label: L.col_shipping, align: 'r' },
            { id: 'paid', label: L.col_paid, align: 'r' },
            { id: '_acts' },
        ];
    }

    get anyOpen() {
        return view.open.size > 0;
    }

    get empty() {
        return !this.rows.length;
    }

    get emptyText() {
        return ordersOf(raw()).length ? this.labels.noMatch : this.labels.noOrders;
    }

    constructor() {
        super();
        // in an order being edited: Ctrl+Enter saves it, Esc leaves it (not while a search shows its suggestions)
        this.listen(document, 'keydown', e => {
            const path = e.composedPath();
            const ed = path.find(n => n.localName === 'g-order-receipt')?.editor;
            if (!ed || ed.mode !== 'edit' || ed.busy) return;
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                ed.hooks.save?.();
            } else if (e.key === 'Escape' && !path.some(n => n.localName === 'g-suggest-field')) ed.hooks.cancel?.();
        });
    }

    connectedCallback() {
        view.currency = view.currency || state.settings.currency || 'PLN';
        loadRates();
    }

    showOrders() {
        rs.settings.features = { ...rs.settings.features, privacy: false };
        saveSettings();
    }

    setCurrency(e) {
        view.currency = e.currentTarget.value;
    }

    newOrder() {
        startNew();
    }

    pickTab(e) {
        view.tab = e.detail;
        view.menu = null;
    }

    search(e) {
        view.q = e.currentTarget.value;
    }

    dropFilter(e) {
        this.clearFilter(e.detail);
    }

    clearFilters() {
        this.clearFilter('date');
        this.clearFilter('shop');
    }

    collapse() {
        view.open.clear();
    }

    sortBy(e) {
        view.desc = view.sort === e.detail ? !view.desc : e.detail !== 'shop';
        view.sort = e.detail;
        view.menu = null;
    }

    toggleMenu(e) {
        view.menu = view.menu === e.detail ? null : e.detail;
    }

    pick(e) {
        const { id, value, on } = e.detail;
        if (id === 'date') view.period = value;
        if (id === 'shop') view.shops = on ? [...view.shops, value] : view.shops.filter(x => x !== value);
    }

    setRange(e) {
        view.from = e.detail.from;
        view.to = e.detail.to;
    }

    clearColumn(e) {
        this.clearFilter(e.detail);
        view.menu = null;
    }

    menuDone() {
        view.menu = null;
    }

    clearFilter(id) {
        if (id === 'date') Object.assign(view, { period: 'all', from: '', to: '' });
        if (id === 'shop') view.shops = [];
    }

    periodWord(p) {
        const L = this.labels;
        return p === 'all' ? L.period_all : p === '12m' ? L.period_12m : p === 'range' ? L.period_range : p;
    }
}
