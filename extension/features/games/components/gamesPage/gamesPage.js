// <g-games-page>: the Games page (#/games) – toolbar (View menu, currency, CSV import), the tabs, the find bar with
// the filters (<g-filter-panel>: the panel, saved sets, chips), and the table (or the ⚠ Problems list); the empty state before any BGG data. Prices (the currency,
// rates, shipping) and inserts show with their parts turned on (Settings › Features).
import { Component, renderAround, format } from '../../../../core/ui/component/component.js';
import { state, app, saveSettings } from '../../../../app/state.js';
import { rs, bumpData, features } from '../../../../app/reactive-state.js';
import { toast } from '../../../../core/ui/dom.js';
import { importBggCsv } from '../../collection.js';
import { indexed } from '../../lookup.js';
import { TABS, view, tabOf } from '../../view.js';
import { filters } from '../../games-filters.js';
import { allItems, universalCount, currencies, showSleeves, showInserts, showShipping, problems, notes, loadRates } from '../../games-data.js';
import { ratesFor, sales } from '../../../earnings/earnings-data.js';

// one draw, one lookup index (lookup.js): every batch of renders answers its orders / bundles / expansions from it
renderAround(run => (state.bgg ? indexed(state.bgg, run) : run()));

export class GamesPage extends Component {
    view = view;
    filters = filters;

    get empty() {
        return !allItems().length;
    }

    get tabs() {
        const all = allItems();
        const label = (id, n) => format(this.labels.tabWithCount, { label: this.labels[`tab_${id}`], n });
        const tabs = TABS.map(({ id, test, universal }) => ({
            id,
            label: label(id, universal ? universalCount() : all.filter(it => it.type !== 'expansion' && test(it)).length),
        }));
        // only when something needs fixing: data the other tabs can't show (problems.js)
        const n = problems().length;
        if (n || view.tab === 'problems') tabs.push({ id: 'problems', warn: true, label: label('problems', n) });
        return tabs;
    }

    /** The parts of Graal turned on. */
    get on() {
        return features();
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

    /** Card counts…: on the tabs of games, with sleeves on. */
    get cardCounts() {
        return showSleeves() && !this.isProblems && !tabOf().universal;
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

    connectedCallback() {
        // through the reactive view: the deep watch (app/reactive-state.js) must see what's added to them later
        const db = rs.bgg;
        if (!db.extras) db.extras = {};
        if (!db.bundles) db.bundles = {};
        view.currency = view.currency || state.settings.currency || 'PLN';
        loadRates();
        if (features().sell) ratesFor(sales());
    }

    pickTab(e) {
        view.tab = e.detail;
        view.menu = null;
    }

    setSwitch(e) {
        rs.settings[e.currentTarget.dataset.setting] = e.detail;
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
            toast((await importBggCsv(app, f)).text);
            bumpData();
        } catch (err) {
            toast(err.message, 'error');
        }
    }
}
