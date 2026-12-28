// <g-plays-page>: Stats › Plays (#/stats/plays) – the search, the filters that are on (chips) and the table of your
// plays (<g-plays-table>); before Sync read any, a card saying so. ../../plays-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { raw } from '../../../games/games-data.js';
import { lacksPlayers } from '../../../games/plays.js';
import { niceDate } from '../../../games/view.js';
import { view, allRows, search, setFilters, clearFilters, playersList, gameName } from '../../plays-data.js';

export class PlaysPage extends Component {
    view = view;

    get none() {
        return !allRows().length;
    }

    get noneText() {
        return raw().plays ? this.labels.noPlays : this.labels.notRead;
    }

    get lacksPlayers() {
        return lacksPlayers(raw());
    }

    get chips() {
        const L = this.labels;
        const f = view.filters;
        const names = f.players.length ? new Map(playersList().map(p => [p.id, p.name])) : null;
        const when = f.from && f.to ? `${niceDate(f.from)} – ${niceDate(f.to)}` : f.from ? format(L.since, { date: niceDate(f.from) }) : f.to ? format(L.until, { date: niceDate(f.to) }) : '';
        return [
            { id: 'game', label: L.game, text: f.game ? gameName(f.game) : '' },
            { id: 'date', label: L.date, text: when },
            { id: 'result', label: L.result, text: f.result.map(s => L[`state_${s}`]).join(', ') },
            { id: 'players', label: L.players, text: f.players.map(id => names.get(id) || id).join(', ') },
        ].filter(c => c.text);
    }

    get anyOpen() {
        return view.open.size > 0;
    }

    find(e) {
        search(e.currentTarget.value);
    }

    dropFilter(e) {
        setFilters({ game: { game: '' }, date: { from: '', to: '' }, result: { result: [] }, players: { players: [] } }[e.detail]);
    }

    clearAll() {
        clearFilters();
    }

    collapse() {
        view.open.clear();
    }
}
