// What the template page's components share (#/templates/model, /sell, /list, /month, /year, /want): the section template open (`mt.t`, a
// reactive copy of templates/sections/<kind>.json, saved by itself after every change; kinds.js says what differs
// between the kinds), the section picked and which version of it is edited (every site's, a language's, a site's
// own), its titles, the inputs, and the preview: a record (one of your models, a made-up offer) as the template
// writes it for a site, the section picked outlined. A record with its own text for a section keeps it (its page says
// the template changed since); useOnAll() gives every one the template's text of a section again.
import { reactive, toRaw } from '../../core/vendor/reactivity.js';
import { autosave } from '../../core/data/autosave.js';
import { bumpData } from '../../app/reactive-state.js';
import { sectionOn, sectionTextFor, ownSection, useTemplateText } from './sections.js';
import { kindOf } from './kinds.js';
import { newId } from '../../core/id.js';
import { busy } from '../../core/async.js';

/** A version of a section in a language ("lang:pl"), or a site's own (its id). */
const LANG = 'lang:';
export const langOfVariant = v => (String(v).startsWith(LANG) ? String(v).slice(LANG.length) : '');

export const mt = reactive({
    kind: 'model',
    /** the template, once read */
    t: null,
    /** there's none (the app's start-up makes it): the file it would be */
    error: '',
    sel: '',
    /** the version of the section edited: '' every site's, 'lang:pl' a language's, else a site's own */
    variant: '',
    /** the preview: what it shows (a model's id, a made-up offer's type) and the site */
    sample: '',
    site: '',
    /** the language the titles are edited in (sell, list) */
    lang: 'en',
    /** giving many records the template's text: the page is covered until it's done ("12 / 37") */
    busy: false,
    progress: '',
    /** bumped after a change: what reads the raw template (the preview) reads it */
    rev: 0,
    get dirty() {
        return persist.state.dirty;
    },
});

export const raw = () => toRaw(mt.t);
export const kind = () => kindOf(mt.kind);
export const sites = () => kind().sites();
/** The sites the preview shows (a sale portal: the ones you sell on). */
export const previewSites = () => kind().previewSites();

const persist = autosave(() => kind().save(structuredClone(raw())), { what: 'template' });

/** The page opens on a kind's template: a copy to edit (what's saved replaces the app's). @param {string} [k] model | sell | list | month | year | want */
export function openTemplate(k = mt.kind) {
    if (k !== mt.kind) Object.assign(mt, { kind: k, sel: '', variant: '', sample: '', site: '' });
    mt.error = '';
    const K = kind();
    const t = K.template();
    if (!t) {
        mt.error = K.file;
        mt.t = null;
        return;
    }
    mt.t = structuredClone(t);
    // a sale portal's own titles and style are kept in the template: each one has its place (empty: the template's)
    if (K.id !== 'model' && !K.post) for (const s of sites()) (mt.t.portals ||= {})[s.id] ||= {};
    mt.lang = t.lang || 'en';
    if (!mt.t.sections.some(s => s.id === mt.sel)) mt.sel = mt.t.sections[0]?.id || '';
    if (!K.samples().some(s => s.id === mt.sample)) mt.sample = K.samples()[0]?.id || '';
    if (!previewSites().some(s => s.id === mt.site)) mt.site = previewSites()[0]?.id || '';
    mt.rev++;
}

export function changed() {
    mt.rev++;
    persist();
}

export const selected = () => mt.t?.sections.find(s => s.id === mt.sel) || null;

export function pickSection(id) {
    mt.sel = id;
    const sec = selected();
    if (mt.variant && !hasVariant(sec, mt.variant)) mt.variant = '';
}

const hasVariant = (sec, v) => (langOfVariant(v) ? !!sec?.langs?.[langOfVariant(v)] : !!sec?.variants?.[v]);

/** The text edited now: the section's version picked (a language's, a site's own), or every site's. */
export const editedText = () => {
    const sec = selected();
    if (!sec) return '';
    const l = langOfVariant(mt.variant);
    return l ? (sec.langs?.[l] ?? sec.text) : sectionTextFor(sec, mt.variant || '');
};

export function setEditedText(text) {
    const sec = selected();
    if (!sec) return;
    const l = langOfVariant(mt.variant);
    if (l) sec.langs = { ...(sec.langs || {}), [l]: text };
    else if (mt.variant) sec.variants = { ...(sec.variants || {}), [mt.variant]: text };
    else sec.text = text;
    changed();
}

/** A language or a site gets its own version of the section, starting as a copy of every site's. @param {string} v lang:pl, or a site */
export function addVariant(v) {
    const sec = selected();
    if (!sec) return;
    const l = langOfVariant(v);
    if (l) sec.langs = { ...(sec.langs || {}), [l]: sec.text };
    else sec.variants = { ...(sec.variants || {}), [v]: sec.text };
    mt.variant = v;
    changed();
}

export function removeVariant(v) {
    const sec = selected();
    if (!sec) return;
    const key = langOfVariant(v) ? 'langs' : 'variants';
    const { [langOfVariant(v) || v]: _, ...rest } = sec[key] || {};
    sec[key] = rest;
    if (!Object.keys(rest).length) delete sec[key];
    mt.variant = '';
    changed();
}

/** Whether the section shows on a site; switching every site off isn't offered (a section on none is taken out instead). */
export function toggleSite(site) {
    const sec = selected();
    if (!sec) return;
    const all = sites().map(s => s.id);
    const on = all.filter(s => sectionOn(sec, s));
    const next = on.includes(site) ? on.filter(s => s !== site) : [...on, site];
    if (!next.length) return;
    if (next.length === all.length) delete sec.on;
    else sec.on = all.filter(s => next.includes(s));
    changed();
}

/** The offer types the section is for (none: every type); the last one on can't go. */
export function toggleType(type) {
    const sec = selected();
    const all = kind().types;
    if (!sec || !all) return;
    const on = sec.types?.length ? sec.types : all;
    const next = on.includes(type) ? on.filter(t => t !== type) : [...on, type];
    if (!next.length) return;
    if (next.length === all.length) delete sec.types;
    else sec.types = all.filter(t => next.includes(t));
    changed();
}

/** Off unless a record switches it on (a section only some models / offers show). */
export function setOptional(off) {
    const sec = selected();
    if (!sec) return;
    if (off) sec.off = true;
    else delete sec.off;
    changed();
}

export function renameSection(name) {
    const sec = selected();
    if (!sec) return;
    sec.name = name;
    changed();
}

/** A new empty section after the one picked. */
export function addSection(name) {
    const at = mt.t.sections.findIndex(s => s.id === mt.sel);
    const sec = { id: newId('s'), name, text: '' };
    mt.t.sections.splice(at < 0 ? mt.t.sections.length : at + 1, 0, sec);
    mt.sel = sec.id;
    mt.variant = '';
    changed();
}

export function removeSection() {
    const at = mt.t.sections.findIndex(s => s.id === mt.sel);
    if (at < 0) return;
    mt.t.sections.splice(at, 1);
    mt.sel = mt.t.sections[Math.min(at, mt.t.sections.length - 1)]?.id || '';
    mt.variant = '';
    changed();
}

export function moveSection(from, to) {
    const xs = mt.t.sections;
    if (from === to || from < 0 || to < 0 || from >= xs.length || to >= xs.length) return;
    const [sec] = xs.splice(from, 1);
    xs.splice(to, 0, sec);
    changed();
}

/* ---------- records with their own text ---------- */

/** The records (models, offers) with their own text for the section picked. */
export const ownTextRecords = () => (
    mt.rev,
    kind()
        .records()
        .filter(r => ownSection(r, mt.sel))
);

/** Every record with its own text for the section picked gets the template's again (the page covered meanwhile). -> how many */
export async function useOnAll() {
    const list = ownTextRecords();
    const id = mt.sel;
    await busy(mt, 'busy', async () => {
        let n = 0;
        for (const r of list) {
            mt.progress = `${++n} / ${list.length}`;
            useTemplateText(r.sections[id]);
            if (mt.kind === 'model') await kind().saveRecords([r]);
        }
        if (mt.kind !== 'model') await kind().saveRecords(list);
    });
    mt.progress = '';
    bumpData();
    mt.rev++;
    return list.length;
}

/* ---------- titles ---------- */

export function setTitlePattern(key, value) {
    if (!mt.t) return;
    if (value.trim()) mt.t[key] = value;
    else delete mt.t[key];
    changed();
}

/* ---------- inputs ---------- */

/** An input's settings changed (its name, its default). */
export function setInput(id, patch) {
    const i = mt.t.inputs.find(x => x.id === id);
    if (!i) return;
    Object.assign(i, patch);
    changed();
}

/** A new input of your own: what you fill in on each model / offer (kept in it, under its id). */
export function addInput(k, label) {
    const base =
        label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'input';
    let id = base;
    for (let n = 2; mt.t.inputs.some(i => i.id === id); n++) id = `${base}_${n}`;
    mt.t.inputs.push({ id, label, kind: k, default: k === 'yesno' ? false : k === 'lines' ? [] : '' });
    changed();
    return id;
}

export function removeInput(id) {
    mt.t.inputs = mt.t.inputs.filter(i => i.id !== id);
    changed();
}

/* ---------- the preview ---------- */

/**
 * The record picked as the template writes it for the site picked (the template's text, not a record's own): { title,
 * format: html | bbcode | text, blocks: [{ id, text, sep? }], text } – a block per section shown (`sep`: the line
 * between two languages).
 */
export function preview() {
    mt.rev;
    if (!mt.t) return null;
    return kind().preview(raw(), mt.sample, mt.site);
}
