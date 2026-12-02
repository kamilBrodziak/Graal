// <g-games-chips>: the column filters that are on (<g-filter-chips>), each with × to drop it, and "Clear all".
import { Component } from '../../../../core/ui/component/component.js';
import { tabOf, view, FILTERS, filterOn, clearFilter, optsOf, usable } from '../../view.js';
import { tabGames } from '../../games-data.js';

export class GamesChips extends Component {
    get chips() {
        const on = Object.keys(FILTERS).filter(id => usable(id) && filterOn(id));
        if (!on.length) return [];
        const games = tabOf().universal ? [] : tabGames();
        return on.map(id => {
            const v = view.filters[id];
            const opts = optsOf(id, games);
            const text = (Array.isArray(v) ? v : [v]).map(x => opts.find(o => o[0] === x)?.[1] ?? this.labels[`opt_${id}_${x}`]).join(', ');
            return { id, label: this.labels[`filter_${id}`], text };
        });
    }

    dropFilter(e) {
        clearFilter(e.detail);
    }

    clearAll() {
        Object.keys(FILTERS).forEach(clearFilter);
    }
}
