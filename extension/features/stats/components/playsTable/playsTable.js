// <g-plays-table>: your plays as a table – the column headers (<g-col-head>: a name sorts, the funnel filters by date,
// result or who played), a row per play (<g-play-row>), and Show more under a long list.
import { Component, format } from '../../../../core/ui/component/component.js';
import { view, allRows, showMore } from '../../plays-data.js';
import { filters, rows } from '../../plays-filters.js';

/** The columns after the toggle and the cover; `fn`: it has a filter. */
const COLS = [{ id: 'game' }, { id: 'date', fn: true }, { id: 'result', fn: true }, { id: 'players', fn: true }, { id: 'time' }, { id: 'place' }];

export class PlaysTable extends Component {
    static sheets = ['../../../games/components/games.css'];
    view = view;

    get cols() {
        const L = this.labels;
        return [
            { id: '_tog' },
            { id: '_img' },
            ...COLS.map(c => ({
                id: c.id,
                label: L[`col_${c.id}`],
                fn: !!c.fn,
                fnOn: !!c.fn && filters.on(c.id),
                fnTitle: c.fn ? L[`filterBy_${c.id}`] : '',
                menuTitle: c.fn ? L[`filter_${c.id}`] : '',
                opts: view.menu !== c.id ? [] : c.id === 'players' ? filters.options(c.id) : filters.choices(c.id),
                multi: c.id !== 'date',
                range: c.id === 'date' ? filters.range('date') : null,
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
        filters.choose(e.detail.id, e.detail.value, e.detail.on);
    }

    setRange(e) {
        filters.setRange(e.detail.id, e.detail.from, e.detail.to);
    }

    clear(e) {
        filters.clear(e.detail);
        view.menu = null;
    }

    done() {
        view.menu = null;
    }

    moreRows() {
        showMore();
    }
}
