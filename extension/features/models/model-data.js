// What the model page's components share (#/model/<id>): the open model (`mp.model`, reactive: a change anywhere
// re-renders what shows it and is saved by itself), the language the form edits, the tab and preview kept while the
// app is open, the title, the checks before publishing and the yellow / red marks (core/ui/marks.js), publishing,
// jumping to a field. Bookkeeping (links, dates, numbers) is saved without moving "last modified".
import { reactive, watch, toRaw } from '../../core/vendor/reactivity.js';
import { state, saveModel, templateFor, latestTemplate, ctxFor, siteLang, newModelId, translateTemplate } from '../../app/state.js';
import { bumpData } from '../../app/reactive-state.js';
import { titleFor, untranslated, lintModel, upgradeModel, enabledExpansions, showsOn, buildVars, PREVIEWS, pvSiteOf } from './template.js';
import { autoTitle, groupParts } from '../../core/text.js';
import { newId } from '../../core/id.js';
import { BASE, setTr, tr } from '../../core/lang.js';
import { fillVars, stripMd } from '../../core/md.js';
import { toast, debounce } from '../../core/ui/dom.js';
import { marks, reveal, deepAll } from '../../core/ui/marks.js';
import { SITES } from '../publish/sites.js';
import { publishModel, labelFor } from './model-actions.js';

export { PREVIEWS, pvSiteOf };
export const TABS = ['basics', 'files', 'numbers', 'description', 'tags', 'stats'];

// kept while the app is open: the open tab, the preview tab, the suggestion filters
export const ui = reactive({ tab: 'basics', pv: 'printables', ownedOnly: true, expOwnedOnly: true });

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
});

const raw = () => toRaw(mp.model);
export const template = () => templateFor(raw().templateVersion);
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
    if (site === 'forum' && t.sections.some(s => s.kind === 'links' && showsOn(s, 'forum') && !m.sections?.[s.id]?.off) && !m.published?.printables?.url && !m.published?.makerworld?.url)
        list.push({ key: 'links', scope: 'model', label: 'links' });
    return [...list, ...untranslated(m, t, ctx(lang), { lang, site })];
}

/** What the open preview's language and site would publish in English (yellow), and what Publish found (red). */
export const untranslatedNow = () => (mp.rev, untranslated(raw(), template(), ctx(), { lang: mp.lang, site: pvSite() }));
export const lintNow = () => (mp.rev, lintModel(raw(), template(), ctx()));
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

const $status = () => document.getElementById('status');
const say = text => {
    const el = $status();
    if (el) el.textContent = text;
};
/** The model without bookkeeping: when only that changed, "last modified" stays. */
const editSig = m => JSON.stringify(m, (k, v) => (k === 'published' || k === 'updatedLocal' || k === 'updatedAt' ? undefined : v));
let lastSig = '';
let stopWatch = null;
/** an edit (not only bookkeeping) is waiting to be saved */
let pendingTouch = false;

const persist = debounce(async () => {
    const m = raw();
    let touch = pendingTouch;
    if (m.id.startsWith('new-')) {
        if (!m.title.trim()) return say(labelsFor().enterTitle);
        m.id = await newModelId(m.title);
        history.replaceState(null, '', `#/model/${encodeURIComponent(m.id)}`);
        touch = true;
    }
    pendingTouch = false;
    try {
        await saveModel(m, { touch });
        mp.dirty = false;
        say(`${labelsFor().saved} ${new Date().toLocaleTimeString()}`);
        bumpData();
    } catch (e) {
        say('');
        toast(`${labelsFor().cantSave} ${e.message}`, 'error');
    }
}, 600);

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
        say(labelsFor().unsaved);
    }
    persist();
    refreshMarks();
}

/** One run per burst of changes (the watch runs synchronously in this package). */
let queued = false;
const onModelChange = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
        queued = false;
        if (!mp.model) return;
        mp.rev++;
        afterChange();
    });
};

// the page's words for the status line (set by <g-model-page> from its labels)
let words = { enterTitle: 'Enter a title to save', saved: 'Saved', cantSave: "Couldn't save:", unsaved: 'Unsaved changes…' };
const labelsFor = () => words;
export const setWords = w => (words = { ...words, ...w });

/** Opens a model on the page: a copy, saved by itself after every change. */
export function openModel(model, isNew) {
    stopWatch?.();
    marks.invalid.clear();
    marks.untr.clear();
    // every section of its template has its state object (the form writes into it)
    model.sections = model.sections || {};
    for (const sec of templateFor(model.templateVersion).sections) model.sections[sec.id] = model.sections[sec.id] || {};
    mp.model = model;
    mp.isNew = isNew;
    mp.issues = '';
    mp.filesChecked = false;
    mp.sec = '';
    mp.dirty = false;
    // the preview tab's site language, unless switched by hand
    mp.lang = siteLang(pvSite());
    lastSig = editSig(model);
    pendingTouch = false;
    const stopModel = watch(() => mp.model, onModelChange, { deep: true });
    const stopView = watch(() => [mp.lang, ui.pv, mp.issues], refreshMarks);
    stopWatch = () => (stopModel(), stopView());
    window.__beforeLeave = () => !mp.dirty || confirm(labelsFor().leave || 'Changes are still being saved. Leave anyway?');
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

export function upgradeToLatest() {
    const latest = latestTemplate();
    Object.assign(mp.model, upgradeModel(raw(), latest, template(), ctx()));
    return latest.version;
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

/** A section's heading as the form shows it (variables filled in, in the language edited); its id's name when it has none. */
export function sectionHeading(sec) {
    mp.rev;
    return stripMd(fillVars(tr(sec, 'heading', mp.lang), buildVars(raw(), template())) || '') || labelFor(sec);
}

/** Picks a Description section: the preview outlines it; `scroll` also brings it into view in the form. */
export function pickSection(id, { scroll = false } = {}) {
    mp.sec = id;
    if (ui.tab !== 'description') ui.tab = 'description';
    if (!scroll) return;
    requestAnimationFrame(() => deepAll(document, `g-model-section[data-sid="${CSS.escape(id)}"]`)[0]?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
}

/* ---------- jumping to a field ---------- */

/** The tab that holds a field key. */
export function tabOfKey(key) {
    if (/^(folder)$/.test(key)) return 'files';
    if (/^(var|tvar):/.test(key)) return 'numbers';
    if (/^(heading|sec|item|custom|feat|upd|format|plan|slot):/.test(key)) return 'description';
    return 'basics';
}

/** Show a field (switching tabs), or open the template / plans page when the text is theirs. */
export function goTo(it) {
    if (it.scope === 'plan') {
        state.focusKey = it.key;
        location.hash = '#/plans';
        return;
    }
    const tab = tabOfKey(it.key);
    ui.tab = tab;
    requestAnimationFrame(() =>
        requestAnimationFrame(() => {
            if (reveal(it.key)) return;
            if (it.scope === 'template') {
                state.templateFocus = { key: it.key, lang: mp.lang };
                location.hash = '#/template';
            }
        })
    );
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

/* ---------- template texts translated from here ---------- */

/** A template text translated right here (no translation in this language yet): saved into the template. */
export const saveTemplateTr = debounce(async (find, key, value) => {
    try {
        const lang = mp.lang;
        await translateTemplate(raw().templateVersion, t => {
            const target = find(t);
            if (target) setTr(target, key, lang, value);
        });
        changed();
    } catch (e) {
        toast(`${labelsFor().cantSaveTemplate || "Couldn't save the template:"} ${e.message}`, 'error');
    }
}, 600);
