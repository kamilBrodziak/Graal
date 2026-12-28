// Stats › Plays · what its components share: the view state kept while the app is open (the search, the
// filters – plays-filters.js – and sort, the open rows) and the rows worked out from bgg.json's plays once per data version
// (features/games/play-results.js: who won, who's who).
import { reactive } from '../../core/vendor/reactivity.js';
import { rs, dataVersion } from '../../app/reactive-state.js';
import { norm } from '../games/bgg.js';
import { raw, playPeople } from '../games/games-data.js';
import { playResult } from '../games/play-results.js';
import { emptyFilters } from '../../core/filters.js';
import { FILTERS } from './filters.js';

/** How many rows show at first, and how many more each time. */
const PAGE = 100;

export const view = reactive({
    q: '',
    sort: 'date',
    desc: true,
    /** the column whose menu is open */
    menu: null,
    /** filter id -> its value (filters.js) */
    filters: emptyFilters(FILTERS),
    /** open rows (play ids) */
    open: new Set(),
    shown: PAGE,
});

/** Another search or filter starts from the first rows again. */
export const fromFirst = () => (view.shown = PAGE);
export const showMore = () => (view.shown += PAGE);

export function search(q) {
    view.q = q;
    fromFirst();
}

let memo = { at: '', rows: [] };

/**
 * Every play: { key, play, item (the game when it's in your collection), result (play-results.js), who (its players
 * with `person`), words (what the search looks in) }.
 */
export function allRows() {
    const at = `${dataVersion.value}|${rs.settings.bggUsername || ''}`;
    if (memo.at === at) return memo.rows;
    const db = raw();
    const people = playPeople();
    const rows = Object.values(db.plays?.items || {}).map(play => {
        const item = db.items[play.gameId] || null;
        const who = (play.who || []).map(w => ({ ...w, person: people.of(w) }));
        const words = [play.name, item?.name, ...Object.values(item?.names || {}), play.location, play.comment, ...who.flatMap(w => [w.person.name, w.username])];
        return { key: play.id, play, item, result: playResult(play, item, people), who, words: norm(words.filter(Boolean).join(' ')) };
    });
    memo = { at, rows };
    return rows;
}

/** The people in your plays, the ones in most of them first: [{ id, name, count }]. */
export function playersList() {
    const by = new Map();
    for (const r of allRows())
        for (const { person } of r.who) {
            if (!person.id) continue;
            const row = by.get(person.id) || { id: person.id, name: person.name, count: 0 };
            by.set(person.id, row);
            row.count++;
        }
    return [...by.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
