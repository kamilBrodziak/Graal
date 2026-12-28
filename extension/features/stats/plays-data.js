// Stats › Plays · what its components share: the view state kept while the app is open (the search, the columns'
// filters and sort, the open rows) and the rows worked out from bgg.json's plays once per data version
// (features/games/play-results.js: who won, who's who).
import { reactive } from '../../core/vendor/reactivity.js';
import { rs, dataVersion } from '../../app/reactive-state.js';
import { norm } from '../games/bgg.js';
import { raw, playPeople } from '../games/games-data.js';
import { playResult } from '../games/play-results.js';

/** How many rows show at first, and how many more each time. */
const PAGE = 100;
/** How a play ended, in the filter's order (their labels: state_<id> in playsTable.labels.json). */
export const STATES = ['won', 'lost', 'winner', 'none', 'unfinished'];

const noFilters = () => ({ result: [], players: [], from: '', to: '', game: '' });

export const view = reactive({
    q: '',
    sort: 'date',
    desc: true,
    /** the column whose menu is open */
    menu: null,
    filters: noFilters(),
    /** open rows (play ids) */
    open: new Set(),
    shown: PAGE,
});

/** Another search or filter starts from the first rows again. */
export function setFilters(changes) {
    Object.assign(view.filters, changes);
    view.shown = PAGE;
}
export const clearFilters = () => setFilters(noFilters());
export const showMore = () => (view.shown += PAGE);

export function search(q) {
    view.q = q;
    view.shown = PAGE;
}

/** Only a game's plays (nothing else filtered). */
export function onlyGame(id) {
    search('');
    setFilters({ ...noFilters(), game: id });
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

const playerNames = r => r.who.map(w => w.person.name).join(', ');

const SORTS = {
    game: (a, b) => a.play.name.localeCompare(b.play.name),
    date: (a, b) => (a.play.date || '').localeCompare(b.play.date || '') || Number(a.play.id) - Number(b.play.id) || 0,
    result: (a, b) => STATES.indexOf(a.result.state) - STATES.indexOf(b.result.state),
    players: (a, b) => (a.play.players || 0) - (b.play.players || 0) || playerNames(a).localeCompare(playerNames(b)),
    time: (a, b) => (a.play.length || 0) - (b.play.length || 0),
    place: (a, b) => (a.play.location || '').localeCompare(b.play.location || ''),
};

/** The plays the search and the filters leave, sorted (the newest first between equal ones). */
export function rows() {
    const f = view.filters;
    const words = norm(view.q).split(' ').filter(Boolean);
    const date = r => r.play.date || '';
    return allRows()
        .filter(
            r =>
                words.every(w => r.words.includes(w)) &&
                (!f.game || r.play.gameId === f.game) &&
                (!f.result.length || f.result.includes(r.result.state)) &&
                f.players.every(id => r.who.some(w => w.person.id === id)) &&
                (!f.from || date(r) >= f.from) &&
                (!f.to || (date(r) && date(r) <= f.to))
        )
        .sort((a, b) => (view.desc ? -1 : 1) * SORTS[view.sort](a, b) || SORTS.date(b, a));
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

/** How many plays ended each way: { won: 12, … }. */
export function stateCounts() {
    const out = {};
    for (const r of allRows()) out[r.result.state] = (out[r.result.state] || 0) + 1;
    return out;
}

/** A game's name by its id, as its plays have it. */
export const gameName = id => allRows().find(r => r.play.gameId === id)?.play.name || id;
