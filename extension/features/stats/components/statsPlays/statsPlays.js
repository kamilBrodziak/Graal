// <g-stats-plays>: the Stats page's Plays tab – your plays from BGG (↻ Sync reads them): how many, when (years,
// months, weekdays), the h-index and 5 / 10 / 25 / 100 plays, the most played games, new games per year, the games
// gathering dust, player counts and wins, places, and how long a play takes you against BGG's playing time. Before the
// plays are read only what their number per game tells shows.
import { Component, format } from '../../../../core/ui/component/component.js';
import { playTotals, playWeight, hIndex, mostPlayed, dusty, byPlayers, winsByPlayers, byLocation, byWeekday, newPerYear, lengthVsBgg } from '../../play-figures.js';
import { perYear, perMonth } from '../../tally.js';
import { figures, count, columnsOf, modeOf, isShown, view, gameLink } from '../../stats-data.js';
import { niceDate } from '../../../games/view.js';
import { syncNote } from '../../../../app/bgg-sync.js';

const TOP = 10;
const tile = (id, k, v, s = '') => ({ id, k, v, s });
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–');
const minutes = m => `${Math.round(m)} min`;

export class StatsPlays extends Component {
    static css = false;
    static sheets = ['../stats.css'];

    get cards() {
        const all = this.read
            ? [this.totals, this.overTime, this.hIndex, this.most, this.newGames, this.dusty, this.players, this.wins, this.weekdays, this.places, this.playLength]
            : [this.hIndex, this.most];
        return all.filter(c => view.customize || isShown(c.id));
    }

    get read() {
        return figures().playsRead;
    }

    get notRead() {
        return this.read ? '' : syncNote('plays', this.labels.notRead);
    }

    get noneShown() {
        return !this.cards.length;
    }

    get plays() {
        return figures().plays;
    }

    get noPlays() {
        return this.read && !this.plays.length ? this.labels.noPlays : '';
    }

    get db() {
        return figures().db;
    }

    nameOf(id) {
        return this.db.items?.[id]?.name || this.plays.find(p => p.gameId === id)?.name || id;
    }

    get totals() {
        const L = this.labels;
        const t = playTotals(this.plays);
        return {
            id: 'plays_totals',
            heading: L.totals,
            empty: this.noPlays,
            tiles: [
                tile('count', L.plays, count(t.count), format(L.onDays, { n: count(t.days) })),
                tile('time', L.time, t.minutes ? format(L.hours, { n: count(Math.round(t.minutes / 60)) }) : '–', t.minutes ? '' : L.noTime),
                tile('games', L.games, count(t.games), format(L.newThisYear, { n: count(t.newThisYear) })),
                tile('thisYear', L.thisYear, count(t.thisYear)),
                tile('wins', L.winRate, pct(t.won, t.withYou), t.withYou ? format(L.wonOf, { n: count(t.won), of: count(t.withYou) }) : L.noWins),
            ],
            cols: 5,
            size: 'wide',
        };
    }

    get overTime() {
        const L = this.labels;
        const modes = ['years', 'months'];
        const mode = modeOf('plays_time', modes);
        const rows = mode === 'months' ? perMonth(this.plays, p => p.date, playWeight) : perYear(this.plays, p => p.date, playWeight);
        return {
            id: 'plays_time',
            heading: L.overTime,
            modes: modes.map(id => ({ id, label: L[`mode_${id}`] })),
            mode,
            empty: this.noPlays,
            columns: columnsOf(rows, v => count(v)),
            size: 'wide',
        };
    }

    get hIndex() {
        const L = this.labels;
        const h = hIndex(figures().counts);
        return {
            id: 'plays_h',
            heading: L.hIndex,
            hint: L.hIndexHint,
            note: format(L.hIndexNote, { h: h.h }),
            tiles: [tile('h', L.h, count(h.h)), ...h.steps.map(s => tile(`at${s.n}`, format(L.atLeast, { n: s.n }), count(s.games), L.games_))],
            cols: 3,
        };
    }

    get most() {
        const L = this.labels;
        const rows = mostPlayed(figures().counts, TOP).filter(r => r.count > 0);
        return {
            id: 'plays_most',
            heading: L.most,
            empty: rows.length ? '' : L.noPlays,
            lists: [
                {
                    id: 'most',
                    rows: rows.map(r => {
                        const it = this.db.items?.[r.id];
                        return { key: r.id, name: this.nameOf(r.id), link: it ? gameLink(it) : '', value: r.count, text: count(r.count) };
                    }),
                },
            ],
        };
    }

    get newGames() {
        const L = this.labels;
        return {
            id: 'plays_new',
            heading: L.newGames,
            hint: L.newGamesHint,
            empty: this.noPlays,
            columns: columnsOf(newPerYear(this.plays), v => count(v)),
        };
    }

    get dusty() {
        const L = this.labels;
        const rows = dusty(this.db);
        return {
            id: 'plays_dusty',
            heading: L.dusty,
            hint: L.dustyHint,
            empty: rows.length ? '' : L.noDusty,
            note: rows.length > TOP ? format(L.andMore, { n: count(rows.length - TOP) }) : '',
            lists: [
                {
                    id: 'dusty',
                    rows: rows.slice(0, TOP).map(r => ({
                        key: r.item.id,
                        name: r.item.name,
                        link: gameLink(r.item),
                        sub: niceDate(r.last),
                        value: r.days,
                        text: format(L.yearsAgo, { n: (r.days / 365).toFixed(1) }),
                    })),
                },
            ],
        };
    }

    get players() {
        const L = this.labels;
        const rows = byPlayers(this.plays);
        return {
            id: 'plays_players',
            heading: L.players,
            empty: this.noPlays || (rows.length ? '' : L.noPlayers),
            lists: [{ id: 'players', rows: rows.map(r => ({ key: r.key, name: format(L.playersN, { n: r.key }), value: r.value, text: count(r.value) })) }],
        };
    }

    get wins() {
        const L = this.labels;
        const rows = winsByPlayers(this.plays);
        return {
            id: 'plays_wins',
            heading: L.wins,
            hint: L.winsHint,
            empty: this.noPlays || (rows.length ? '' : L.noWins),
            lists: [
                {
                    id: 'wins',
                    rows: rows.map(r => ({
                        key: r.key,
                        name: format(L.playersN, { n: r.key }),
                        sub: format(L.wonOf, { n: count(r.won), of: count(r.of) }),
                        value: r.of ? r.won / r.of : 0,
                        text: pct(r.won, r.of),
                    })),
                },
            ],
        };
    }

    get weekdays() {
        const L = this.labels;
        const names = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'short' }));
        const rows = byWeekday(this.plays);
        return {
            id: 'plays_weekdays',
            heading: L.weekdays,
            empty: this.noPlays,
            columns: rows.map(r => ({ key: String(r.key), label: names[r.key], value: r.value, short: r.value ? count(r.value) : '', text: `${names[r.key]}: ${count(r.value)}` })),
        };
    }

    get places() {
        const L = this.labels;
        const rows = byLocation(this.plays).slice(0, TOP);
        return {
            id: 'plays_places',
            heading: L.places,
            empty: this.noPlays || (rows.length ? '' : L.noPlaces),
            lists: [{ id: 'places', rows: rows.map(r => ({ key: r.key, name: r.key, value: r.value, text: count(r.value) })) }],
        };
    }

    get playLength() {
        const L = this.labels;
        const l = lengthVsBgg(this.db, this.plays);
        return {
            id: 'plays_length',
            heading: L.length,
            hint: L.lengthHint,
            empty: this.noPlays || (l.games.length ? '' : L.noTime),
            tiles: [tile('mine', L.yourPlay, minutes(l.mine)), tile('bgg', L.bggPlay, minutes(l.bgg))],
            cols: 2,
            lists: [
                {
                    id: 'length',
                    head: L.furthest,
                    rows: l.games.slice(0, TOP).map(g => ({
                        key: g.item.id,
                        name: g.item.name,
                        link: gameLink(g.item),
                        sub: format(L.vsBgg, { mine: minutes(g.mine), bgg: minutes(g.bgg) }),
                        value: g.ratio,
                        text: `${Math.round(g.ratio * 100)}%`,
                    })),
                },
            ],
        };
    }
}
