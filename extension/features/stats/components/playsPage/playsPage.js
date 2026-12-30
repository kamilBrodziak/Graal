// <g-plays-page>: Stats › Plays (#/stats/plays) – the search, the filters (<g-filter-panel>) and the table of your
// plays (<g-plays-table>); before Sync read any, a card saying so. ../../plays-data.js.
import { Component } from '../../../../core/ui/component/component.js';
import { raw } from '../../../games/games-data.js';
import { lacksPlayers } from '../../../games/plays.js';
import { view, allRows, search } from '../../plays-data.js';
import { filters } from '../../plays-filters.js';
import { syncNote } from '../../../../app/bgg-sync.js';

export class PlaysPage extends Component {
    view = view;
    filters = filters;

    get none() {
        return !allRows().length;
    }

    get noneText() {
        return raw().plays ? this.labels.noPlays : syncNote('plays', this.labels.notRead);
    }

    get lacksPlayers() {
        return lacksPlayers(raw());
    }

    get anyOpen() {
        return view.open.size > 0;
    }

    find(e) {
        search(e.currentTarget.value);
    }

    collapse() {
        view.open.clear();
    }
}
