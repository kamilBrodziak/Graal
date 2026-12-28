// <g-play-row row={r}>: a play in the table – the game, when, how it ended (you won or lost, who won), who played, how
// long and where; a click opens it (<g-play-detail>). `row`: plays-data.js allRows.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { niceDate } from '../../../games/view.js';
import { view } from '../../plays-data.js';

const BADGES = { won: 'badge st-ok', lost: 'badge st-warn', winner: 'badge', none: 'badge', unfinished: 'badge' };

export class PlayRow extends Component {
    static sheets = ['../../../games/components/games.css'];
    row = prop();

    get play() {
        return this.row.play;
    }

    get open() {
        return view.open.has(this.play.id);
    }

    get rowCls() {
        return this.open ? 'grow-row open' : 'grow-row';
    }

    get img() {
        return this.row.item?.thumbnail || this.row.item?.image || '';
    }

    get times() {
        return this.play.quantity > 1 ? `× ${this.play.quantity}` : '';
    }

    get date() {
        return niceDate(this.play.date);
    }

    get badge() {
        const { state } = this.row.result;
        return { cls: BADGES[state], text: state === 'winner' || state === 'none' ? '' : this.labels[`state_${state}`] };
    }

    /** Who won when it isn't just you, or that you played together or alone. */
    get winners() {
        const { kind, state, winners } = this.row.result;
        if (state === 'unfinished') return '';
        if (state === 'none') return this.labels.noWinner;
        if (kind !== 'versus') return this.labels[kind];
        // you won, but none of the players has your BGG username (Settings): which of them is you isn't known
        if (state === 'won' && !winners.some(w => w.you)) return '';
        const others = winners.filter(w => !w.you).map(w => w.name || this.labels.anonymous);
        return others.length ? format(state === 'won' ? this.labels.withWinners : this.labels.wonBy, { names: others.join(', ') }) : '';
    }

    get players() {
        const names = this.row.who.map(w => w.person.name || this.labels.anonymous).join(', ');
        return names || (this.play.players ? format(this.labels.playersN, { n: this.play.players }) : '');
    }

    get time() {
        return this.play.length ? format(this.labels.minutes, { n: this.play.length }) : '';
    }

    toggle(e) {
        if (e.target.closest('a, button')) return;
        if (this.open) view.open.delete(this.play.id);
        else view.open.add(this.play.id);
    }
}
