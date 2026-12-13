// <g-games-head>: the table's column headers (<g-col-head>) – click a name to sort (again: the other way), the funnel
// to filter (filters combine), the Game column's ⋯ to sort the games by name / year / plays / designer, the Rating
// column's ⋯ by your rating or BGG's average.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { view, columns, FILTERS, SORT_MENUS, filterOn, clearFilter, optsOf, usable } from '../../view.js';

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
                const sorts = SORT_MENUS[c.id];
                const picked = sorts && view[sorts.field];
                let opts = [];
                if (view.menu === c.id && sorts) opts = sorts.sorts.map(value => ({ value, label: l[`sort_${c.id}_${value}`], on: picked === value }));
                else if (view.menu === c.id) {
                    const f = FILTERS[c.id];
                    const v = view.filters[c.id];
                    opts = optsOf(c.id, this.games || []).map(([value, label]) => ({
                        value,
                        label: label ?? l[`opt_${c.id}_${value}`],
                        on: f.multi ? v.includes(value) : v === value,
                    }));
                }
                const fn = !!sorts || usable(c.id);
                // the column's name says what it sorts by when it isn't its first sort
                const by = sorts && picked !== sorts.sorts[0] ? format(l.colBy, { col: l[`col_${c.id}`], sort: l[`sort_${c.id}_${picked}`] }) : '';
                return {
                    id: c.id,
                    align: c.align,
                    label: by || l[`col_${c.id}`],
                    fn,
                    fnOn: !!FILTERS[c.id] && filterOn(c.id),
                    fnTitle: sorts ? l[`sortBy_${c.id}`] : fn ? l[`filterBy_${c.id}`] : '',
                    more: !!sorts,
                    menuTitle: sorts ? l[`sortBy_${c.id}`] : fn ? l[`filter_${c.id}`] : '',
                    opts,
                    multi: !sorts && !!FILTERS[c.id]?.multi,
                    foot: !sorts,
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
        if (SORT_MENUS[id]) {
            view[SORT_MENUS[id].field] = value;
            view.sort = id;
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
