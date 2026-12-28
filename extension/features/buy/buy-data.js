// Buy page · what its components share: the tabs (Missing expansions; Want to buy: features/posts), the view state kept while the
// app is open (the tab, the search, the open rows) and the rows worked out from bgg.json (missing.js), once per data
// version (app/reactive-state.js dataVersion: a sync or an edit elsewhere shows here) and Hide promos (settings.json
// `buyHidePromos`).
import { reactive } from '../../core/vendor/reactivity.js';
import { state } from '../../app/state.js';
import { rs, dataVersion } from '../../app/reactive-state.js';
import { missingExpansions, findMissing } from './missing.js';

/** The page's tabs (their labels: tab_<id> in buyPage.labels.json). */
export const TABS = ['expansions', 'want'];

export const view = reactive({
    tab: 'expansions',
    q: '',
    /** open rows (game ids) */
    open: new Set(),
});

let memo = { at: '', value: { games: [], unread: 0 } };

/** Promos left out (the find bar's Hide promos switch, kept in settings.json). */
export const hidePromos = () => rs.settings.buyHidePromos === true;

/** The owned games with the expansions you don't have, and how many owned games BGG's details weren't read for. */
export function missing() {
    const at = `${dataVersion.value}|${hidePromos()}`;
    if (memo.at !== at) memo = { at, value: missingExpansions(state.bgg, { promos: !hidePromos() }) };
    return memo.value;
}

/** A game's or an expansion's names the search looks in: BGG's, your edition's, games.json's. */
const namesOf = it => [it.name, ...Object.values(it.names || {}), ...Object.values(it.myNames || {}), ...Object.values(state.games?.[it.name]?.names || {})];

/** The rows the search leaves: { key, game, missing }. */
export const rows = () => findMissing(missing().games, view.q, namesOf).map(g => ({ key: g.game.id, ...g }));
