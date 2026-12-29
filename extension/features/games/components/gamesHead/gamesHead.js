// <g-games-head>: the table's column headers (<g-col-head>) – click a name to sort (again: the other way), the funnel
// to filter (filters combine), the Game column's ⋯ to sort the games by name / year / plays / designer, the Rating
// column's ⋯ by your rating or BGG's average, and to filter by the one picked. The filters are the Filters panel's too
// (games-filters.js).
import { Component, format } from '../../../../core/ui/component/component.js';
import { view, columns, SORT_MENUS } from '../../view.js';
import { FILTERS } from '../../filters.js';
import { filters } from '../../games-filters.js';

/** The filter under a column's own one: how it was sold (on Previously owned), under the total, as in the rows. */
const ALSO = { total: 'sale' };
/** The filters a column's menu can hold: the Rating column's is the rating it sorts by. */
const filtersOfColumn = id => (id === 'rating' ? ['rating', 'bggRating'] : [id, ALSO[id]].filter(Boolean));
const filterOf = id => (id === 'rating' && view.ratingSort === 'bgg' ? 'bggRating' : id);

/** A column menu's from – to, or nothing for a filter without one. */
function rangeOf(id) {
    if (!FILTERS[id]?.type || !filters.editable(id)) return undefined;
    const unit = filters.unit(id);
    return { ...filters.range(id), label: unit ? `${filters.name(id)} (${unit})` : filters.name(id) };
}

/** A column menu's second filter, or nothing where it doesn't count. */
function alsoOf(id) {
    const also = ALSO[id];
    return also && filters.usable(also) ? { id: also, title: filters.name(also), opts: filters.choices(also) } : undefined;
}

export class GamesHead extends Component {
    static sheets = ['../games.css'];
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
                else if (view.menu === c.id && filters.usable(c.id)) opts = filters.choices(c.id);
                const fn = !!sorts || filters.usable(c.id);
                // the column's name says what it sorts by when it isn't its first sort
                const by = sorts && picked !== sorts.sorts[0] ? format(l.colBy, { col: l[`col_${c.id}`], sort: l[`sort_${c.id}_${picked}`] }) : '';
                return {
                    id: c.id,
                    align: c.align,
                    label: by || l[`col_${c.id}`],
                    fn,
                    fnOn: filtersOfColumn(c.id).some(id => filters.usable(id) && filters.on(id)),
                    fnTitle: sorts ? l[`sortBy_${c.id}`] : fn ? l[`filterBy_${c.id}`] : '',
                    more: !!sorts,
                    menuTitle: sorts ? l[`sortBy_${c.id}`] : fn ? filters.name(c.id) : '',
                    opts,
                    multi: !sorts && FILTERS[c.id]?.kind === 'list',
                    range: view.menu === c.id ? rangeOf(filterOf(c.id)) : undefined,
                    also: view.menu === c.id ? alsoOf(c.id) : undefined,
                    foot: filters.usable(c.id),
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
        } else filters.choose(id, value, on);
    }

    setRange(e) {
        const { id, from, to } = e.detail;
        filters.setRange(filterOf(id), from, to);
    }

    clear(e) {
        filters.clear(filterOf(e.detail));
        if (ALSO[e.detail]) filters.clear(ALSO[e.detail]);
        view.menu = null;
    }

    done() {
        view.menu = null;
    }
}
