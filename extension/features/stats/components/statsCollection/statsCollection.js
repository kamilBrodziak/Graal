// <g-stats-collection>: the Stats page's Collection tab – what you have, had and want, how the collection grew (by
// purchase date), what it's made of (BGG's categories, mechanics and designers, decades, weight, playing time,
// ranks), how it fits the player counts you play at, your ratings against BGG's, and which games have an insert.
import { Component, format } from '../../../../core/ui/component/component.js';
import { features } from '../../../../app/reactive-state.js';
import { collectionCounts, playerFit, byWeight, ratingsVsBgg, topOf, byDecade, byPlayTime, bggRanks, insertCoverage } from '../../collection.js';
import { byPlayers } from '../../play-figures.js';
import { perYear } from '../../tally.js';
import { bggSync, syncNote } from '../../../../app/bgg-sync.js';
import { figures, count, columnsOf, modeOf, isShown, view, gameLink, boughtOn } from '../../stats-data.js';

const TOP = 10;
const tile = (id, k, v, s = '') => ({ id, k, v, s });
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–');
const one = n => Number(n || 0).toFixed(1);

export class StatsCollection extends Component {
    static css = false;
    static sheets = ['../stats.css'];

    get cards() {
        const all = [this.counts, this.growth, this.fit, this.weight, this.ratings, this.makeup, this.decades, this.playTime, this.ranks, features().inserts ? this.inserts : null].filter(Boolean);
        return all.filter(c => view.customize || isShown(c.id));
    }

    get noneShown() {
        return !this.cards.length;
    }

    get owned() {
        return figures().owned;
    }

    get lacksDetails() {
        return this.owned.some(g => !g.detailsAt);
    }

    /** Some owned games' weight, polls and time weren't read yet (without BGG sync the CSV export has them all). */
    get noDetails() {
        return this.lacksDetails && bggSync() ? this.labels.noDetails : '';
    }

    get noOwned() {
        return this.owned.length ? '' : this.labels.noOwned;
    }

    get counts() {
        const L = this.labels;
        const c = collectionCounts(figures().db);
        return {
            id: 'coll_counts',
            heading: L.counts,
            size: 'wide',
            cols: 6,
            tiles: [
                tile('games', L.games, count(c.games), format(L.played, { p: pct(c.played, c.games) })),
                tile('expansions', L.expansions, count(c.expansions)),
                tile('extras', L.extras, count(c.extras)),
                tile('preordered', L.preordered, count(c.preordered)),
                tile('prevowned', L.prevowned, count(c.prevowned)),
                tile('wishlist', L.wishlist, count(c.wishlist)),
            ],
        };
    }

    get growth() {
        const L = this.labels;
        const db = figures().db;
        const kept = Object.values(db.items || {}).filter(it => it.status?.own || it.status?.preordered || it.status?.prevowned);
        const modes = ['games', 'all'];
        const mode = modeOf('coll_growth', modes);
        const list = mode === 'games' ? kept.filter(it => it.type !== 'expansion') : kept;
        const rows = perYear(list, it => boughtOn(db, it));
        const undated = list.filter(it => !boughtOn(db, it)).length;
        return {
            id: 'coll_growth',
            heading: L.growth,
            hint: L.growthHint,
            modes: modes.map(id => ({ id, label: L[`growth_${id}`] })),
            mode,
            note: undated ? format(L.undated, { n: count(undated) }) : '',
            empty: rows.length ? '' : L.noDates,
            columns: columnsOf(rows, v => count(v)),
            size: 'wide',
        };
    }

    get fit() {
        const L = this.labels;
        const rows = playerFit(this.owned, byPlayers(figures().plays));
        const usual = [...rows].sort((a, b) => b.plays - a.plays)[0];
        return {
            id: 'coll_fit',
            heading: L.fit,
            hint: L.fitHint,
            empty: this.noOwned,
            note: [usual?.plays ? format(L.youPlayAt, { n: usual.n >= 8 ? `${usual.n}+` : usual.n }) : '', this.noDetails].filter(Boolean).join(' '),
            lists: [
                {
                    id: 'fit',
                    rows: rows
                        .filter(r => r.best || r.recommended || r.plays)
                        .map(r => ({
                            key: String(r.n),
                            name: this.countName(r.n),
                            sub: [format(L.recommended, { n: count(r.recommended) }), r.plays ? format(L.yourPlays, { n: count(r.plays) }) : ''].filter(Boolean).join(' · '),
                            value: r.best,
                            text: format(L.best, { n: count(r.best) }),
                        })),
                },
            ],
        };
    }

    countName(n) {
        return format(n >= 8 ? this.labels.playersMore : this.labels.playersN, { n });
    }

    get weight() {
        const L = this.labels;
        const rows = byWeight(this.owned, figures().counts);
        const name = r => `${one(r.from)}–${r.to > 5 ? '5.0' : one(r.to)}`;
        return {
            id: 'coll_weight',
            heading: L.weight,
            hint: L.weightHint,
            empty: this.noOwned,
            note: this.noDetails,
            lists: [
                {
                    id: 'weight',
                    rows: rows
                        .filter(r => r.games || r.plays)
                        .map(r => ({ key: String(r.from), name: name(r), sub: format(L.yourPlays, { n: count(r.plays) }), value: r.games, text: format(L.gamesN, { n: count(r.games) }) })),
                },
            ],
        };
    }

    get ratings() {
        const L = this.labels;
        const r = ratingsVsBgg(this.owned);
        return {
            id: 'coll_ratings',
            heading: L.ratings,
            hint: L.ratingsHint,
            empty: r.games.length ? '' : L.noRatings,
            tiles: [tile('mine', L.yourAverage, one(r.mine), format(L.rated, { n: count(r.games.length) })), tile('bgg', L.bggAverage, one(r.bgg))],
            cols: 2,
            lists: [
                {
                    id: 'apart',
                    head: L.apart,
                    rows: r.games.slice(0, TOP).map(g => ({
                        key: g.item.id,
                        name: g.item.name,
                        link: gameLink(g.item),
                        sub: format(L.vsBgg, { mine: g.mine, bgg: one(g.bgg) }),
                        value: Math.abs(g.diff),
                        text: `${g.diff > 0 ? '+' : '−'}${one(Math.abs(g.diff))}`,
                    })),
                },
            ],
        };
    }

    get makeup() {
        const L = this.labels;
        const all = ['categories', 'mechanics', 'designers', 'publishers'];
        // the CSV export has only the publishers: the others aren't offered while there's nothing in them
        const some = bggSync() ? all : all.filter(m => topOf(this.owned, m, 1).length);
        const modes = some.length ? some : all;
        const mode = modeOf('coll_makeup', modes);
        const rows = topOf(this.owned, mode, TOP);
        return {
            id: 'coll_makeup',
            heading: L.makeup,
            hint: L.makeupHint,
            modes: modes.map(id => ({ id, label: L[`makeup_${id}`] })),
            mode,
            note: rows.length && this.lacksDetails && !bggSync() ? syncNote('makeup', '') : '',
            empty: this.noOwned || (rows.length ? '' : syncNote('details', L.noDetailsYet)),
            lists: [{ id: mode, rows: rows.map(r => ({ key: r.key, name: r.key, value: r.value, text: format(L.gamesN, { n: count(r.value) }) })) }],
        };
    }

    get decades() {
        const L = this.labels;
        const rows = byDecade(this.owned);
        return {
            id: 'coll_decades',
            heading: L.decades,
            hint: L.decadesHint,
            note: this.owned.some(g => !g.yearFirst && !g.detailsAt) ? syncNote('decades', L.noDetails) : '',
            empty: this.noOwned,
            columns: rows.map(r => ({ key: r.key, label: `${r.key}s`, value: r.value, short: count(r.value), text: `${r.key}s: ${count(r.value)}` })),
        };
    }

    get playTime() {
        const L = this.labels;
        const rows = byPlayTime(this.owned);
        const name = (r, i) => (r.upTo === Infinity ? format(L.over, { n: rows[i - 1].upTo }) : format(L.upTo, { n: r.upTo }));
        return {
            id: 'coll_time',
            heading: L.playTime,
            hint: L.playTimeHint,
            empty: this.noOwned,
            note: this.noDetails,
            lists: [
                {
                    id: 'time',
                    rows: rows
                        .map((r, i) => ({ ...r, i }))
                        .filter(r => r.value)
                        .map(r => ({ key: String(r.upTo), name: name(r, r.i), value: r.value, text: format(L.gamesN, { n: count(r.value) }) })),
                },
            ],
        };
    }

    get ranks() {
        const L = this.labels;
        const r = bggRanks(this.owned, TOP);
        return {
            id: 'coll_ranks',
            heading: L.ranks,
            hint: L.ranksHint,
            empty: r.ranked ? '' : bggSync() ? L.noRanks : L.noRanksCsv,
            tiles: [tile('top100', L.top100, count(r.top100)), tile('top500', L.top500, count(r.top500)), tile('top1000', L.top1000, count(r.top1000))],
            lists: [
                {
                    id: 'best',
                    head: L.bestRanked,
                    rows: r.best.map(x => ({ key: x.item.id, name: x.item.name, link: gameLink(x.item), value: 1 / x.rank, text: `#${count(x.rank)}` })),
                },
            ],
        };
    }

    get inserts() {
        const L = this.labels;
        const f = figures();
        const c = insertCoverage(this.owned, f.hasInsert, f.counts);
        return {
            id: 'coll_inserts',
            heading: L.inserts,
            hint: L.insertsHint,
            empty: this.noOwned,
            tiles: [tile('with', L.withInsert, count(c.with), format(L.ofGames, { n: count(c.of) })), tile('share', L.share, pct(c.with, c.of))],
            cols: 2,
            lists: [
                {
                    id: 'missing',
                    head: L.missingHead,
                    rows: c.missing.slice(0, TOP).map(x => ({ key: x.item.id, name: x.item.name, link: gameLink(x.item), value: x.plays, text: format(L.playsN, { n: count(x.plays) }) })),
                },
            ],
        };
    }
}
