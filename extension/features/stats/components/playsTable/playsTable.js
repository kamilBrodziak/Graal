// <g-plays-table>: your plays as a table – the column headers (<g-col-head>: a name sorts, the funnel filters by date,
// result or who played), a row per play (<g-play-row>), and Show more under a long list.
import { Component, format } from '../../../../core/ui/component/component.js';
import { view, STATES, rows, allRows, setFilters, showMore, playersList, stateCounts } from '../../plays-data.js';

/** The columns after the toggle and the cover; `fn`: it has a filter. */
const COLS = [{ id: 'game' }, { id: 'date', fn: true }, { id: 'result', fn: true }, { id: 'players', fn: true }, { id: 'time' }, { id: 'place' }];

export class PlaysTable extends Component {
    static sheets = ['../../../games/components/games.css'];
    view = view;

    get cols() {
        const L = this.labels;
        const f = view.filters;
        const on = { date: !!(f.from || f.to), result: f.result.length > 0, players: f.players.length > 0 };
        return [
            { id: '_tog' },
            { id: '_img' },
            ...COLS.map(c => ({
                id: c.id,
                label: L[`col_${c.id}`],
                fn: !!c.fn,
                fnOn: !!on[c.id],
                fnTitle: c.fn ? L[`filterBy_${c.id}`] : '',
                menuTitle: c.fn ? L[`filter_${c.id}`] : '',
                opts: view.menu === c.id ? this.optsOf(c.id) : [],
                multi: true,
                range: c.id === 'date' ? { from: f.from, to: f.to } : null,
                foot: true,
            })),
        ];
    }

    get found() {
        return rows();
    }

    get shown() {
        return this.found.slice(0, view.shown);
    }

    get more() {
        const left = this.found.length - this.shown.length;
        return left > 0 ? format(this.labels.showMore, { n: left }) : '';
    }

    get empty() {
        return !this.found.length;
    }

    get info() {
        return format(this.labels.info, { shown: this.found.length, total: allRows().length });
    }

    sortBy(e) {
        // a date sorts from the newest at first, the others from A
        view.desc = view.sort === e.detail ? !view.desc : e.detail === 'date';
        view.sort = e.detail;
        view.menu = null;
    }

    toggleMenu(e) {
        view.menu = view.menu === e.detail ? null : e.detail;
    }

    pick(e) {
        const { id, value, on } = e.detail;
        const v = view.filters[id];
        setFilters({ [id]: on ? [...v, value] : v.filter(x => x !== value) });
    }

    setRange(e) {
        setFilters({ from: e.detail.from, to: e.detail.to });
    }

    clear(e) {
        setFilters(e.detail === 'date' ? { from: '', to: '' } : { [e.detail]: [] });
        view.menu = null;
    }

    done() {
        view.menu = null;
    }

    moreRows() {
        showMore();
    }

    optsOf(id) {
        const f = view.filters;
        if (id === 'players') return playersList().map(p => ({ value: p.id, label: p.name, on: f.players.includes(p.id), count: p.count }));
        if (id !== 'result') return [];
        const n = stateCounts();
        return STATES.filter(s => n[s]).map(s => ({ value: s, label: this.labels[`state_${s}`], on: f.result.includes(s), count: n[s] }));
    }
}
