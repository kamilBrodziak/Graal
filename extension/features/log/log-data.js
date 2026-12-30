// Log page · what its components share: the entries read from logs/ (the period picked), the search, the kind shown,
// open entries, and what acts on them – an entry's details as facts, links to what it's about, the last 30 days per
// kind, marking an entry that wanted a look as seen, and the menu's count of those (Settings, and Log in it). The
// entries of a part of Graal turned off (Settings › Features) aren't listed or counted; while privacy is on no entry
// shows its details (they can hold prices) or links to orders and shops.
import { reactive, toRaw } from '../../core/vendor/reactivity.js';
import { state } from '../../app/state.js';
import { orderKey, ordersOf } from '../orders/data.js';
import { busy } from '../../core/async.js';
import { features } from '../../app/reactive-state.js';

/** The kinds the app logs, in the order the page lists them. */
export const KINDS = ['purchase', 'merge', 'migration', 'recheck', 'fix', 'rules', 'portal', 'sell', 'inserts', 'cards', 'publish', 'slicing', 'presets', 'update', 'backup'];
/** The kinds a part of Graal logs (app/features.js); the others are the app's own. */
const KIND_FEATURE = { purchase: 'orders', recheck: 'orders', rules: 'orders', portal: 'sell', sell: 'sell', inserts: 'models', publish: 'myModels', slicing: 'slicing', presets: 'slicing' };
/** An entry of the parts turned on. */
const ofParts = e => !KIND_FEATURE[e.kind] || features()[KIND_FEATURE[e.kind]];
/** The kinds the page offers: the parts turned on's. */
export const kinds = () => KINDS.filter(k => !KIND_FEATURE[k] || features()[KIND_FEATURE[k]]);
/** How far back the page reads (months). */
export const PERIODS = [3, 12, 60];
const DAY = 86400000;

export const view = reactive({
    kind: 'all',
    q: '',
    months: 3,
    /** open entries (ids) */
    open: new Set(),
    entries: [],
    loading: true,
    /** reading the log failed: its message */
    error: '',
});

/** Reads the period's entries (newest first). */
export async function loadLog() {
    view.error = '';
    try {
        view.entries = await busy(view, 'loading', () => state.store.activity(view.months));
        showBadge(view.entries);
    } catch (e) {
        console.error(e);
        view.error = e.message;
    }
}

/* ---------- the lists ---------- */

export const wantsLook = e => !!e.attention && !e.seen && ofParts(e);

const matches = e => {
    const q = view.q.trim().toLowerCase();
    return !q || `${e.text} ${e.details === undefined ? '' : JSON.stringify(e.details)}`.toLowerCase().includes(q);
};

/** The entries that want a look (matching the search). */
export const attention = () => view.entries.filter(e => wantsLook(e) && matches(e));
/** The other entries matching the search, before the kind filter (what the kinds count). */
export const searched = () => view.entries.filter(e => ofParts(e) && !wantsLook(e) && matches(e));
export const shown = () => searched().filter(e => view.kind === 'all' || e.kind === view.kind);

/** The shown entries by day: [{ id: 'YYYY-MM-DD', entries }], newest first. */
export function byDay(list = shown()) {
    const out = [];
    for (const e of list) {
        const id = localDay(e.at);
        if (out[out.length - 1]?.id !== id) out.push({ id, entries: [] });
        out[out.length - 1].entries.push(e);
    }
    return out;
}

/** An ISO time's day where you are ("2026-12-02"). */
export function localDay(at, d = new Date(at)) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Each kind with entries in the last 30 days: how many, how many in the last 7, and a count per day (oldest first). */
export function lastMonth(now = Date.now()) {
    const out = [];
    for (const kind of kinds()) {
        const days = new Array(30).fill(0);
        let week = 0;
        for (const e of view.entries) {
            if (e.kind !== kind) continue;
            const ago = Math.floor((now - Date.parse(e.at)) / DAY);
            if (ago < 0 || ago >= 30) continue;
            days[29 - ago]++;
            if (ago < 7) week++;
        }
        const n = days.reduce((a, b) => a + b, 0);
        if (n) out.push({ kind, n, week, days });
    }
    return out;
}

/* ---------- an entry ---------- */

const URL_RE = /^https?:\/\//;
const scalar = v => v !== null && v !== undefined && typeof v !== 'object';
/** "keptHere" -> "Kept here" (the log's details are in English, like its texts). */
const nameOf = k => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase());

function valueOf(v) {
    if (Array.isArray(v)) return { list: v.map((x, i) => ({ key: i, ...valueOf(x) })) };
    if (v && typeof v === 'object') {
        const text = Object.values(v).filter(scalar).join(' – ');
        return { text: text || JSON.stringify(v), url: URL_RE.test(v.url || '') ? v.url : '' };
    }
    const text = String(v ?? '');
    return { text, url: URL_RE.test(text) ? text : '' };
}

/** An entry's details as facts: [{ key, name, text, url } | { key, name, list: [{ key, text, url }] }]. */
export function factsOf(details) {
    if (features().privacy) return [];
    if (details === undefined || details === null) return [];
    if (typeof details !== 'object' || Array.isArray(details)) return [{ key: 'value', name: '', ...valueOf(details) }];
    return Object.entries(details).map(([k, v]) => ({ key: k, name: nameOf(k), ...valueOf(v) }));
}

/**
 * Where an entry points: the order it's about (Orders, opened there), the page it names, the Games page for a fix.
 * [{ id: 'order' | 'page' | 'games', href, external }] – the component words them.
 */
export function linksOf(e) {
    const out = [];
    const url = features().privacy ? '' : e.details?.url;
    const order = url && ordersOf(state.bgg).find(o => o.url && orderKey(o.url) === orderKey(url));
    if (order) out.push({ id: 'order', href: `#/orders?open=${encodeURIComponent(order.id)}`, external: false });
    else if (URL_RE.test(url || '')) out.push({ id: 'page', href: url, external: true });
    if (e.kind === 'fix' || e.kind === 'purchase') out.push({ id: 'games', href: '#/games', external: false });
    // what an update asks you to do: the place in the app where you do it
    if (e.kind === 'update' && e.details?.where) out.push({ id: 'where', href: e.details.where, external: false });
    return out;
}

/** An entry that wanted a look has been seen: kept in its file, gone from "Needs a look" and the sidebar's count. */
export async function markSeen(e) {
    e.seen = true;
    showBadge(view.entries);
    await state.store.seeLog(toRaw(e));
}

/* ---------- the menu's count ---------- */

/** How many entries want a look: shown on the sidebar's Settings and, in there, on Log. */
export const waiting = reactive({ n: 0 });
export function showBadge(entries) {
    waiting.n = entries.filter(wantsLook).length;
}

/** Reads the last three months' entries for the sidebar's count (the app calls it as pages change). */
export async function refreshBadge() {
    if (!state.store) return;
    try {
        showBadge(await state.store.activity(3));
    } catch {
        /* the count waits for the next time */
    }
}
