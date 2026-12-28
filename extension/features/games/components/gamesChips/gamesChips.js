// <g-games-chips>: the filters that are on (<g-filter-chips>), each with × to drop it, and "Clear all".
import { Component } from '../../../../core/ui/component/component.js';
import { filtersOn, clearFilter, clearFilters, filterName, filterText } from '../../games-filters.js';

export class GamesChips extends Component {
    get chips() {
        return filtersOn().map(id => ({ id, label: filterName(id), text: filterText(id) }));
    }

    dropFilter(e) {
        clearFilter(e.detail);
    }

    clearAll() {
        clearFilters();
    }
}
