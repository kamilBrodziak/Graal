// <g-games-page>: the Games page (#/games) – toolbar (View menu, currency, CSV import), the tabs, the find bar with
// the filter chips, and the table (or the ⚠ Problems list); the empty state before any BGG data.
import { Component, renderAround, format } from '../../../../core/ui/component/component.js';
import { state, app, saveSettings } from '../../../../app/state.js';
import { rs, bumpData } from '../../../../app/reactive-state.js';
import { toast } from '../../../../core/ui/dom.js';
import { importBggCsv } from '../../collection.js';
import { extrasOf } from '../../bgg.js';
import { indexed } from '../../lookup.js';
import { TABS, view } from '../../view.js';
import { raw, allItems, currencies, showSleeves, showInserts, showShipping, problems, notes, loadRates } from '../../games-data.js';

// one draw, one lookup index (lookup.js): every batch of renders answers its orders / bundles / expansions from it
renderAround(run => (state.bgg ? indexed(state.bgg, run) : run()));

export class GamesPage extends Component {
    view = view;

    get empty() {
        return !allItems().length;
    }

    get tabs() {
        const all = allItems();
        const label = (id, n) => format(this.labels.tabWithCount, { label: this.labels[`tab_${id}`], n });
        const tabs = TABS.map(({ id, test, universal }) => ({
            id,
            cls: view.tab === id ? 'on' : '',
            label: label(id, universal ? extrasOf(raw(), null).length : all.filter(it => it.type !== 'expansion' && test(it)).length),
        }));
        // only when something needs fixing: data the other tabs can't show (problems.js)
        const n = problems().length;
        if (n || view.tab === 'problems') tabs.push({ id: 'problems', cls: `warn${view.tab === 'problems' ? ' on' : ''}`, label: label('problems', n) });
        return tabs;
    }

    get rateNote() {
        const l = this.labels;
        if (notes.rates === 'checking') return l.ratesChecking;
        if (notes.rates === 'fetched') return notes.n === 1 ? l.ratesFetchedOne : format(l.ratesFetched, { n: notes.n });
        if (notes.rates === 'error') return format(l.ratesError, { error: notes.error });
        return '';
    }

    get isProblems() {
        return view.tab === 'problems';
    }

    get currencies() {
        return currencies();
    }

    get sleeves() {
        return showSleeves();
    }

    get inserts() {
        return showInserts();
    }

    get shipping() {
        return showShipping();
    }

    get anyOpen() {
        return view.open.size > 0;
    }

    constructor() {
        super();
        // a click elsewhere closes the View menu and a column's menu (their own clicks stop here)
        this.listen(document, 'click', e => {
            const inside = cls => e.composedPath().some(n => n.classList?.contains(cls));
            if (view.viewMenu && !inside('viewwrap')) view.viewMenu = false;
            if (view.menu && !inside('colmenu')) view.menu = null;
        });
    }

    connectedCallback() {
        // through the reactive view: the deep watch (app/reactive-state.js) must see what's added to them later
        const db = rs.bgg;
        if (!db.extras) db.extras = {};
        if (!db.bundles) db.bundles = {};
        view.currency = view.currency || state.settings.currency || 'PLN';
        loadRates();
    }

    pickTab(e, { t }) {
        view.tab = t.id;
        view.menu = null;
    }

    toggleViewMenu(e) {
        e.stopPropagation();
        view.viewMenu = !view.viewMenu;
    }

    setSwitch(e) {
        rs.settings[e.currentTarget.dataset.setting] = e.currentTarget.checked;
        saveSettings();
    }

    setCurrency(e) {
        view.currency = e.currentTarget.value;
        loadRates();
    }

    search(e) {
        view.q = e.currentTarget.value;
    }

    collapse() {
        view.open.clear();
    }

    pickCsv() {
        this.refs.file.click();
    }

    async importCsv(e) {
        const f = e.currentTarget.files[0];
        if (!f) return;
        try {
            toast(await importBggCsv(app, f));
            bumpData();
        } catch (err) {
            toast(err.message, 'error');
        }
    }
}
