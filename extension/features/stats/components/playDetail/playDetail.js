// <g-play-detail row={r}>: an open play – all BGG has about it: the facts (when, how long, where, how it ended), its
// players (score, colour or team, place in turn order, who won, who played it the first time, their rating), the
// comment, and the way to the game, its other plays and the play on BGG.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { niceDate } from '../../../games/view.js';
import { scoreOf } from '../../../games/play-results.js';
import { gameLink } from '../../stats-data.js';

/** The players' columns that show only when BGG has something in them. */
const EXTRAS = ['score', 'color', 'start', 'rating'];

export class PlayDetail extends Component {
    static sheets = ['../../../games/components/games.css'];
    row = prop();

    get play() {
        return this.row.play;
    }

    get img() {
        return this.row.item?.image || this.row.item?.thumbnail || '';
    }

    get facts() {
        const L = this.labels;
        const p = this.play;
        const { kind, state } = this.row.result;
        const facts = [
            ['date', niceDate(p.date)],
            ['time', p.length ? format(L.minutes, { n: p.length }) : ''],
            ['place', p.location],
            ['players', p.players ? String(p.players) : ''],
            ['kind', L[`kind_${kind}`]],
            ['result', L[`state_${state}`]],
            ['times', p.quantity > 1 ? String(p.quantity) : ''],
            ['stats', p.noWinStats ? L.noWinStats : ''],
        ];
        return facts.filter(([, v]) => v).map(([id, value]) => ({ id, label: L[`fact_${id}`], value }));
    }

    get has() {
        return Object.fromEntries(EXTRAS.map(k => [k, this.row.who.some(w => w[k])]));
    }

    /** The players, the best score first where they have one. */
    get players() {
        const list = this.row.who.map((w, i) => ({
            ...w,
            key: String(i),
            name: w.person.name || this.labels.anonymous,
            you: w.person.you,
            url: w.username ? `https://boardgamegeek.com/user/${encodeURIComponent(w.username)}` : '',
        }));
        const score = w => scoreOf(w.score) ?? -Infinity;
        return list.sort((a, b) => Number(b.win) - Number(a.win) || (score(a) === score(b) ? 0 : score(b) - score(a)));
    }

    get noPlayers() {
        return !this.row.who.length;
    }

    get gameLink() {
        return this.row.item ? gameLink(this.row.item) : '';
    }

    get playUrl() {
        return `https://boardgamegeek.com/play/details/${this.play.id}`;
    }

    get gamePlaysLink() {
        return `#/stats/plays?game=${this.play.gameId}`;
    }
}
