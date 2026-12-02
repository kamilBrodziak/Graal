// Plans page · what its components share: the view kept while the app is open (tab, the language the texts are
// written in, open plans, the plan whose × or Create / Update model waits for your yes, the one being dragged) and what
// acts on the plans (plans.json, reactive: a change anywhere re-renders what shows it and is saved by itself) – adding,
// moving, removing, the forum lines, and turning a plan into a model: Create model (a new insert) or Update model (an
// update of a model you have), after which the plan is done.
import { reactive, watch, toRaw } from '../../core/vendor/reactivity.js';
import { state, savePlans, saveModel, newModelId, latestTemplate, templateFor, ctxFor, gameNames, siteLang } from '../../app/state.js';
import { dataVersion } from '../../app/reactive-state.js';
import { toast, debounce } from '../../core/ui/dom.js';
import { newId } from '../../core/id.js';
import { BASE, setTr, tr } from '../../core/lang.js';
import { inline } from '../../core/md.js';
import { autoTitle, nextVersion, todayIso } from '../../core/text.js';
import { emptyModel, enabledExpansions, planLine, newSection } from './template.js';
import { norm, findGame, search } from '../games/bgg.js';

export const KINDS = ['update', 'new'];

export const view = reactive({
    tab: 'update',
    /** the language the texts are written in ('' until the page opens: the forum's) */
    lang: '',
    /** open plans (ids) */
    open: new Set(),
    /** a plan whose × or Create / Update model waits for your yes: { kind: 'remove' | 'convert', id } */
    confirm: null,
    /** a new plan: its game field gets the focus */
    focus: '',
    /** the plan being dragged (its ⋮⋮) */
    drag: '',
    hideSuggest: false,
});

/** bgg.json's data, raw (for lookups); a render that reads it re-renders after any change (dataVersion). */
const raw = () => (dataVersion.value, state.bgg);

/* ---------- saving ---------- */

// the page's words for the status line (set by <g-plans-page> from its labels)
let words = { saved: 'Saved', cantSave: "Couldn't save plans:", unsaved: 'Unsaved changes…' };
export const setWords = w => (words = w);
const say = text => {
    const el = document.getElementById('status');
    if (el) el.textContent = text;
};

const persist = debounce(async () => {
    try {
        await savePlans();
        say(`${words.saved} ${new Date().toLocaleTimeString()}`);
    } catch (e) {
        say('');
        toast(`${words.cantSave} ${e.message}`, 'error');
    }
}, 500);

let watching = null;
let stopWatch = null;
/** The deep watch over plans.json, (re)started when state.js holds another object (another config folder). */
function watchPlans() {
    if (watching === state.plans) return;
    stopWatch?.();
    state.plans.items = state.plans.items || [];
    stopWatch = watch(
        reactive(state.plans),
        () => {
            say(words.unsaved);
            persist();
        },
        { deep: true }
    );
    watching = state.plans;
}

/** plans.json, reactive. Read and change the plans here, never state.plans, in components. */
export function plans() {
    watchPlans();
    return reactive(state.plans);
}

/* ---------- the lists ---------- */

export const openOf = kind => plans().items.filter(p => !p.done && p.kind === kind);
export const donePlans = () =>
    plans()
        .items.filter(p => p.done)
        .sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || '')));
/** The plans the open tab shows. */
export const shown = () => (view.tab === 'done' ? donePlans() : openOf(view.tab));

/** + Plan (on the Done tab: a new insert), open, its game field focused. */
export function addPlan(kind, game = null) {
    const p = {
        id: newId('p'),
        kind: KINDS.includes(kind) ? kind : 'new',
        game: game?.name || '',
        ...(game?.id ? { bggId: game.id } : {}),
        text: '',
        expansions: {},
        upgrades: {},
        allIn: false,
        done: false,
        createdAt: new Date().toISOString(),
    };
    plans().items.push(p);
    view.tab = p.kind;
    view.open.add(p.id);
    if (!game) view.focus = p.id;
    return p;
}

export function removePlan(p) {
    const list = plans().items;
    const i = list.findIndex(x => x.id === p.id);
    if (i >= 0) list.splice(i, 1);
    view.open.delete(p.id);
}

/** Moves a plan to where another one is (the order of plans.items is the order the forum lists them in). */
export function movePlan(id, toId) {
    const list = plans().items;
    const from = list.findIndex(p => p.id === id);
    const to = list.findIndex(p => p.id === toId);
    if (from < 0 || to < 0 || from === to) return;
    const [p] = list.splice(from, 1);
    list.splice(to, 0, toRaw(p));
}

/** One place up (-1) or down (1) among the open plans of its kind. */
export function moveBy(p, dir) {
    const list = openOf(p.kind);
    const next = list[list.findIndex(x => x.id === p.id) + dir];
    if (next) movePlan(p.id, next.id);
}

/** Your games that have no model and no open plan yet (+ a plan for one in a click). */
export function suggestions(limit = 6) {
    const planned = new Set(plans().items.map(p => norm(p.game || '')));
    const made = new Set(state.models.map(m => norm(m.game || '')));
    return Object.values(raw().items)
        .filter(i => i.type === 'game' && i.status?.own && !planned.has(norm(i.name)) && !made.has(norm(i.name)))
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, limit);
}

/** The game field's suggestions: your BGG games and the games your models are for (updates: those first). */
export function findGames(kind, q) {
    const games = Object.values(raw().items).filter(i => i.type === 'game');
    const known = new Set(games.map(g => norm(g.name)));
    const modelGames = [...new Set(state.models.map(m => m.game).filter(Boolean))];
    const mine = new Set(modelGames.map(norm));
    const local = modelGames.filter(n => !known.has(norm(n))).map(n => ({ id: '', name: n, local: true, status: {} }));
    const all = [...games, ...local];
    const ordered = kind === 'update' ? [...all.filter(g => mine.has(norm(g.name))), ...all.filter(g => !mine.has(norm(g.name)))] : all;
    return search(ordered, q, { limit: 12 });
}

export const gameOf = p => (p.game ? findGame(raw(), { bggId: p.bggId, name: p.game }) : null);

/* ---------- the model a plan becomes ---------- */

export const modelsFor = p => (p.game ? state.models.filter(m => norm(m.game || '') === norm(p.game)) : []);
/** The model an update changes: the one you picked, or the game's only (or first) one. */
export const targetOf = p => {
    const list = modelsFor(p);
    return list.find(m => m.id === p.model) || list[0] || null;
};
const ticked = flags => Object.keys(flags || {}).filter(k => flags[k]);
/** What the target model already has (key: 'expansions' | 'upgrades'). */
export const hadOf = (p, key) => (p.kind === 'update' ? ticked(targetOf(p)?.[key]) : []);
/** What Update model adds: the plan's ticks the model doesn't have. */
export const addingOf = p => ['expansions', 'upgrades'].flatMap(k => ticked(p[k]).filter(n => !hadOf(p, k).includes(n)));
export const tickedOf = p => ({ expansions: ticked(p.expansions), upgrades: ticked(p.upgrades) });

/** The plans section of the latest template for this kind (its heading and line format), or the default. */
function sectionFor(kind) {
    const secs = latestTemplate()?.sections || [];
    return secs.find(s => s.kind === 'plans' && s.filter === kind) || secs.find(s => s.kind === 'plans' && (!s.filter || s.filter === 'all')) || newSection('plans', 'plans');
}

/** The plans of this plan's kind as a forum post lists them (in the language you write in), this one marked. */
export function forumOf(p) {
    const lang = view.lang || BASE;
    const sec = sectionFor(p.kind);
    const names = gameNames(lang);
    const list = openOf(p.kind).filter(x => x.post !== false || x.id === p.id);
    return {
        heading: tr(sec, 'heading', lang) || sec.heading || '',
        lines: list.map(x => ({ key: x.id, html: inline(planLine(x, sec, { lang, gameNames: names })), me: x.id === p.id, off: x.post === false })),
    };
}

/** The language the forum posts in (Settings › Languages). */
export const forumLang = () => siteLang('forum');

function finish(p, modelId) {
    p.done = true;
    p.doneAt = todayIso();
    p.madeModel = modelId;
    view.open.delete(p.id);
    view.confirm = null;
}

/** The text and its translations of a plan, set on `obj[key]` (a model's summary, an update's points). */
function copyText(p, obj, key, wrap = t => t) {
    obj[key] = wrap(p.text || '');
    for (const [l, v] of Object.entries(p.i18n || {})) if (v?.text) setTr(obj, key, l, wrap(v.text));
}

/** Create model: a new model with the plan's game, expansions (ALL IN), upgrades and its text as the summary. */
export async function createModel(plan) {
    const p = toRaw(plan);
    const t = latestTemplate();
    const m = emptyModel('new-plan', t);
    m.sections.closing = {};
    m.customTitle = false;
    m.game = p.game;
    if (p.bggId) m.bggId = p.bggId;
    m.expansions = { ...(p.expansions || {}) };
    m.upgrades = { ...(p.upgrades || {}) };
    if (p.allIn) m.allIn = true;
    if (p.text) copyText(p, m, 'summary');
    m.title = autoTitle(m.game, { count: enabledExpansions(m, ctxFor(m, BASE)).length, allIn: !!m.allIn }, t.titlePattern || state.settings.titlePattern);
    m.id = await newModelId(m.title);
    await saveModel(m);
    finish(plan, m.id);
    await savePlans();
    location.hash = `#/model/${encodeURIComponent(m.id)}`;
}

/** Update model: the model gets what the plan adds (and ALL IN), a new minor update with the plan's text. */
export async function updateModel(plan) {
    const p = toRaw(plan);
    const target = targetOf(p);
    if (!target) return;
    const m = structuredClone(target);
    for (const k of ['expansions', 'upgrades']) for (const n of ticked(p[k])) m[k] = { ...(m[k] || {}), [n]: true };
    if (p.allIn) m.allIn = true;
    if (p.text) {
        m.updates = m.updates || [];
        const u = { version: nextVersion(m.updates, false), date: todayIso(), items: [], on: true };
        copyText(p, u, 'items', t => [t]);
        m.updates.unshift(u);
    }
    // a generated title follows the expansions and ALL IN
    if (m.customTitle === false) {
        const t = templateFor(m.templateVersion);
        m.title = autoTitle(m.game, { count: enabledExpansions(m, ctxFor(m, BASE)).length, allIn: !!m.allIn }, t.titlePattern || state.settings.titlePattern);
    }
    m.updatedAt = new Date().toISOString();
    await saveModel(m);
    finish(plan, m.id);
    await savePlans();
    location.hash = `#/model/${encodeURIComponent(m.id)}`;
}

/** The next update's version of the plan's model (Update model's question says it). */
export const nextVersionOf = p => nextVersion(targetOf(p)?.updates || [], false);
