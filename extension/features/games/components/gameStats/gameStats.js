// <g-game-stats>: the Stats tab – your rating against BGG's (average, Geek rating, ranks, how many rated, own, want
// and wish for it, its weight) and your plays (from Sync: how many, on how many days, first and last, time played,
// wins, the usual player count, per year) with the price per play where prices are shown.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { playsByGame, playStats } from '../../plays.js';
import { tabOf, view, niceDate } from '../../view.js';
import { raw, costOf, money } from '../../games-data.js';

const one = n => (n === null || n === undefined ? '' : Number(n).toFixed(n % 1 ? 2 : 0));
const count = n => (n === null || n === undefined ? '' : Number(n).toLocaleString());

export class GameStats extends Component {
    static css = false;
    static sheets = ['../games.css'];
    item = prop();

    get ratings() {
        const it = this.item;
        const r = it.ratings || {};
        const L = this.labels;
        const rows = [
            ['yours', it.rating ? `★ ${it.rating}` : L.notRated],
            ['average', r.average ? format(L.ofVotes, { n: one(r.average), votes: count(r.usersRated) }) : ''],
            ['bayes', one(r.bayes)],
            ['rank', r.rank ? `#${count(r.rank)}` : ''],
            ...(r.ranks || []).map(x => [`rank:${x.id}`, `#${count(x.rank)}`, x.name]),
            ['weight', r.weight ? format(L.weightOf, { n: one(r.weight), votes: count(r.weightVotes) }) : ''],
            ['owned', count(r.owned)],
            ['wishing', count(r.wishing)],
            ['wanting', count(r.wanting)],
            ['trading', count(r.trading)],
        ];
        return rows.filter(([, v]) => v).map(([id, value, name]) => ({ id, label: name || L[`stat_${id}`], value }));
    }

    get hasRatings() {
        return this.ratings.length > 1 || !!this.item.rating;
    }

    /** The game's plays from Sync, in numbers (null before any were read). */
    get playNumbers() {
        const db = raw();
        if (!db.plays) return null;
        return playStats(playsByGame(db).get(this.item.id) || []);
    }

    get plays() {
        const s = this.playNumbers;
        const L = this.labels;
        const n = s ? s.count : this.item.numplays || 0;
        const hours = s?.minutes ? Math.round((s.minutes / 60) * 10) / 10 : 0;
        const rows = [
            ['count', n ? format(s?.days && s.days !== n ? L.playsOnDays : L.playsN, { n, days: s?.days }) : L.noPlays],
            ['first', s?.first ? niceDate(s.first) : ''],
            ['last', s?.last ? niceDate(s.last) : ''],
            ['time', hours ? format(L.hours, { n: hours }) : ''],
            ['won', s?.withYou ? format(L.wonOf, { n: s.won, of: s.withYou }) : ''],
            ['players', s?.players ? String(s.players) : ''],
            ['perYear', s?.perYear.length ? s.perYear.map(([y, c]) => `${y}: ${c}`).join(' · ') : ''],
            ['perPlay', this.perPlay],
        ];
        return rows.filter(([, v]) => v).map(([id, value]) => ({ id, label: L[`play_${id}`], value }));
    }

    /** What the game cost you per play (with its expansions, upgrades, sleeves and insert: the Total tab's). */
    get perPlay() {
        const n = this.playNumbers?.count ?? this.item.numplays;
        if (!n || !tabOf().tiles || this.item.type === 'expansion') return '';
        const c = costOf(this.item);
        return c.total ? money(c.total / n, view.currency) : '';
    }

    get noPlaysRead() {
        return !raw().plays;
    }
}
