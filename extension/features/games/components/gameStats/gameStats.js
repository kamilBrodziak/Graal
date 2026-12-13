// <g-game-stats>: the Stats tab – your rating against BGG's (average, Geek rating, ranks, how many rated, own, want
// and wish for it, its weight) and your plays (from Sync: how many, on how many days, first and last, time played,
// wins, the usual player count, per year) with the price per play and per hour where prices are shown, and the plays
// still needed to reach your target per play (the Stats page's).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { playsByGame, playStats } from '../../plays.js';
import { tabOf, view, niceDate } from '../../view.js';
import { raw, costOf, money } from '../../games-data.js';
import { rs } from '../../../../app/reactive-state.js';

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
            ['perHour', this.perHour],
            ['toTarget', this.toTarget],
        ];
        return rows.filter(([, v]) => v).map(([id, value]) => ({ id, label: L[`play_${id}`], value }));
    }

    /** What the game cost you per play (with its expansions, upgrades, sleeves and insert: the Total tab's). */
    get perPlay() {
        const n = this.playNumbers?.count ?? this.item.numplays;
        const total = this.cost;
        return n && total ? money(total / n, view.currency) : '';
    }

    /** What an hour of play cost you (the hours logged in your plays). */
    get perHour() {
        const minutes = this.playNumbers?.minutes;
        const total = this.cost;
        return minutes && total ? money(total / (minutes / 60), view.currency) : '';
    }

    /** How many more plays until a play has cost no more than your target (the Stats page's Plays to your target). */
    get toTarget() {
        const target = Number(rs.settings.statsPlayTarget);
        const total = this.cost;
        if (!(target > 0) || !total) return '';
        const n = this.playNumbers?.count ?? this.item.numplays ?? 0;
        const needed = Math.ceil(total / target - 1e-9) - n;
        return needed > 0 ? format(this.labels.morePlays, { n: needed, v: money(target, view.currency) }) : format(this.labels.reached, { v: money(target, view.currency) });
    }

    /** The game's total (the Total tab's) where prices are shown, else 0. */
    get cost() {
        if (!tabOf().tiles || this.item.type === 'expansion') return 0;
        return costOf(this.item).total;
    }

    get noPlaysRead() {
        return !raw().plays;
    }
}
