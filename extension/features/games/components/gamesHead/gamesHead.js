// <g-games-head>: the table's column headers (<g-col-head>) – click a name to sort (again: the other way), the funnel
// to filter (filters combine), the Game column's ⋯ to sort the games by name / year / plays / designer.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { view, columns, FILTERS, GAME_SORTS, filterOn, clearFilter, optsOf, usable } from '../../view.js';

export class GamesHead extends Component {
    static sheets = ['../games.css'];
    games = prop();
    view = view;

    get cols() {
        const l = this.labels;
        // the toggle's and the thumbnail's columns: no header
        const lead = [{ id: '_tog' }, { id: '_img' }];
        return [
            ...lead,
            ...columns().map(c => {
                const isName = c.id === 'name';
                let opts = [];
                if (view.menu === c.id && isName) opts = GAME_SORTS.map(value => ({ value, label: l[`sort_${value}`], on: view.gameSort === value }));
                else if (view.menu === c.id) {
                    const f = FILTERS[c.id];
                    const v = view.filters[c.id];
                    opts = optsOf(c.id, this.games || []).map(([value, label]) => ({
                        value,
                        label: label ?? l[`opt_${c.id}_${value}`],
                        on: f.multi ? v.includes(value) : v === value,
                    }));
                }
                return {
                    id: c.id,
                    align: c.align,
                    label: isName && view.gameSort !== 'name' ? format(l.gameBy, { sort: l[`sort_${view.gameSort}`] }) : l[`col_${c.id}`],
                    fn: isName || usable(c.id),
                    fnOn: filterOn(c.id),
                    fnTitle: isName ? l.sortGamesBy : l[`filterBy_${c.id}`],
                    more: isName,
                    menuTitle: isName ? l.sortGamesByTitle : l[`filter_${c.id}`],
                    opts,
                    multi: !isName && !!FILTERS[c.id]?.multi,
                    foot: !isName,
                };
            }),
        ];
    }

    sortBy(e) {
        view.desc = view.sort === e.detail ? !view.desc : false;
        view.sort = e.detail;
        view.menu = null;
    }

    toggleMenu(e) {
        view.menu = view.menu === e.detail ? null : e.detail;
    }

    pick(e) {
        const { id, value, on } = e.detail;
        if (id === 'name') {
            view.gameSort = value;
            view.sort = 'name';
        } else if (FILTERS[id].multi) {
            const v = view.filters[id];
            view.filters[id] = on ? [...v, value] : v.filter(x => x !== value);
        } else view.filters[id] = value;
    }

    clear(e) {
        clearFilter(e.detail);
        view.menu = null;
    }

    done() {
        view.menu = null;
    }
}
