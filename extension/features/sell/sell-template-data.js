// What the sell template page's components share (#/templates/sell, and #/templates/list for the list post
// template: the same page, `sp.kind` says which – template/kinds.js has what differs): the template being edited (`sp.t`, a reactive
// copy: a change anywhere re-renders what shows it and is saved by itself), the version shown (an older one is
// read-only), the language its texts are edited in, the tab, the section picked in the outline, the portal and the
// sample offer the preview shows (kept while the app is open), and jumping to a field.
// Saving: the latest version, in place (app/state.js saveSellTemplate); "New version" in Versions starts the next one.
import { reactive, toRaw } from "../../core/vendor/reactivity.js";
import { autosave, watchBurst } from "../../core/data/autosave.js";
import { latestSellTemplate, sellTemplatesOf, saveSellTemplate, newSellVersion, gameNames } from "../../app/state.js";
import { rs } from "../../app/reactive-state.js";
import { BASE, LANGS, tr } from "../../core/lang.js";
import { stripMd } from "../../core/md.js";
import { marks, reveal } from "../../core/ui/marks.js";
import { activePortals, portalList } from "./portals.js";
import { newSellSection, freeSellId, SAMPLE_VARS, TEMPLATE_KINDS, OFFER_TYPES, forType } from "./template.js";

export const TABS = ["titles", "vars", "sections", "portals", "translations", "versions"];

// kept while the app is open: the tab, the section picked, the portal previewed, the sample offer, the Translations filter
export const ui = reactive({ tab: "sections", sel: "", pv: "", sample: "game", onlyMissing: true });

/** The template on the page and what's going on around it. */
export const sp = reactive({
  /** sell (the offer template) | list (the list post template) */
  kind: "sell",
  t: null,
  readOnly: false,
  lang: BASE,
  /** the language before the Translations tab switched it (back to it when you leave the tab); null: not switched */
  langBefore: null,
  /** bumped after every change and save: what reads raw data (the preview, the versions) reads it */
  rev: 0,
  /** a change isn't saved yet */
  get dirty() {
    return persist.state.dirty;
  },
});

/** The template without the proxy: for the pure modules. Read sp.rev first in a getter. */
export const raw = () => toRaw(sp.t);

/** What the kind edited is made of (template/kinds.js): its titles, section kinds, variables, samples. */
export const spec = () => TEMPLATE_KINDS[sp.kind] || TEMPLATE_KINDS.sell;
/** Its versions, oldest first, and the latest one. */
export const versionsOf = () => sellTemplatesOf(sp.kind);
export const latest = () => latestSellTemplate(sp.kind);

/* ---------- portals and the preview ---------- */

const have = () => LANGS.map((l) => l.id);
/** Every portal (Settings › Portals), the ones off too. */
export const allPortals = () => portalList(rs.portals, have());
/** The portals you sell on: the preview's tabs. */
export const portals = () => activePortals(rs.portals, have());
/** The portal the preview shows (the first one on when none is picked). */
export const pvPortal = () => portals().find((p) => p.id === ui.pv) || portals()[0] || null;

/** The sample the preview renders (an offer, or a list post), and what it renders with: a list post's lines take
 * the offers' titles from the offer template, and its links the portals' names. */
export const sampleId = () => (spec().samples.includes(ui.sample) ? ui.sample : spec().samples[0]);
export const sample = () => spec().sample(sampleId());
export const sampleCtx = (lang = sp.lang) => ({
  gameNames: gameNames(lang),
  sampleVars: SAMPLE_VARS,
  offerTemplate: latestSellTemplate("sell"),
  portalNames: Object.fromEntries(allPortals().map((p) => [p.id, p.name])),
});

/** A portal in the preview: its first language (except English while on Translations). */
export function showPortal(id) {
  ui.pv = id;
  const want = pvPortal()?.langs[0] || BASE;
  if (ui.tab === "translations" && want === BASE) return;
  sp.lang = want;
}

/* ---------- saving ---------- */

/** The id two sections share ('' when every id is its own): the template isn't saved until they differ. */
export function sharedId(t = raw()) {
  const seen = new Set();
  for (const s of t.sections) {
    if (!s.id || seen.has(s.id)) return s.id || '""';
    seen.add(s.id);
  }
  return "";
}

const persist = autosave(
  async () => {
    const t = raw();
    const dup = sharedId(t);
    if (dup) return { blocked: "sameId", id: dup };
    await saveSellTemplate(t);
    sp.rev++;
  },
  { delay: 900, what: "sellTemplate" },
);

let stopWatch = null;

function onChange() {
  if (!sp.t || sp.readOnly) return;
  sp.rev++;
  persist();
}

/**
 * Opens a version on the page (the latest when none is given; an older one is read-only), of the kind given (the
 * one open when not: the Versions tab).
 */
export function openSellTemplate(version, kind = sp.kind) {
  persist.flush();
  persist.cancel();
  stopWatch?.();
  if (kind !== sp.kind) ui.sel = "";
  sp.kind = kind;
  const last = latest();
  const old = version && version !== last.version ? versionsOf().find((x) => x.version === version) : null;
  marks.invalid.clear();
  marks.untr.clear();
  const t = structuredClone(old || last);
  // each portal you sell on has its place for its own titles and text style (before the watch: not a change)
  t.portals ||= {};
  for (const p of allPortals()) t.portals[p.id] ||= {};
  sp.t = t;
  sp.readOnly = !!old;
  sp.lang = pvPortal()?.langs[0] || BASE;
  sp.langBefore = null;
  if (ui.tab === "translations") enterTranslations();
  if (!raw().sections.some((s) => s.id === ui.sel)) ui.sel = raw().sections[0]?.id || "";
  stopWatch = watchBurst(() => sp.t, onChange);
  window.__beforeLeave = () => (persist.flush(), true);
}

/** Starts the next version from the one shown (to compare how two versions of your offers do). */
export async function startNewVersion() {
  await persist.flush();
  await newSellVersion(raw());
  openSellTemplate();
  sp.rev++;
}

/* ---------- language and tabs ---------- */

/** The first language besides English (the one Translations switches to), or English when there's none. */
export const firstOther = () => LANGS.find((l) => l.id !== BASE)?.id || BASE;

export function setLang(lang) {
  sp.lang = lang;
}

function enterTranslations() {
  sp.langBefore = sp.lang;
  if (sp.lang === BASE) sp.lang = firstOther();
}

/** Opens a tab. Translations edits a language besides English; leaving it brings back the language you had. */
export function setTab(tab) {
  if (tab === ui.tab) return;
  if (tab === "translations") enterTranslations();
  else if (ui.tab === "translations" && sp.langBefore) sp.lang = sp.langBefore;
  if (tab !== "translations") sp.langBefore = null;
  ui.tab = tab;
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
export const headingText = (sec, lang = sp.lang) =>
  stripMd(String(tr(sec, "heading", lang) || "").replace(/\{\{[^}]*\}\}/g, ""))
    .replace(/\s+/g, " ")
    .trim();

export const selected = () => sp.t.sections.find((s) => s.id === ui.sel) || null;

export function pickSection(id) {
  ui.sel = id;
  setTab("sections");
}

/** Adds a section of this kind at the end and picks it. */
export function addSection(kind) {
  const id = freeSellId(raw());
  sp.t.sections.push(newSellSection(kind, id));
  pickSection(id);
}

/** Moves a section to another place in the list (the outline's drag and drop, ↑ / ↓). */
export function moveSection(from, to) {
  const list = sp.t.sections;
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
  const [s] = list.splice(from, 1);
  list.splice(to, 0, s);
}

export function removeSection(sec) {
  const list = sp.t.sections;
  const i = list.findIndex((s) => s.id === sec.id);
  if (i < 0) return;
  list.splice(i, 1);
  if (ui.sel === sec.id) ui.sel = (list[i] || list[i - 1])?.id || "";
}

/** Whether a portal gets a section: the template doesn't leave it out there. */
export const sectionOn = (sec, portalId) => !(sec.off || []).includes(portalId);

/** Leaves a section out on a portal, or takes it back. */
export function setSectionOn(sec, portalId, on) {
  const off = (sec.off || []).filter((id) => id !== portalId);
  if (!on) off.push(portalId);
  if (off.length) sec.off = off;
  else delete sec.off;
}

/**
 * The offer types a section (or an item of one) is for, each { id, on, locked }: the last one on can't be switched
 * off (no types at all would mean every type).
 */
export function typesOf(obj) {
  const on = OFFER_TYPES.filter((t) => forType(obj, t));
  return OFFER_TYPES.map((id) => ({
    id,
    on: on.includes(id),
    locked: sp.readOnly || (on.length === 1 && on[0] === id),
  }));
}

/** A section (or an item) for an offer type, or not: `types` lists them while it isn't for every one. */
export function setForType(obj, type, on) {
  const now = OFFER_TYPES.filter((t) => (t === type ? on : forType(obj, t)));
  if (!now.length) return;
  if (now.length === OFFER_TYPES.length) delete obj.types;
  else obj.types = now;
}

/* ---------- versions ---------- */

export function openVersion(version) {
  openSellTemplate(version);
  if (ui.tab === "versions") ui.tab = "sections";
}

/* ---------- jumping to a field ---------- */

/** Where a field key is: the tab, and the section for a section's texts. */
export function placeOf(key) {
  if (key.startsWith("title:")) return { tab: "titles" };
  if (key.startsWith("tvar:")) return { tab: "vars" };
  if (key.startsWith("ptitle:")) return { tab: "portals" };
  const m = /^(heading|field|item):([^:]+)/.exec(key);
  return m ? { tab: "sections", sel: m[2] } : { tab: ui.tab };
}

/** Shows a field: its tab and section, then scrolls to it and flashes it. */
export async function goToKey(key) {
  const at = placeOf(key);
  setTab(at.tab);
  if (at.sel) ui.sel = at.sel;
  await Promise.resolve();
  reveal(key);
}
