// What the model page's components share (#/model/<id>): the open model (`mp.model`, reactive: a change anywhere
// re-renders what shows it and is saved by itself), the language the form edits, the tab and preview kept while the
// app is open, the title, the checks before publishing and the yellow / red marks (core/ui/marks.js), publishing,
// jumping to a field. Bookkeeping (links, dates, numbers) is saved without moving "last modified".
import { reactive, watch, toRaw } from '../../core/vendor/reactivity.js';
import { state, saveModel, modelTemplate, ctxFor, siteLang, newModelId } from '../../app/state.js';
import { bumpData } from '../../app/reactive-state.js';
import { titleFor, enabledExpansions, PREVIEWS, pvSiteOf } from './template.js';
import { untranslated } from './sections/check.js';
import { modelSectionOn, modelShows, modelSectionText, ownSection } from './sections/render.js';
import { parse, varsIn } from '../templates/engine/syntax.js';
import { autoTitle, groupParts } from '../../core/text.js';
import { newId } from '../../core/id.js';
import { BASE } from '../../core/lang.js';
import { autosave, watchBurst } from '../../core/data/autosave.js';
import { marks, reveal, deepAll, fieldOf } from '../../core/ui/marks.js';
import { SITES } from '../publish/sites.js';
import { publishModel } from './model-actions.js';

export { PREVIEWS, pvSiteOf };
export const TABS = ['basics', 'files', 'description', 'stats'];

// kept while the app is open: the open tab, the preview tab, the suggestion filters
export const ui = reactive({ tab: 'basics', pv: 'printables', ownedOnly: true });

/** The open model and what's going on around it. */
export const mp = reactive({
    model: null,
    isNew: false,
    lang: BASE,
    /** bumped after every change (also changes made on the raw model): derived values (preview, checks) read it */
    rev: 0,
    dirty: false,
    /** the site the last Publish click checked ("" none): its problems are listed and outlined red */
    issues: '',
    /** the Files tab read the folder once this visit (files that changed are read again by themselves) */
    filesChecked: false,
    /** the Description section you're on (picked in the rail or the preview, or the one you're typing in): outlined in the preview */
    sec: '',
    /** the Description sections showing their fields (the inputs, features, updates one by one) */
    fields: {},
});

const raw = () => toRaw(mp.model);
export const template = () => modelTemplate();
export const ctx = (lang = mp.lang) => ctxFor(raw(), lang);
export const translating = () => mp.lang !== BASE;
export const pvSite = () => pvSiteOf(ui.pv);
export const isUnsaved = () => raw().id.startsWith('new-');

/* ---------- title ---------- */

// models from before the option (no customTitle) that already have a title keep it
export const titleIsCustom = () => mp.model.customTitle ?? !!(mp.model.title || '').trim();
export const generatedTitle = () => autoTitle(raw().game, { count: enabledExpansions(raw(), ctx()).length, allIn: !!raw().allIn }, template().titlePattern || state.settings.titlePattern);
export const titleOn = (site, lang = mp.lang) => (mp.rev, titleFor(raw(), template(), ctx(lang), { lang, site }));

/* ---------- checks ---------- */

/** Everything a publish to this site needs. Each: { key, scope, label }. */
export function checkFor(site) {
    const m = raw();
    const t = template();
    const lang = siteLang(site);
    const list = [];
    if (!(m.game || '').trim()) list.push({ key: 'game', scope: 'model', label: 'game' });
    if (!titleFor(m, t, ctx(lang), { lang, site }).trim()) list.push({ key: 'title', scope: 'model', label: 'title' });
    if (site !== 'forum' && !m.files.folder) list.push({ key: 'folder', scope: 'model', label: 'folder' });
    // the forum post links to the listings: one of them published first
    if (site === 'forum' && !m.published?.printables?.url && !m.published?.makerworld?.url && usedOn(m, t, 'forum').some(v => v === 'printablesUrl' || v === 'makerworldUrl'))
        list.push({ key: 'links', scope: 'model', label: 'links' });
    return [...list, ...untranslated(m, t, ctx(lang), { lang, site })];
}

/** The variables the sections a site gets read (by their first part: "feature.title" -> "feature"). */
const usedOn = (m, t, site) => t.sections.filter(sec => modelSectionOn(m, sec, site) && modelShows(m, sec)).flatMap(sec => varsIn(parse(modelSectionText(m, sec, site))).map(p => p.split('.')[0]));

/** What the open preview's language and site would publish in English (yellow), and what Publish found (red). */
export const untranslatedNow = () => (mp.rev, untranslated(raw(), template(), ctx(), { lang: mp.lang, site: pvSite() }));
export const issuesNow = () => (mp.rev, mp.issues ? checkFor(mp.issues) : []);

function refreshMarks() {
    if (!mp.model) return;
    const untr = untranslatedNow().map(it => it.key);
    const bad = issuesNow().map(it => it.key);
    marks.untr.clear();
    untr.forEach(k => marks.untr.add(k));
    marks.invalid.clear();
    bad.forEach(k => marks.invalid.add(k));
}

/* ---------- saving ---------- */

/** The model without bookkeeping: when only that changed, "last modified" stays. */
const editSig = m => JSON.stringify(m, (k, v) => (k === 'published' || k === 'updatedLocal' || k === 'updatedAt' ? undefined : v));
let lastSig = '';
let stopWatch = null;
/** an edit (not only bookkeeping) is waiting to be saved */
let pendingTouch = false;

const persist = autosave(
    async () => {
        const m = raw();
        let touch = pendingTouch;
        if (m.id.startsWith('new-')) {
            if (!m.title.trim()) return { blocked: 'enterTitle' };
            m.id = await newModelId(m.title);
            history.replaceState(null, '', `#/model/${encodeURIComponent(m.id)}`);
            touch = true;
        }
        pendingTouch = false;
        await saveModel(m, { touch });
        mp.dirty = false;
        bumpData();
    },
    { delay: 600 }
);

/** The model is going away (moved to the trash): what wasn't saved yet isn't. */
export function dropChanges() {
    persist.cancel();
    mp.dirty = false;
}

/** What was just changed on the model is bookkeeping (its photos' format): saved, "last modified" stays. */
export function savedQuietly() {
    if (!pendingTouch) lastSig = editSig(raw());
    persist.quiet();
}

/** Something changed on the raw model (nothing saw it): save it and redraw what depends on it. */
export function changed() {
    mp.rev++;
    afterChange();
}

function afterChange() {
    // the generated title follows the game, the expansions and ALL IN (written through the proxy: the page shows it)
    if (!titleIsCustom()) {
        if (mp.model.customTitle !== false) mp.model.customTitle = false;
        const t = generatedTitle();
        if (mp.model.title !== t) mp.model.title = t;
    }
    const sig = editSig(raw());
    if (sig !== lastSig) {
        lastSig = sig;
        pendingTouch = true;
        mp.dirty = true;
        persist();
    } else persist.quiet(); // bookkeeping only: saved without "Unsaved changes…"
    refreshMarks();
}

const onModelChange = () => {
    if (!mp.model) return;
    mp.rev++;
    afterChange();
};

/** Opens a model on the page: a copy, saved by itself after every change. */
export function openModel(model, isNew) {
    // the model shown until now: saved as it is (save() reads it right away), then this one starts clean
    persist.flush();
    persist.cancel();
    stopWatch?.();
    marks.invalid.clear();
    marks.untr.clear();
    model.sections = model.sections || {};
    mp.model = model;
    mp.isNew = isNew;
    mp.issues = '';
    mp.filesChecked = false;
    mp.sec = '';
    mp.fields = {};
    mp.dirty = false;
    // the preview tab's site language, unless switched by hand
    mp.lang = siteLang(pvSite());
    lastSig = editSig(model);
    pendingTouch = false;
    const stopModel = watchBurst(() => mp.model, onModelChange);
    const stopView = watch(() => [mp.lang, ui.pv, mp.issues], refreshMarks);
    stopWatch = () => (stopModel(), stopView());
    refreshMarks();
}

/** Language switch: a preview tab switches to its site's language. */
export function setLang(lang) {
    mp.lang = lang;
}

export function showPreview(id) {
    ui.pv = id;
    const want = siteLang(pvSiteOf(id));
    if (want !== mp.lang) mp.lang = want;
}

/* ---------- features from the STL names ---------- */

/** A feature per holder from the STL file names (files already in a feature are left out; your edits stay). -> how many added */
export function generateFeatures() {
    const m = mp.model;
    m.features = m.features || [];
    const used = new Set(m.features.flatMap(x => x.parts || []));
    let added = 0;
    for (const g of groupParts(m.files.stlNames || [])) {
        const parts = g.parts.filter(p => !used.has(p));
        if (!parts.length) continue;
        const existing = m.features.find(x => x.title.toLowerCase() === g.title.toLowerCase());
        if (existing) existing.parts = [...new Set([...(existing.parts || []), ...parts])];
        else {
            m.features.push({ id: newId('f'), title: g.title, text: '', parts, on: true });
            added++;
        }
    }
    return added;
}

/* ---------- the Description sections ---------- */

/** What each section reads, by its first part ({sid: Set}): its texts on every site (this model's own when it has them). */
const usesCache = { rev: -1, model: null, t: null, map: {} };
function usesAll() {
    const m = raw();
    const t = template();
    if (usesCache.rev === mp.rev && usesCache.model === m && usesCache.t === t) return usesCache.map;
    const map = {};
    for (const sec of t.sections) {
        const src = ownSection(m, sec.id) || sec;
        const texts = [src.text, ...Object.values(src.variants || {})];
        map[sec.id] = new Set(texts.flatMap(x => varsIn(parse(x || ''))).map(p => p.split('.')[0]));
    }
    Object.assign(usesCache, { rev: mp.rev, model: m, t, map });
    return map;
}

/** The variables a section reads (its first parts: "features", "sleeves"…). */
export const sectionUses = sid => (mp.rev, usesAll()[sid] || new Set());

/** The inputs each section shows on the Description tab ({sid: [input]}): the ones it reads that no section above it shows. */
export function sectionInputs() {
    mp.rev;
    const seen = new Set();
    const out = {};
    const uses = usesAll();
    for (const sec of template().sections) {
        out[sec.id] = template().inputs.filter(i => uses[sec.id]?.has(i.id) && !seen.has(i.id));
        out[sec.id].forEach(i => seen.add(i.id));
    }
    return out;
}

/** Picks a Description section: the preview outlines it; `scroll` also brings it into view in the form. */
export async function pickSection(id, { scroll = false } = {}) {
    mp.sec = id;
    if (ui.tab !== 'description') ui.tab = 'description';
    if (!scroll) return;
    await Promise.resolve(); // the components drawn (one batch of renders, renderedCallbacks included)
    deepAll(document, `g-model-section[data-sid="${CSS.escape(id)}"]`)[0]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

/* ---------- jumping to a field ---------- */

/** The tab that holds a field key. */
export function tabOfKey(key) {
    if (/^folder$|^t?var:/.test(key)) return 'files';
    if (/^(in|feat|upd|plan):/.test(key)) return 'description';
    return 'basics';
}

/** A field in a Description section's fields: they're shown (closed at first: the section is its text). */
export function openFields(el) {
    for (let n = el; n; n = n.getRootNode()?.host) if (n.localName === 'g-model-section') return void (mp.fields = { ...mp.fields, [n.dataset.sid]: true });
}

/** Show a field (switching tabs), or open the plans page when the text is a plan's. */
export async function goTo(it) {
    if (it.scope === 'plan') {
        state.focusKey = it.key;
        location.hash = '#/plans';
        return;
    }
    const tab = tabOfKey(it.key);
    ui.tab = tab;
    await Promise.resolve(); // the components drawn (one batch of renders, renderedCallbacks included)
    if (tab === 'description') {
        openFields(fieldOf(it.key));
        await Promise.resolve();
    }
    // an expansion's note is in its chip
    const popup = fieldOf(it.key)?.querySelector('g-popup');
    if (popup) {
        popup.show();
        await Promise.resolve();
    }
    reveal(it.key);
}

/* ---------- publishing ---------- */

/** Publish / update on a site: its preview and language, the checks (listed and outlined), then the upload. */
export async function publishTo(site) {
    const want = siteLang(site);
    if (pvSite() !== site) ui.pv = site;
    mp.lang = want;
    mp.issues = site;
    const list = checkFor(site);
    refreshMarks();
    if (list.length) {
        goTo(list[0]);
        return list;
    }
    // stays: the preview says it's ready (the site's page opens with the panel)
    await publishModel(state, site, raw(), want);
    return [];
}

export const siteName = site => SITES[site].name;
