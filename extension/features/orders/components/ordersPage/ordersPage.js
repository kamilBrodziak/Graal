// <g-orders-page>: the Orders page (#/orders) – the toolbar ("Totals in", + New order), the tabs (All orders /
// Problems / Not completed), what the shown orders add up to (tiles), search, the filters (<g-filter-panel>), the new order being typed
// (<g-order-new>), the column headers (sort; filter by date and shop) and a row per order (<g-order-row>); the
// Recheck tab is <g-order-recheck>. While privacy is on (Settings › Features) the page shows none of it, only the way to
// turn privacy off. What the components share is in ../../orders-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { state, saveSettings } from '../../../../app/state.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { formatMoney } from '../../../games/costs.js';
import { recheck, problems } from '../../recheck-data.js';
import { view, raw, shopOf, paidOf, shippingOf, problemsOf, inCurrency, startNew, loadRates } from '../../orders-data.js';
import { filters, filtered, shown } from '../../orders-filters.js';
import { shortDate } from '../../words.js';
import { ordersOf } from '../../data.js';

/** shades of the accent for the Top shop tile's bar (most spent first) */
const SHADES = [100, 70, 45, 28, 16];

export class OrdersPage extends Component {
    static sheets = ['../orders.css'];
    view = view;
    filters = filters;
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
            { id: 'unfinished', label: L.tab_unfinished, count: this.all.filter(o => o.unfinished).length, title: L.tab_unfinishedTitle },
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
                        ? shops
                              .slice(0, 5)
                              .map(([k, e], i) => ({ w: (e.v / total) * 100, color: `color-mix(in srgb, var(--color-accent) ${SHADES[i]}%, var(--color-surface-soft))`, hint: `${k}: ${m(e.v)}` }))
                        : [],
            },
        ];
    }

    /** a note when some orders are in another currency than the totals */
    get convNote() {
        const others = [...new Set(this.rows.map(o => o.currency || 'PLN'))].filter(c => c !== (view.currency || 'PLN'));
        return others.length ? format(this.labels.converted, { currencies: others.join(', ') }) : '';
    }

    get cols() {
        const L = this.labels;
        return [
            { id: '_tog' },
            {
                id: 'date',
                label: L.col_date,
                fn: true,
                fnOn: filters.on('date'),
                fnTitle: L.filterDate,
                menuTitle: L.datesTitle,
                opts: filters.choices('date'),
                range: filters.range('date'),
                menuNote: L.noDateNote,
                foot: true,
            },
            {
                id: 'shop',
                label: L.col_shop,
                fn: true,
                fnOn: filters.on('shop'),
                fnTitle: L.filterShop,
                menuTitle: L.shopsTitle,
                multi: true,
                opts: view.menu === 'shop' ? filters.options('shop') : [],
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
        if (!ordersOf(raw()).length) return this.labels.noOrders;
        return view.tab === 'unfinished' && !this.all.some(o => o.unfinished) ? this.labels.allCompleted : this.labels.noMatch;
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
        filters.choose(e.detail.id, e.detail.value, e.detail.on);
    }

    setRange(e) {
        filters.setRange(e.detail.id, e.detail.from, e.detail.to);
    }

    clearColumn(e) {
        filters.clear(e.detail);
        view.menu = null;
    }

    menuDone() {
        view.menu = null;
    }
}
