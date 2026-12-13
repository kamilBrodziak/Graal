// <g-games-table>: the open tab's table – the column headers, a row per game (searched, filtered and sorted by the
// columns), the expansions whose game is in another tab; on Universal upgrades the upgrades and the form for a new one.
import { Component, format } from '../../../../core/ui/component/component.js';
import { computed } from '../../../../core/vendor/reactivity.js';
import { live } from '../../../../app/reactive-state.js';
import { norm, extrasOf, mainStatus, statusList } from '../../bgg.js';
import { bundlesOf } from '../../costs.js';
import { tabOf, view, lacks, columns, usable, gridColumns } from '../../view.js';
import { raw, tabGames, kidsOf, lacksHere, paidOf, looseIn, costOf, tabStats, insertsFor } from '../../games-data.js';

/** The tab's rows: { games, rows, orphans, info, empty }; labels: the component's. */
function tableOf(labels) {
    const db = raw();
    const when = iso => (iso ? new Date(iso).toLocaleString() : labels.never);
    const words = norm(view.q).split(' ').filter(Boolean);
    const match = it => words.every(w => norm([it.name, ...Object.values(it.names || {})].join(' ')).includes(w));
    const lackingAny = (items, bundles, what) => items.some(it => lacksHere(it, what)) || bundles.some(b => lacks(b, what));
    // Without / With: the game or anything bought for it (its expansions, your entries, bundles) lacks a purchase date
    // (the Bought filter) or a price (the Total filter) – both filters together find what lacks both
    const has = (items, bundles, what, v) => (v === 'without' ? lackingAny(items, bundles, what) : !lackingAny(items, bundles, what));
    const boughtOk = (items, bundles) => {
        const v = view.filters.bought;
        return !v || !tabOf().tiles || has(items, bundles, 'date', v);
    };
    /** The Total filter's Without / With price (over / under the average need a game's total: totalOk). */
    const priced = (items, bundles) => {
        const v = view.filters.total;
        return !['with', 'without'].includes(v) || !tabOf().tiles || has(items, bundles, 'price', v);
    };

    if (tabOf().universal) {
        // your own upgrades for no game in particular; every model can pick them as upgrades
        let ups = extrasOf(db, null)
            .map(live)
            .filter(x => match(x) && boughtOk([x], []) && priced([x], []));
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
    const ids = new Set(games.map(g => g.id));
    const byAverage = tabOf().tiles && ['over', 'under'].includes(view.filters.total);
    const avg = byAverage ? tabStats().average : 0;
    const totalOk = c => (view.filters.total === 'over' ? c.total > avg : c.count > 0 && c.total <= avg);
    const bundlesFor = g => (tabOf().edit ? bundlesOf(db, g.id) : []);
    let shown = games;
    if (words.length) shown = shown.filter(g => match(g) || kidsOf(g).some(match));
    if (view.filters.status.length) shown = shown.filter(g => statusList(g).some(s => view.filters.status.includes(s.key)));
    shown = shown.filter(g => boughtOk([g, ...kidsOf(g)], bundlesFor(g)) && priced([g, ...kidsOf(g)], bundlesFor(g)));
    if (view.filters.insert && usable('insert')) shown = shown.filter(g => !!insertsFor(g).length === (view.filters.insert === 'yes'));
    if (byAverage) shown = shown.filter(g => totalOk(costOf(g)));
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

    // expansions in this status whose base game isn't in this tab (counted in the tab's total)
    const orphans =
        (view.filters.insert && usable('insert')) || byAverage || view.filters.status.length ? [] : looseIn(ids).filter(e => (!words.length || match(e)) && boughtOk([e], []) && priced([e], []));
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
