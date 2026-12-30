// Games page · what its components share (it was the `page` object of the old page parts): which tab an item counts
// in, what it was paid, the View switches, materials, costs and the tab's figures, saving. Costs and figures run on
// the raw data and read `dataVersion` (app/reactive-state.js), so components showing them re-render after any change.
import { state, saveBgg, saveSettings, priceConverter, ensureRates } from '../../app/state.js';
import { rs, dataVersion, bumpData, toRaw, live, features, priv } from '../../app/reactive-state.js';
import { autosave } from '../../core/data/autosave.js';
import { extrasOf } from './bgg.js';
import { boughtOf, boughtTimes, leftOf, piecesIn } from './pieces.js';
import { countedExpansions, standalonesOf, isUnder, homeOf, parentOf, needsNoSleeves } from './family.js';
import { gameCost, costStats, countedCost, priced, effectivePrice, bundlesOf, bundleOfItem, formatMoney } from './costs.js';
import { shippingShare } from '../orders/data.js';
import { peopleOf } from './play-results.js';
import { dataProblems } from './problems.js';
import { TABS, tabOf, view, lacks, modelsFor } from './view.js';
import { reactive } from '../../core/vendor/reactivity.js';
import { startReading } from './cards-sync.js';
import { cardGroups as groupCards } from './cards.js';
import { currentLanguage, format, moduleLabels } from '../../core/ui/component/labels.js';
import { toast } from '../../core/ui/dom.js';
import { insertsOfGame, counts, kindOf as insertKind, insertCost } from '../inserts/insert.js';
import { perKgOf } from '../filaments/filaments.js';

const labels = await moduleLabels(import.meta.url);

/** bgg.json's data, raw (for pure modules and lookups); a render that reads it re-renders after any change (dataVersion). */
export const raw = () => (dataVersion.value, state.bgg);

/** Values worked out from the raw data: recomputed once per data version (and per currency / tab). */
const memo = new Map();
let memoAt = '';
function cached(key, fn) {
    const at = `${dataVersion.value}|${view.currency}|${view.tab}`;
    if (at !== memoAt) {
        memo.clear();
        memoAt = at;
    }
    if (!memo.has(key)) memo.set(key, fn());
    return memo.get(key);
}

/** Who's who in your plays (play-results.js): you are the player with your BGG username. */
export const playPeople = () => {
    const me = rs.settings.bggUsername || '';
    return cached(`people:${me}`, () => peopleOf(Object.values(raw().plays?.items || {}), me));
};

/* ---------- items ---------- */

/** An item's kind in orders and bundles: your own entry ("extra") or a BGG one. */
export const kindOf = it => (toRaw(raw().extras?.[it.id]) === toRaw(it) ? 'extra' : 'bgg');
/** An item's kind in orders, bundles included. */
export const orderKind = it => (toRaw(raw().bundles?.[it.id]) === toRaw(it) ? 'bundle' : kindOf(it));
export const isExtra = it => kindOf(it) === 'extra';
export const isBundle = it => orderKind(it) === 'bundle';
/** Its picture (`small`: the thumbnail first); your own entry has its game's. */
export const pictureOf = (it, small = false) => {
    const x = isExtra(it) ? rs.bgg.items[it.baseId] : it;
    return (small ? x?.thumbnail || x?.image : x?.image || x?.thumbnail) || '';
};
/** What dates / prices an item: its bundle's paid when it's in one. */
export const paidOf = it => bundleOfItem(raw(), kindOf(it), it.id)?.paid || it.paid;
export const lacksHere = (it, what) => lacks({ paid: paidOf(it) }, what);
/** A game's / expansion's name in a language: yours (games.json for a game, myNames for an expansion) or BGG's. */
export const localName = (it, lang) => (it.type === 'expansion' ? it.myNames?.[lang] : state.games[it.name]?.names?.[lang]) || it.names?.[lang] || '';
/** The bundles bought for a game (one price for several of its items), reactive. */
export const bundlesOfGame = g => bundlesOf(raw(), g.id).map(live);

/** What an item is, as a label key (kind_<key> in a component's labels): universal / yourUpgrade / yourExpansion /
 * expansion / standalone (a game put under another) / baseGame. extra: it's your own entry. */
export const kindKey = (it, extra) =>
    extra
        ? it.baseId === null
            ? 'universal'
            : it.kind === 'upgrade'
              ? 'yourUpgrade'
              : 'yourExpansion'
        : it.type === 'expansion'
          ? 'expansion'
          : parentOf(raw(), toRaw(it))
            ? 'standalone'
            : 'baseGame';

/** Every BGG item, reactive (the list re-reads when one is added or removed). */
export const allItems = () => Object.values(rs.bgg.items);
/** A game counts in the open tab (family.js `here`). */
export const gameHere = g => !!g?.inCollection && tabOf().test(g);
/** Every game (not expansion) of the open tab, the ones put under another game too. */
export const tabAllGames = () => allItems().filter(it => it.type !== 'expansion' && tabOf().test(it));
/** The open tab's games with a row of their own: a game put under another one that's here shows in its row. */
export const tabGames = () => tabAllGames().filter(g => !isUnder(raw(), toRaw(g), gameHere));

/* ---------- which tab an item counts in ---------- */
// every item counts in exactly one tab, its own status's: an expansion with its game when both are in the
// tab, else on its own ("expansions whose game is in another tab"); your own upgrades go with their game, but the
// pieces of them you sold (pieces.js)
export const expInTab = e => tabOf().test(e);
/** The pieces of your own entry that count in this tab, { left, gone, n }: of a universal upgrade, on its own tab, the ones you still have. */
export const piecesHere = x => {
    const db = raw();
    const it = toRaw(x);
    if (!tabOf().universal) return piecesIn(db, it, y => tabOf().test(y));
    const left = x.baseId ? 0 : leftOf(db, it.id);
    return { left, gone: 0, n: left };
};
/** How many you got in all, sold ones too. */
export const piecesOf = x => boughtOf(raw(), toRaw(x));
/** The times it was bought before the purchase its price is of: [{ at, n, paid, order }]. */
export const boughtBefore = x => (isBundle(x) ? [] : boughtTimes(raw(), toRaw(x)).slice(0, -1));
/** Your own entries for a game (null: for any game) with pieces in this tab. */
const extrasHere = baseId => extrasOf(raw(), baseId).filter(x => piecesHere(x).n > 0);
/** An item's pieces here when it's your own entry (BGG's are where BGG says). */
const ownPieces = it => (isExtra(it) ? piecesHere(it) : undefined);
/** Your universal upgrades you still have, reactive (the tab of theirs). */
export const universalsHere = () => extrasHere(null).map(live);
/** How many of them you still have some of, whatever tab is open (its tab's count). */
export const universalCount = () => extrasOf(raw(), null).filter(x => leftOf(raw(), x.id)).length;
/** The tab's expansions and entries of yours whose game isn't in it. An expansion's game: the one they count under (family.js homeOf) is none of the tab's games
 * – those put under another game too, whose expansions show in that game's row. */
export const looseHere = () => {
    const ids = new Set(tabAllGames().map(g => g.id));
    const exps = allItems().filter(it => it.type === 'expansion' && it.inCollection && expInTab(it) && !ids.has(homeOf(raw(), toRaw(it), gameHere)));
    const own = tabOf().universal ? [] : Object.values(rs.bgg.extras || {}).filter(x => !ids.has(x.baseId) && piecesHere(x).n > 0);
    return [...exps, ...own];
};
/** A game's expansions in this tab (oldest first): the ones counting under it. */
export const expsOf = g =>
    countedExpansions(raw(), g.id, gameHere)
        .filter(expInTab)
        .sort((a, b) => (a.year || 0) - (b.year || 0) || a.name.localeCompare(b.name))
        .map(live);
/** A game's expansions in this tab and your own entries for it. */
export const ownKidsOf = g => [...expsOf(g), ...extrasHere(g.id).map(live)];
/** The standalone games put under a game that count in this tab, reactive. */
export const standalonesHere = g => standalonesOf(raw(), g.id).filter(gameHere).map(live);
/** Everything a game's row holds: its expansions and entries, and each game put under it with its own. */
export const kidsOf = g => [...ownKidsOf(g), ...standalonesHere(g).flatMap(s => [s, ...ownKidsOf(s)])];
/** The bundles of a game and of the games put under it, reactive. */
export const familyBundles = g => [g, ...standalonesHere(g)].flatMap(bundlesOfGame);

/* ---------- View switches, materials ---------- */
// Settings › Materials, in the default currency; converted to the page currency with today's rate.
// the Sleeves / Inserts switches (View menu) leave them out of the open game and every total
export const showSleeves = () => rs.settings.gamesSleeves !== false;
export const showInserts = () => rs.settings.gamesInserts !== false;
// shipping is the order's: off by default (prices without it); on: each item's equal share, read-only
export const showShipping = () => rs.settings.gamesShipping === true;
export const materials = () => ({
    currency: state.settings.currency || 'PLN',
    sleeves: showSleeves() ? state.settings.sleeves || [] : [],
    // the price of what its insert was printed with
    filamentPerKg: g => {
        const u = showInserts() && usedInsert(g);
        return u ? perKgOf(state.settings, u.model || u.insert) : 0;
    },
    insertGrams: g => gramsOf(usedInsert(g)),
    // a bought insert: its price (the Inserts switch off: nothing)
    insertPrice: g => {
        const u = showInserts() && usedInsert(g);
        return u?.insert && insertKind(u.insert) === 'buy' ? insertCost(u.insert) : null;
    },
});
/** Models of a game with a filament amount (the ones an insert's cost can come from). */
export const withFilament = g => modelsFor(g).filter(m => Number(m.stats?.filament) > 0);
/** The model whose insert you use for a game: the one you picked, else the most recently changed. */
export function insertModelOf(g) {
    const ms = withFilament(g);
    return ms.find(m => m.id === g.insertModel) || ms.sort((a, b) => (b.updatedLocal || '').localeCompare(a.updatedLocal || ''))[0] || null;
}
/** Other people's inserts for a game (the Inserts page; none while Models is turned off), reactive. */
export const othersFor = g => (features().models ? insertsOfGame(rs.inserts.inserts, g.id) : []);
/** Every insert for a game: your models and other people's inserts (the ✓ column, its filter and sort). */
export const insertsFor = g => [...modelsFor(g), ...othersFor(g)];
/** The `insertModel` value that picks someone else's insert for a game's cost. */
export const insertPick = ins => `ins:${ins.id}`;
/**
 * The insert a game's total counts: the one you picked (a model of yours, or someone else's insert you printed or
 * bought), else your most recently changed model with filament, else the last of the others' you have.
 * -> { model } | { insert } | null
 */
export function usedInsert(g) {
    const pick = String(g.insertModel || '');
    const others = othersFor(g).filter(counts);
    const picked = pick.startsWith('ins:') && others.find(i => i.id === pick.slice(4));
    if (picked) return { insert: picked };
    const m = insertModelOf(g);
    if (m) return { model: m };
    const last = others.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
    return last ? { insert: last } : null;
}
/** The grams of filament an insert used (a model of yours, or someone else's printed one). */
export function gramsOf(u) {
    if (u?.model) return Number(u.model.stats?.filament) || 0;
    if (u?.insert && insertKind(u.insert) === 'print') return Number(u.insert.grams) || 0;
    return 0;
}

/* ---------- card counts ---------- */

/** An item needs no sleeves: marked itself, or its game is (family.js). */
export const sleeveless = it => needsNoSleeves(raw(), toRaw(it), gameHere);

/** The lists Card counts… can read, any of them together: tabs of the page (view.js TABS). */
export const CARD_LISTS = ['own', 'preordered', 'prevowned', 'wishlist'];
const saveLists = autosave(saveSettings);
/** The lists picked (settings.json cardsFrom). */
export const cardLists = () => CARD_LISTS.filter(id => rs.settings.cardsFrom.includes(id));
export function pickCardList(id, on) {
    const now = cardLists().filter(x => x !== id);
    rs.settings.cardsFrom = on ? [...now, id] : now;
    saveLists();
}
/** What's in these lists, by the game whose Card Sets page has it (cards.js). */
export const cardGroups = ids =>
    groupCards(
        raw(),
        ids.map(id => TABS.find(t => t.id === id).test)
    );

/** Read the card counts of these groups from BGG, page by page in a tab of its own (cards/). again: what was read before too. */
export async function readCards(groups, again = false) {
    try {
        const n = await startReading(groups, { profile: state.profile, lang: currentLanguage(), again });
        if (!n) toast(labels.nothingToRead);
    } catch (e) {
        console.error('Graal: reading card counts', e);
        toast(e.name === 'OldBackground' ? labels.reloadGraal : format(labels.cantRead, { error: e.message }), 'error');
    }
}

/* ---------- costs ---------- */
// each price is converted with the NBP rate of its purchase date (fetched once per date, rates.json);
// until a rate is known the Settings rate is used and the amount is marked "≈"
export const currencies = () => [...new Set([...(rs.settings.currencies || ['PLN']), view.currency])];
export const approx = exact => (exact ? '' : '≈ ');
/** An amount as the page shows it ("≈ 41,20 PLN" with `prefix` "≈ "): hidden while privacy is on. */
export const money = (amount, currency, prefix = '') => priv(`${prefix}${formatMoney(amount, currency)}`);

/** A game with its expansions, upgrades, bundles, sleeves and insert in the page currency. */
export const costOf = g =>
    cached(`g:${g.id}`, () => gameCost(raw(), toRaw(g), view.currency, priceConverter(), materials(), expInTab, { shipping: showShipping(), here: gameHere, pieces: piecesHere }));

/** One item on its own (its game is in another tab, a universal upgrade): its price + shipping, of the pieces here. */
export function itemCost(it) {
    dataVersion.value;
    const r = countedCost(raw(), kindOf(it), toRaw(it), view.currency, priceConverter(), { shipping: showShipping(), pieces: ownPieces(it) });
    return r && { total: r.value, exact: r.exact };
}

/** The tab's cost figures (the tiles, the Total filter's average, the open game's rank). */
export const tabStats = () =>
    cached('stats', () => {
        const games = tabGames().map(toRaw);
        const st = costStats(raw(), games, view.currency, priceConverter(), materials(), {
            expansionFilter: expInTab,
            loose: looseHere().map(it => ({ it: toRaw(it), pieces: ownPieces(it) })),
            shipping: showShipping(),
            here: gameHere,
            pieces: piecesHere,
        });
        // as the tab's own count: a game put under another one too
        return { ...st, games: tabAllGames().length };
    });

/**
 * An item's price in the page currency when it was paid in another: { amount: "≈ 41,20 zł", exact: an NBP rate (else
 * the Settings rate), rateDate: the NBP rate's date ("" for today's) }, else null.
 */
export function converted(it) {
    dataVersion.value;
    const p = it.paid;
    const cur = (p?.currency || 'PLN').toUpperCase();
    if (!priced(p) || cur === view.currency) return null;
    const r = priceConverter()(effectivePrice(p).total, p.currency, view.currency, p.date);
    const eff = p.date ? state.rates?.asked?.[p.date] : '';
    return {
        amount: money(r.value, view.currency, approx(r.exact)),
        exact: r.exact,
        rateDate: eff || p.date || '',
    };
}

/**
 * What a game's total is made of (its Total tab): the parts by kind, the discounts already taken off the prices,
 * the shipping counted, how it compares with the tab, and the plays it's divided by (with the games put under it).
 */
export function breakdown(g) {
    return cached(`b:${g.id}`, () => {
        const c = costOf(g);
        const conv = priceConverter();
        const db = raw();
        const of = x => [[toRaw(x), 'bgg'], ...expsOf(x).map(e => [toRaw(e), 'bgg']), ...extrasHere(x.id).map(e => [e, 'extra']), ...bundlesOf(db, x.id).map(b => [b, 'bundle'])];
        const bought = [g, ...standalonesHere(g)].flatMap(of).filter(([it]) => priced(it.paid));
        const sum = f => bought.reduce((a, [it, kind]) => a + f(it, kind) * (kind === 'extra' ? piecesHere(it).n / piecesOf(it) : 1), 0);
        const inCur = (amount, it) => conv(amount, it.paid.currency, view.currency, it.paid.date).value;
        const discount = sum(it => inCur(effectivePrice(it.paid).discount, it));
        const shipping = showShipping()
            ? sum((it, kind) => {
                  const sh = shippingShare(db, kind, it.id);
                  return sh ? conv(sh.amount, sh.currency, view.currency, sh.date).value : 0;
              })
            : 0;
        const st = tabStats();
        const ranked = tabGames()
            .map(x => costOf(x).total)
            .filter(t => t > 0)
            .sort((a, b) => b - a);
        return {
            ...c,
            plays: [g, ...standalonesHere(g)].reduce((a, x) => a + (Number(x.numplays) || 0), 0),
            discount,
            shipping,
            average: st.priced ? st.average : 0,
            rank: c.total > 0 ? ranked.indexOf(c.total) + 1 : 0,
            ranked: ranked.length,
        };
    });
}

/** The problems about orders, bundles and prices: not listed while Orders & prices is turned off (Settings › Features). */
const ORDER_PROBLEMS = new Set(['bundle-missing-item', 'bundle-without-game', 'order-missing-item', 'item-in-two-orders', 'missing-order']);
/** What the ⚠ Problems tab lists (problems.js), of the parts turned on. */
export const problems = () => {
    const orders = features().orders;
    return cached(`problems:${orders}`, () => dataProblems(raw()).filter(p => orders || !ORDER_PROBLEMS.has(p.kind)));
};

/* ---------- saving, rates ---------- */

/** Save bgg.json soon (edits come in bursts); a save's merge changes the raw data, so derived values update. */
export const persist = autosave(async () => {
    await saveBgg();
    bumpData();
});

/** The exchange rates' state for the page's note (reactive): '' | 'checking' | 'fetched' (n requests) | 'error'. */
export const notes = reactive({ rates: '', n: 0, error: '' });

/** Fetch the NBP rates the shown prices need (purchase dates not in rates.json yet), then show them. */
export async function loadRates() {
    const db = raw();
    const items = [...Object.values(db.items), ...Object.values(db.extras || {}), ...Object.values(db.bundles || {})];
    const dates = items
        .filter(it => priced(it.paid) && (it.paid.currency || 'PLN').toUpperCase() !== 'PLN')
        .map(it => it.paid.date)
        .filter(Boolean);
    if (!state.settings.autoRates || !features().orders) return;
    try {
        notes.rates = 'checking';
        const n = await ensureRates(dates);
        Object.assign(notes, { rates: n ? 'fetched' : '', n });
        if (n) bumpData();
    } catch (e) {
        Object.assign(notes, { rates: 'error', error: e.message });
    }
}
