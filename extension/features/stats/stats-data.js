// Stats page · what its components share: the tabs (Spending only while Orders & prices is on), the view state kept
// while the app is open (the tab, Customize, each card's mode), the cards you turned off (settings.json `statsHidden`)
// and your target price per play (`statsPlayTarget`), and the figures worked out from bgg.json once per data version
// and currency (spending.js, value.js, play-figures.js, collection.js; app/reactive-state.js dataVersion).
import { reactive } from '../../core/vendor/reactivity.js';
import { state, saveSettings, priceConverter } from '../../app/state.js';
import { rs, dataVersion, features, priv } from '../../app/reactive-state.js';
import { indexed } from '../games/lookup.js';
import { gameCost, formatMoney, bundleOfItem } from '../games/costs.js';
import { isUnder, standalonesOf } from '../games/family.js';
import { materials, showShipping, insertsFor } from '../games/games-data.js';
import { saleFigures } from '../earnings/earnings-data.js';
import { purchases } from './spending.js';
import { playList, countsByGame, minutesByGame } from './play-figures.js';
import { ownedGames } from './collection.js';

/** The page's tabs (their labels: tab_<id> in statsPage.labels.json); `on`: shown with these parts of Graal. */
export const TABS = [
    { id: 'spending', on: f => f.orders },
    { id: 'plays', on: () => true },
    { id: 'collection', on: () => true },
];

export const view = reactive({
    tab: '',
    /** Customize: every card shows, each with its switch */
    customize: false,
    /** card id -> its mode (Years / Months, per play / per hour…) */
    modes: {},
});

/** The tabs shown with the parts of Graal turned on. */
export const tabs = () => TABS.filter(t => t.on(features()));
/** The open tab (the first one shown when the one picked isn't). */
export const tabOf = () => tabs().find(t => t.id === view.tab)?.id || tabs()[0].id;

/* ---------- what you see: cards on or off, modes, the target ---------- */

const hiddenList = () => rs.settings.statsHidden || [];
/** A card you didn't turn off. */
export const isShown = id => !hiddenList().includes(id);
/** Show or hide a card (kept in settings.json). */
export function setShown(id, on) {
    const rest = hiddenList().filter(x => x !== id);
    rs.settings.statsHidden = on ? rest : [...rest, id];
    saveSettings();
}
/** Every card shows again. */
export function showAll() {
    rs.settings.statsHidden = [];
    saveSettings();
}
/** How many cards are turned off. */
export const hiddenCount = () => hiddenList().length;

/** A card's mode: the one picked, else its first. */
export const modeOf = (id, modes) => (modes.includes(view.modes[id]) ? view.modes[id] : modes[0]);
export const setMode = (id, mode) => (view.modes[id] = mode);

/** What a play may cost you (your currency; null: not set). */
export const playTarget = () => (Number(rs.settings.statsPlayTarget) > 0 ? Number(rs.settings.statsPlayTarget) : null);
export function setPlayTarget(v) {
    const n = Number(String(v).replace(',', '.'));
    rs.settings.statsPlayTarget = n > 0 ? n : null;
    saveSettings();
}

/* ---------- money ---------- */

/** The page's currency: your main one (Settings › Prices). */
export const currency = () => rs.settings.currency || 'PLN';
/** An amount as the page shows it: hidden while privacy is on. */
export const money = (amount, prefix = '') => priv(`${prefix}${formatMoney(amount, currency())}`);

/* ---------- the figures, once per data version ---------- */

let memo = { at: '', value: null };

/**
 * The figures the cards draw on: { db, plays, counts (plays per game: Sync's plays, else the collection's numplays),
 * minutes (per game), playsRead, owned (games), values (owned games' cost, plays, minutes: a game with the standalone
 * games you put under it as one), purchases }.
 */
export function figures() {
    const f = features();
    const at = `${dataVersion.value}|${currency()}|${f.orders}|${f.inserts}|${showShipping()}`;
    if (memo.at === at) return memo.value;
    const db = state.bgg;
    memo = { at, value: indexed(db, () => work(db, f.orders)) };
    return memo.value;
}

function work(db, prices) {
    const plays = playList(db);
    const playsRead = !!db?.plays;
    const counts = playsRead ? countsByGame(plays) : new Map(Object.values(db?.items || {}).map(it => [it.id, Number(it.numplays) || 0]));
    const minutes = minutesByGame(plays);
    const owned = ownedGames(db);
    const conv = priceConverter();
    const cur = currency();
    const ownedExp = e => !!e.status?.own;
    const here = g => !!g.inCollection && !!g.status?.own;
    const family = g => [g, ...standalonesOf(db, g.id).filter(here)];
    const sum = (g, m) => family(g).reduce((a, x) => a + (m.get(x.id) || 0), 0);
    const values = owned
        .filter(g => !isUnder(db, g, here))
        .map(g => ({
            item: g,
            cost: prices ? gameCost(db, g, cur, conv, materials(), ownedExp, { shipping: showShipping(), here }).total : 0,
            plays: sum(g, counts),
            minutes: sum(g, minutes),
        }));
    return {
        db,
        plays,
        playsRead,
        counts,
        minutes,
        owned,
        values,
        purchases: prices ? purchases(db, cur, conv) : [],
        // what you spent on sleeves and inserts for the games you have or had (Settings › Materials)
        materials: prices ? materialsSpent(db, cur, conv) : { sleeves: 0, insert: 0 },
        hasInsert: g => insertsFor(g).length > 0,
    };
}

function materialsSpent(db, cur, conv) {
    const out = { sleeves: 0, insert: 0 };
    const keptIt = it => !!(it.status?.own || it.status?.preordered || it.status?.prevowned);
    // a standalone game put under another counts in that game's cost
    const kept = Object.values(db?.items || {}).filter(it => it.type !== 'expansion' && keptIt(it) && !isUnder(db, it, keptIt));
    for (const g of kept) for (const p of gameCost(db, g, cur, conv, materials(), null, { here: keptIt }).parts) if (p.kind in out) out[p.kind] += p.amount;
    return out;
}

/** When a kept game or expansion came to you: its price's date (its bundle's when it's in one). */
export const boughtOn = (db, it) => (bundleOfItem(db, 'bgg', it.id)?.paid || it.paid)?.date || '';

/** Your sales' figures (Market › Sales), while Selling is on. */
export const sales = () => (features().sell ? saleFigures() : null);

/** A game's address on the Games page (its row open). */
export const gameLink = it => `#/games?show=bgg:${it.id}`;

/* ---------- shapes the cards draw ---------- */

/** A count as the page shows it (1 234). */
export const count = n => Number(n || 0).toLocaleString();
/** A month key ("2026-03") as its short name ("Mar"), a year's as it is. */
export const periodLabel = key => (key.length === 7 ? new Date(`${key}-15T12:00`).toLocaleDateString(undefined, { month: 'short' }) : key);
/** Rows per period -> a card's columns; `text` words a value (its title and the figure over it). */
export const columnsOf = (rows, text) => rows.map(r => ({ key: r.key, label: periodLabel(r.key), value: r.value, short: r.value ? text(r.value, true) : '', text: `${r.key}: ${text(r.value)}` }));
