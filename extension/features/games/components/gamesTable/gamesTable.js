// <g-games-table>: the open tab's table – the column headers, a row per game (searched, filtered and sorted by the
// columns), the expansions whose game is in another tab; on Universal upgrades the upgrades and the form for a new one.
import { Component, format } from '../../../../core/ui/component/component.js';
import { computed } from '../../../../core/vendor/reactivity.js';
import { live } from '../../../../app/reactive-state.js';
import { norm, extrasOf, mainStatus } from '../../bgg.js';
import { tabOf, view, columns, gridColumns } from '../../view.js';
import { FILTERS, passes } from '../../filters.js';
import { filtersOn, gameFacts, itemFacts } from '../../games-filters.js';
import { raw, tabGames, kidsOf, paidOf, looseHere, costOf, insertsFor } from '../../games-data.js';

/** The tab's rows: { games, rows, orphans, info, empty }; labels: the component's. */
function tableOf(labels) {
    const db = raw();
    const when = iso => (iso ? new Date(iso).toLocaleString() : labels.never);
    const words = norm(view.q).split(' ').filter(Boolean);
    const match = it => words.every(w => norm([it.name, ...Object.values(it.names || {})].join(' ')).includes(w));
    const on = filtersOn();

    if (tabOf().universal) {
        // your own upgrades for no game in particular; every model can pick them as upgrades
        let ups = extrasOf(db, null)
            .map(live)
            .filter(x => match(x) && passes(view.filters, on, itemFacts(x, 'extra')));
        ups.sort((a, b) => (view.desc ? -1 : 1) * a.name.localeCompare(b.name));
        return {
            games: [],
            rows: ups.map(x => ({ key: `u:${x.id}`, item: x, kind: 'universal' })),
            orphans: [],
            info: labels.universalInfo,
            empty: ups.length ? '' : labels.noneYet,
        };
    }

    const games = tabGames();
    let shown = games;
    if (words.length) shown = shown.filter(g => match(g) || kidsOf(g).some(match));
    if (on.length) shown = shown.filter(g => passes(view.filters, on, gameFacts(g)));
    const designer = it => (it.designers || [])[0] || '\uffff';
    const byName = (a, b) => a.name.localeCompare(b.name);
    const key = {
        name: {
            name: byName,
            year: (a, b) => (a.year || 0) - (b.year || 0),
            plays: (a, b) => (a.numplays || 0) - (b.numplays || 0),
            designer: (a, b) => designer(a).localeCompare(designer(b)),
        }[view.gameSort],
        status: (a, b) => mainStatus(a).rank - mainStatus(b).rank,
        // the one picked in the column's menu first, the other between games that tie
        rating: (a, b) => {
            const mine = (a.rating || 0) - (b.rating || 0);
            const bgg = (a.ratings?.average || 0) - (b.ratings?.average || 0);
            return view.ratingSort === 'bgg' ? bgg || mine : mine || bgg;
        },
        bought: (a, b) => (paidOf(a)?.date || '').localeCompare(paidOf(b)?.date || ''),
        insert: (a, b) => insertsFor(a).length - insertsFor(b).length,
        total: (a, b) => costOf(a).total - costOf(b).total,
    }[columns().some(c => c.id === view.sort) ? view.sort : 'name'];
    shown = [...shown].sort((a, b) => (view.desc ? -1 : 1) * (key(a, b) || byName(a, b)));

    // expansions in this status whose base game isn't in this tab (counted in the tab's total); a filter about games
    // (players, plays, an insert…) leaves them out
    const orphans = on.every(id => FILTERS[id].own) ? looseHere().filter(e => (!words.length || match(e)) && passes(view.filters, on, itemFacts(e, 'bgg'))) : [];
    return {
        games,
        rows: shown.map(g => ({ key: `g:${g.id}`, item: g, kind: 'game' })),
        orphans: orphans.map(e => ({ key: `l:${e.id}`, item: e, kind: 'loose' })),
        info: format(labels.info, { shown: shown.length, total: games.length, api: when(db.lastApi), csv: when(db.lastCsv) }),
        empty: shown.length || orphans.length ? '' : labels.nothing,
    };
}

export class GamesTable extends Component {
    table = computed(() => tableOf(this.labels));

    /** The columns' widths for the header and the rows (games.css): the ones of the parts turned on. */
    get gridStyle() {
        return `--gGamesCols: ${gridColumns()}`;
    }

    get universal() {
        return tabOf().universal;
    }
}
