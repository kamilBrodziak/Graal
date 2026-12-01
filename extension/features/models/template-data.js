// What the template page's components share (#/template): the template being edited (`tp.t`, a reactive copy: a
// change anywhere re-renders what shows it and is saved by itself), the version shown (an older one is read-only),
// the language its texts are edited in, the tab, the section picked in the outline and the preview tab (kept while
// the app is open), the sample model the preview renders, and jumping to a field.
// Saving: the first change to a version that models use makes a new version; later changes update that one (no model
// uses it until you Upgrade one). Changes to translations only are saved in place (app/state.js saveTemplate).
import { reactive, watch, toRaw } from '../../core/vendor/reactivity.js';
import { format } from '../../core/ui/component/component.js';
import { state, latestTemplate, saveTemplate, siteLang, gameNames } from '../../app/state.js';
import { untranslated, emptyModel, pvSiteOf, newSection, freeSectionId, addForumSections, showsOn } from './template.js';
import { autoTitle } from '../../core/text.js';
import { BASE, LANGS, tr } from '../../core/lang.js';
import { stripMd } from '../../core/md.js';
import { toast } from '../../core/ui/dom.js';
import { marks, reveal } from '../../core/ui/marks.js';

export const TABS = ['titles', 'vars', 'sections', 'translations', 'versions'];
export const SITE_IDS = ['printables', 'makerworld', 'forum'];

// kept while the app is open: the tab, the section picked, the preview tab, the Translations filter
export const ui = reactive({ tab: 'sections', sel: '', pv: 'printables', onlyMissing: true });

/** The template on the page and what's going on around it. */
export const tp = reactive({
    t: null,
    readOnly: false,
    lang: BASE,
    /** the language before the Translations tab switched it (back to it when you leave the tab); null: not switched */
    langBefore: null,
    /** bumped after every change and save: what reads raw data (the preview, the versions) reads it */
    rev: 0,
    dirty: false,
});

/** The template without the proxy: for the pure modules (rendering clones it). Read tp.rev first in a getter. */
export const raw = () => toRaw(tp.t);
export const pvSite = () => pvSiteOf(ui.pv);

/* ---------- the sample the preview renders ---------- */

// file names that switch on the usual automatic items (joints, dividers, optional parts); your real plans
const SAMPLE_FILES = ['Setup_holder.stl', 'Card_holder_x2.stl', 'Card_divider_xXY.stl', 'Joint_left_OPTIONAL.stl'];
const SAMPLE_PLANS = [
    { id: 's1', kind: 'update', game: 'Some Game', text: 'support for the new expansion' },
    { id: 's2', kind: 'new', game: 'Another Game', text: 'work starts soon' },
];

/** A made-up model with every kind of content, rendered with the template. */
export function sampleModel() {
    const t = raw();
    const m = emptyModel('preview', t);
    m.game = 'Example Game';
    m.customTitle = false;
    m.summary = 'Supports the expansion, sleeved cards and vertical storage';
    Object.assign(m.stats, {
        filament: '663',
        bedX: '194',
        bedY: '155',
        parts: '13',
        plates: '8',
        printSettings: '12% gyroid infill, 2 walls, 4 top / 3 bottom layers, 0.42 mm line width',
    });
    m.features = [
        { id: 'f1', title: 'Setup holder', text: 'everything needed for setup', on: true },
        { id: 'f2', title: 'Card holders', text: '', on: true },
    ];
    m.expansions = { 'Example Expansion': true };
    m.expansionNotes = { 'Example Expansion': 'its own holder' };
    m.updates = [{ version: '1.1', date: new Date().toISOString().slice(0, 10), items: ['Example change'], on: true }];
    m.published = {
        printables: { url: 'https://www.printables.com/model/1-example' },
        makerworld: { url: 'https://makerworld.com/en/models/1-example' },
    };
    m.title = autoTitle(m.game, { count: 1 }, t.titlePattern);
    return m;
}

export const sampleCtx = (lang = tp.lang) => ({
    files: SAMPLE_FILES,
    expansions: ['Example Expansion'],
    plans: state.plans.items.length ? state.plans.items : SAMPLE_PLANS,
    gameNames: gameNames(lang),
});

/** The template texts the sample shows in English in the preview's language and site. */
export const untranslatedNow = () => (tp.rev, untranslated(sampleModel(), raw(), sampleCtx(), { lang: tp.lang, site: pvSite() }).filter(x => x.scope === 'template'));

/* ---------- saving ---------- */

// the page's words for the status line and toasts (set by <g-template-page> from its labels)
let words = {
    saved: 'Saved',
    unsaved: 'Unsaved changes…',
    cantSave: "Couldn't save the template:",
    sameId: 'Not saved yet: two sections share the id "{id}"',
    newVersion: 'Saved as new version v{v} – models keep their version until you click Upgrade in them',
};
export const setWords = w => (words = { ...words, ...w });

const say = text => {
    const el = document.getElementById('status');
    if (el) el.textContent = text;
};

/** The id two sections share ('' when every id is its own): the template isn't saved until they differ. */
export function sharedId(t = raw()) {
    const seen = new Set();
    for (const s of t.sections) {
        if (!s.id || seen.has(s.id)) return s.id || '""';
        seen.add(s.id);
    }
    return '';
}

let timer = null;

async function saveNow() {
    clearTimeout(timer);
    if (!tp.dirty || tp.readOnly) return;
    const t = raw();
    const dup = sharedId(t);
    if (dup) return say(format(words.sameId, { id: dup }));
    const before = latestTemplate().version;
    try {
        const saved = await saveTemplate(t);
        t.version = saved.version; // on the raw copy: not an edit
        tp.dirty = false;
        tp.rev++;
        say(`${words.saved} ${new Date().toLocaleTimeString()}`);
        if (saved.version !== before) toast(format(words.newVersion, { v: saved.version }));
    } catch (e) {
        toast(`${words.cantSave} ${e.message}`, 'error');
    }
}

let queued = false;
let stopWatch = null;

/** One run per burst of changes (the watch runs synchronously in this package). */
function onChange() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
        queued = false;
        if (!tp.t || tp.readOnly) return;
        tp.rev++;
        tp.dirty = true;
        say(words.unsaved);
        clearTimeout(timer);
        timer = setTimeout(saveNow, 900);
    });
}

/**
 * Opens a version on the page (the latest when none is given; an older one is read-only). Returns the field key the
 * model page asked to show (state.templateFocus), if any.
 */
export function openTemplate(version) {
    if (tp.dirty) saveNow();
    stopWatch?.();
    const latest = latestTemplate();
    const old = version && version !== latest.version ? state.templates.find(x => x.version === version) : null;
    const focus = state.templateFocus;
    delete state.templateFocus;
    marks.invalid.clear();
    marks.untr.clear();
    tp.t = structuredClone(old || latest);
    tp.readOnly = !!old;
    tp.dirty = false;
    tp.lang = focus?.lang || siteLang(pvSite());
    tp.langBefore = null;
    if (ui.tab === 'translations') enterTranslations();
    if (!raw().sections.some(s => s.id === ui.sel)) ui.sel = raw().sections[0]?.id || '';
    stopWatch = watch(() => tp.t, onChange, { deep: true });
    window.__beforeLeave = () => (saveNow(), true);
    return focus?.key || '';
}

/* ---------- language and tabs ---------- */

/** The first language besides English (the one Translations switches to), or English when there's none. */
export const firstOther = () => LANGS.find(l => l.id !== BASE)?.id || BASE;

export function setLang(lang) {
    tp.lang = lang;
}

function enterTranslations() {
    tp.langBefore = tp.lang;
    if (tp.lang === BASE) tp.lang = firstOther();
}

/** Opens a tab. Translations edits a language besides English (the first one, unless one is picked already); leaving
 * it brings back the language you had before. */
export function setTab(tab) {
    if (tab === ui.tab) return;
    if (tab === 'translations') enterTranslations();
    else if (ui.tab === 'translations' && tp.langBefore) tp.lang = tp.langBefore;
    if (tab !== 'translations') tp.langBefore = null;
    ui.tab = tab;
}

/** A preview tab: its site's language (Settings › Languages), except English while on Translations. */
export function showPreview(id) {
    ui.pv = id;
    const want = siteLang(pvSiteOf(id));
    if (ui.tab === 'translations' && want === BASE) return;
    tp.lang = want;
}

/* ---------- sections ---------- */

const keys = new WeakMap();
let lastKey = 0;
/** A key for a list row that stays while its id is being typed (sections, items and variables have editable ids). */
export function keyOf(obj) {
    const o = toRaw(obj);
    if (!keys.has(o)) keys.set(o, `k${++lastKey}`);
    return keys.get(o);
}

/** A section's heading as plain text in this language (no markdown, no {{variables}}): '' when it has none. */
export const headingText = (sec, lang = tp.lang) =>
    stripMd(String(tr(sec, 'heading', lang) || '').replace(/\{\{[^}]*\}\}/g, ''))
        .replace(/\s+/g, ' ')
        .replace(/^[\s–:-]+|[\s–:-]+$/g, '')
        .trim();

export const selected = () => tp.t.sections.find(s => s.id === ui.sel) || null;

export function pickSection(id) {
    ui.sel = id;
    setTab('sections');
}

/** Adds a section of this kind at the end and picks it. */
export function addSection(kind) {
    const id = freeSectionId(raw());
    tp.t.sections.push(newSection(kind, id));
    pickSection(id);
}

export function addForum() {
    addForumSections(tp.t);
}

/** Moves a section to another place in the list (the outline's drag and drop, ↑ / ↓). */
export function moveSection(from, to) {
    const list = tp.t.sections;
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const [s] = list.splice(from, 1);
    list.splice(to, 0, s);
}

export function removeSection(sec) {
    const list = tp.t.sections;
    const i = list.findIndex(s => s.id === sec.id);
    if (i < 0) return;
    list.splice(i, 1);
    if (ui.sel === sec.id) ui.sel = (list[i] || list[i - 1])?.id || '';
}

/** Which listing a section is in: "forum" (only the forum shows it) or "listing" (Printables / MakerWorld). */
export const groupOf = sec => (showsOn(sec, 'printables') || showsOn(sec, 'makerworld') || !showsOn(sec, 'forum') ? 'listing' : 'forum');

/* ---------- versions ---------- */

export const usedBy = version => (tp.rev, state.models.filter(m => m.templateVersion === version));

export function openVersion(version) {
    openTemplate(version);
    ui.tab = ui.tab === 'versions' ? 'sections' : ui.tab;
}

/* ---------- jumping to a field ---------- */

/** Where a field key is: the tab, and the section for a section's texts. */
export function placeOf(key) {
    if (key === 'pattern' || key === 'forumPattern') return { tab: 'titles' };
    if (key.startsWith('tvar:')) return { tab: 'vars' };
    const m = /^(heading|sec|item|slot|format):([^:]+)/.exec(key);
    return m ? { tab: 'sections', sel: m[2] } : { tab: ui.tab };
}

/** Shows a field: its tab and section, then scrolls to it and flashes it. */
export function goToKey(key) {
    const at = placeOf(key);
    setTab(at.tab);
    if (at.sel) ui.sel = at.sel;
    requestAnimationFrame(() => requestAnimationFrame(() => reveal(key)));
}
