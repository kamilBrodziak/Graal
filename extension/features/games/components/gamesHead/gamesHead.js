// <g-games-head>: the table's column headers – click a name to sort (again: the other way), the funnel to filter
// (filters combine), the Game column's ⋯ to sort the games by name / year / plays / designer.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { view, COLUMNS, FILTERS, GAME_SORTS, filterOn, clearFilter, optsOf, usable } from '../../view.js';

export class GamesHead extends Component {
    static sheets = ['../games.css'];
    games = prop();

    get cols() {
        return COLUMNS.map(c => {
            const sorted = view.sort === c.id;
            const isName = c.id === 'name';
            const menu = view.menu === c.id;
            const l = this.labels;
            let opts = [];
            if (menu && isName) opts = GAME_SORTS.map(value => ({ value, label: l[`sort_${value}`], on: view.gameSort === value }));
            else if (menu) {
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
                cls: `th${c.align ? ` ${c.align}` : ''}`,
                sortCls: sorted ? 'on' : '',
                label: isName && view.gameSort !== 'name' ? format(l.gameBy, { sort: l[`sort_${view.gameSort}`] }) : l[`col_${c.id}`],
                arrow: sorted ? (view.desc ? '↓' : '↑') : '↕',
                fn: isName || usable(c.id),
                fnCls: `fn${filterOn(c.id) ? ' on' : ''}`,
                fnTitle: isName ? l.sortGamesBy : l[`filterBy_${c.id}`],
                isName,
                menu,
                menuTitle: isName ? l.sortGamesByTitle : l[`filter_${c.id}`],
                opts,
                inputType: !isName && FILTERS[c.id]?.multi ? 'checkbox' : 'radio',
                inputName: isName ? 'gsort' : `f-${c.id}`,
            };
        });
    }

    sort(e, { c }) {
        view.desc = view.sort === c.id ? !view.desc : false;
        view.sort = c.id;
        view.menu = null;
    }

    toggleMenu(e, { c }) {
        e.stopPropagation(); // the page's "click elsewhere closes the menu"
        view.menu = view.menu === c.id ? null : c.id;
    }

    pick(e, { c, o }) {
        if (c.isName) {
            view.gameSort = o.value;
            view.sort = 'name';
        } else if (FILTERS[c.id].multi) {
            const v = view.filters[c.id];
            view.filters[c.id] = e.currentTarget.checked ? [...v, o.value] : v.filter(x => x !== o.value);
        } else view.filters[c.id] = o.value;
    }

    clear(e, { c }) {
        clearFilter(c.id);
        view.menu = null;
    }

    done() {
        view.menu = null;
    }
}
