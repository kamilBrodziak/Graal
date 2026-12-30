// <g-game-stats>: the Stats tab – your rating against BGG's (average, Geek rating, ranks, how many rated, own, want
// and wish for it, its weight) and your plays (from Sync: how many, on how many days, first and last, time played,
// wins, the usual player count, per year) with the price per play and per hour where prices are shown, and the plays
// still needed to reach your target per play (the Stats page's). Beside them tiles (plays, time, score, wins, last played)
// and the charts of your plays: wins per player,
// won together (a cooperative game), solo plays, the highest score per player (play-results.js).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { playsByGame, playStats } from '../../plays.js';
import { tabOf, view, niceDate } from '../../view.js';
import { gameResults } from '../../play-results.js';
import { raw, costOf, money, playPeople } from '../../games-data.js';
import { rs } from '../../../../app/reactive-state.js';
import { syncNote } from '../../../../app/bgg-sync.js';

const one = n => (n === null || n === undefined ? '' : Number(n).toFixed(n % 1 ? 2 : 0));
const count = n => (n === null || n === undefined ? '' : Number(n).toLocaleString());
const tenth = n => count(Math.round(n * 10) / 10);

/** How long ago a day was, in the app's language ("yesterday", "3 months ago"). */
function ago(date, lang) {
    const days = Math.max(0, Math.round((new Date().setHours(12, 0, 0, 0) - new Date(`${date}T12:00`)) / 864e5));
    const [n, unit] = days < 60 ? [days, 'day'] : days < 730 ? [Math.round(days / 30.4), 'month'] : [Math.round(days / 365.25), 'year'];
    return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-n, unit);
}

export class GameStats extends Component {
    static sheets = ['../games.css'];
    item = prop();

    get ratings() {
        const it = this.item;
        const r = it.ratings || {};
        const L = this.labels;
        const rows = [
            ['yours', it.rating ? `★ ${it.rating}` : L.notRated],
            ['average', this.withVotes(L.ofVotes, r.average, r.usersRated)],
            ['bayes', one(r.bayes)],
            ['rank', r.rank ? `#${count(r.rank)}` : ''],
            ...(r.ranks || []).map(x => [`rank:${x.id}`, `#${count(x.rank)}`, x.name]),
            ['weight', r.weightVotes ? this.withVotes(L.weightOf, r.weight, r.weightVotes) : r.weight ? `${one(r.weight)} / 5` : ''],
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

    get noRatings() {
        return syncNote('ratings', this.labels.noRatings);
    }

    /** The game's plays from Sync, in numbers (null before any were read). */
    get playNumbers() {
        const db = raw();
        if (!db.plays) return null;
        return playStats(this.gamePlays);
    }

    get gamePlays() {
        return playsByGame(raw()).get(this.item.id) || [];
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

    /** Said while only the plays' number is known. */
    get noPlaysRead() {
        return raw().plays ? '' : syncNote('plays', this.labels.noPlaysRead);
    }

    /** Stats › Plays with this game's plays. */
    get playsLink() {
        return this.gamePlays.length ? `#/stats/plays?game=${this.item.id}` : '';
    }

    get results() {
        return gameResults(this.gamePlays, raw().items[this.item.id], playPeople());
    }

    /** The plays in six figures: how many, how long (against BGG's time), the scores, your wins, the last one. */
    get tiles() {
        const L = this.labels;
        const s = this.playNumbers;
        const it = this.item;
        const { all, winners } = this.results.average;
        const bgg = [...new Set([it.minPlayTime, it.maxPlayTime].filter(Boolean))].join('–');
        return [
            { id: 'plays', k: L.play_count, v: count(s.count), s: format(L.onDays, { n: count(s.days) }) },
            { id: 'length', k: L.tileLength, v: s.timed ? this.duration(s.minutes / s.timed) : '–', s: bgg ? format(L.bggTime, { n: bgg }) : '' },
            { id: 'time', k: L.play_time, v: s.minutes ? this.duration(s.minutes) : '–', s: s.timed < s.count ? format(L.timedOf, { n: s.timed, of: s.count }) : '' },
            { id: 'score', k: L.tileScore, v: all === null ? '–' : tenth(all), s: winners === null ? '' : format(L.winnersScore, { n: tenth(winners) }) },
            { id: 'wins', k: L.tileWins, v: s.withYou ? `${Math.round((s.won / s.withYou) * 100)}%` : '–', s: s.withYou ? format(L.wonOf, { n: s.won, of: s.withYou }) : '' },
            { id: 'last', k: L.tileLast, v: s.last ? niceDate(s.last) : '–', s: s.last ? ago(s.last, rs.settings.uiLanguage || 'en') : '' },
        ];
    }

    /** The charts there's something to draw for: { id, heading, rows, max (a full bar), note }. */
    get charts() {
        const L = this.labels;
        const r = this.results;
        const person = p => ({ key: p.id, name: p.name, badge: p.you ? L.you : '' });
        const wonOf = (a, b) => format(L.wonShare, { n: a, of: b, share: Math.round((a / b) * 100) });
        const { together, solo } = r;
        return [
            {
                id: 'together',
                heading: L.togetherHead,
                rows: together.of
                    ? [
                          { key: 'won', name: L.won, value: together.won, text: count(together.won) },
                          { key: 'lost', name: L.lost, value: together.of - together.won, text: count(together.of - together.won) },
                      ]
                    : [],
                max: together.of,
                note: together.best === null ? '' : format(L.bestTogether, { n: count(together.best) }),
            },
            {
                id: 'wins',
                heading: L.winsHead,
                rows: r.players.map(p => ({ ...person(p), value: p.won, text: wonOf(p.won, p.of) })),
                max: 0,
                note: r.noWinner ? format(L.noWinner, { n: r.noWinner }) : '',
            },
            {
                id: 'solo',
                heading: L.soloHead,
                rows: solo.of ? [{ key: 'won', name: L.won, value: solo.won, text: wonOf(solo.won, solo.of) }] : [],
                max: solo.of,
                note: '',
            },
            {
                id: 'scores',
                heading: L.scoresHead,
                rows: r.scores.map(p => ({
                    ...person(p),
                    sub: p.plays > 1 ? format(L.averageScore, { n: tenth(p.average) }) : '',
                    value: p.best,
                    text: count(p.best),
                })),
                max: 0,
                note: '',
            },
        ].filter(c => c.rows.length);
    }

    /** Its plays were read before Graal kept who played. */
    get noPlayers() {
        return this.gamePlays.some(p => !p.who);
    }

    get hasCharts() {
        return this.gamePlays.length > 0;
    }

    /** "8.09 (1,234 ratings)"; the number alone when how many voted isn't known (the CSV export doesn't say). */
    withVotes(label, n, votes) {
        if (!n) return '';
        return votes ? format(label, { n: one(n), votes: count(votes) }) : one(n);
    }

    /** "2 h 34 min" */
    duration(minutes) {
        const m = Math.round(minutes);
        const h = Math.floor(m / 60);
        return [h ? format(this.labels.hours, { n: count(h) }) : '', m % 60 || !h ? format(this.labels.minutes, { n: m % 60 }) : ''].filter(Boolean).join(' ');
    }
}
