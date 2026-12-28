// @ts-check
// Section templates · moving from the versioned model templates (templates/model/vN.json) to the one section
// template (templates/sections/model.json), and each model with it (app's start-up, once: state.js). Nothing a
// listing says changes:
//   - the template is the latest version, converted (convert.js); a section only an older version has, that a model
//     still shows, joins it switched off (shown on that model: sections[id].show);
//   - a model keeps what it set where the inputs now keep it (model.inputs, its translations in i18n.<lang>.inputs);
//   - a section whose text a model's template version (or the model's own wording of a line) writes differently
//     from the latest becomes the model's own text for it, remembering the template's text it came from – the
//     model page then says the template has changed since (Use the template's text: what "upgrade" did before).
import { convertTemplate } from "./convert.js";
import { varsIn, parse } from "../../templates/engine/syntax.js";
import { itemDefault } from "../template/model.js";

/** @typedef {import("./convert.js").NextTemplate} NextTemplate @typedef {import("./convert.js").NextSection} NextSection */
/** @typedef {import("./scope.js").InputDef} InputDef */

/** The model's data from before section templates (the template version it was written with). @param {any} m */
export const needsSections = (m) => !!m && (m.templateVersion !== undefined || !!m.vars || hasOldSectionData(m));

const hasOldSectionData = (/** @type {any} */ m) =>
  Object.values(m.sections || {}).some(
    // a model's own text now has the template's it came from (base); the old What's next text had none
    (/** @type {any} */ s) =>
      s && (s.items || s.custom || s.overrides || s.i18n || (typeof s.text === "string" && !s.base)),
  );

/**
 * The section template and the models moved to it.
 * @param {any[]} templates the model template's versions (oldest first)
 * @param {any[]} models every model
 * @param {{ langs?: Record<string, string>, words?: { ownLines?: string }, ctxOf?: (model: any) => any,
 *   current?: NextTemplate | null }} [opts]
 *   langs: each site's language; ctxOf: a model's context (models/context.js: its files, for a line on by them);
 *   current: the section template there is already (models left in the old shape join it)
 * @returns {{ template: NextTemplate, models: any[] }} models: only the ones that changed (copies)
 */
export function toSections(templates, models, { langs = {}, words = {}, ctxOf = () => ({}), current = null } = {}) {
  const latest = templates[templates.length - 1];
  const ownText = [
    ...new Set(
      models.flatMap((m) =>
        Object.entries(m.sections || {})
          .filter(([, s]) => typeof (/** @type {any} */ (s)?.text) === "string")
          .map(([k]) => k),
      ),
    ),
  ];
  const convert = (/** @type {any} */ t) => convertTemplate(t, { langs, ownText, words });
  /** @type {Map<number, NextTemplate>} */
  const byVersion = new Map([[latest.version, convert(latest)]]);
  // what's written (sections an older version still needs join it): a copy, each version stays as it converted
  const template = current
    ? structuredClone(current)
    : forumTitle(structuredClone(/** @type {NextTemplate} */ (byVersion.get(latest.version))), langs.forum);
  const versionOf = (/** @type {number | undefined} */ v) => {
    const t = templates.find((x) => x.version === v) || latest;
    if (!byVersion.has(t.version)) byVersion.set(t.version, convert(t));
    return { old: t, next: /** @type {NextTemplate} */ (byVersion.get(t.version)) };
  };
  const out = [];
  for (const model of models) {
    if (!needsSections(model)) continue;
    const { old, next } = versionOf(model.templateVersion);
    // the model's own wording of a list's lines: its template with those lines, converted
    const worded = hasOverrides(model) ? convert(withOverrides(old, model)) : next;
    const m = structuredClone(model);
    const inputs = [...next.inputs];
    for (const i of worded.inputs) if (!inputs.some((x) => x.id === i.id)) inputs.push(i);
    moveInputs(m, model, inputs);
    keepDefaults(m, worded.inputs, template.inputs, ctxOf(model));
    /** @type {Record<string, any>} */
    const sections = {};
    for (const sec of worded.sections) {
      const st = /** @type {Record<string, any>} */ ({});
      const before = model.sections?.[sec.id] || {};
      let cur = template.sections.find((s) => s.id === sec.id);
      if (!cur) {
        cur = addSection(template, sec, worded.sections);
        for (const id of usedInputs(sec)) keepInput(template, id, inputs);
      }
      if (cur.off) st.show = true;
      if (before.off) st.off = true;
      if (!sameText(cur, sec)) {
        st.text = sec.text;
        if (sec.variants) st.variants = { ...sec.variants };
        st.on = [...(sec.on || [])];
        const base = next.sections.find((s) => s.id === sec.id) || sec;
        st.base = {
          text: base.text,
          on: [...(base.on || [])],
          ...(base.variants ? { variants: { ...base.variants } } : {}),
        };
        for (const id of usedInputs(sec)) keepInput(template, id, inputs);
      }
      if (Object.keys(st).length) sections[sec.id] = st;
    }
    // a section of the latest template the model's version didn't have: not shown, as before
    for (const sec of template.sections) {
      if (!worded.sections.some((s) => s.id === sec.id) && !sec.off) sections[sec.id] = { off: true };
    }
    m.sections = sections;
    delete m.templateVersion;
    delete m.vars;
    out.push(m);
  }
  for (const i of template.inputs) delete i.legacy;
  return { template, models: out };
}

/**
 * The forum's title pattern in the forum's language (a section template has no translations): its translation
 * becomes the pattern. @param {NextTemplate} t @param {string} [lang]
 */
function forumTitle(t, lang) {
  const own = lang && t.i18n?.[lang]?.forumTitlePattern;
  if (typeof own === "string" && own.trim()) t.forumTitlePattern = own;
  delete t.i18n;
  return t;
}

/** A section only an older version has: into the template after the section it followed, off unless a model turns it on. */
function addSection(/** @type {NextTemplate} */ t, /** @type {NextSection} */ sec, /** @type {NextSection[]} */ from) {
  const added = { ...structuredClone(sec), off: true };
  const prev = from.slice(0, from.indexOf(sec)).reverse();
  const after = prev.map((p) => t.sections.findIndex((s) => s.id === p.id)).find((i) => i >= 0);
  t.sections.splice(after === undefined ? 0 : after + 1, 0, added);
  return added;
}

/** An input an older version had, still used by a model's own text: kept in the template. */
function keepInput(/** @type {NextTemplate} */ t, /** @type {string} */ id, /** @type {InputDef[]} */ inputs) {
  if (t.inputs.some((i) => i.id === id)) return;
  const def = inputs.find((i) => i.id === id);
  if (def) t.inputs.push(structuredClone(def));
}

const usedInputs = (/** @type {NextSection} */ sec) =>
  [sec.text, ...Object.values(sec.variants || {})].flatMap((x) => varsIn(parse(x))).map((p) => p.split(".")[0]);

import { sameText } from "../../templates/sections.js";
export { sameText };

const hasOverrides = (/** @type {any} */ m) =>
  Object.values(m.sections || {}).some((/** @type {any} */ s) => s?.overrides && Object.keys(s.overrides).length);

/** A template version with a model's own wording of its lines (sections[id].overrides, translated in its i18n). */
function withOverrides(/** @type {any} */ old, /** @type {any} */ model) {
  const t = structuredClone(old);
  for (const sec of t.sections || []) {
    const st = model.sections?.[sec.id];
    if (!st) continue;
    for (const it of sec.items || []) {
      const o = st.overrides?.[it.id];
      if (typeof o === "string") it.text = o;
      for (const [lang, S] of Object.entries(st.i18n || {})) {
        const tr = /** @type {any} */ (S)?.overrides?.[it.id];
        if (typeof tr === "string" && tr.trim()) ((it.i18n ||= {})[lang] ||= {}).text = tr;
      }
    }
  }
  return t;
}

/**
 * An input the model didn't set whose default its template version had different from the latest's (a line on by
 * default then, off now): the model gets that default as its own, so it reads as before.
 * @param {any} m @param {InputDef[]} mine its version's inputs @param {InputDef[]} latest the template's @param {any} ctx
 */
function keepDefaults(m, mine, latest, ctx) {
  for (const i of mine) {
    const now = latest.find((x) => x.id === i.id);
    if (!now || m.inputs?.[i.id] !== undefined) continue;
    const same = (/** @type {InputDef} */ a, /** @type {InputDef} */ b) =>
      JSON.stringify([a.default ?? null, a.when ?? null, a.i18n ?? null]) ===
      JSON.stringify([b.default ?? null, b.when ?? null, b.i18n ?? null]);
    if (same(i, now)) continue;
    if (i.kind === "yesno") (m.inputs ||= {})[i.id] = itemDefault({ when: i.when, on: !!i.default }, ctx);
    else {
      (m.inputs ||= {})[i.id] = structuredClone(i.default ?? "");
      for (const [lang, v] of Object.entries(i.i18n || {}))
        if (v?.default !== undefined) (((m.i18n ||= {})[lang] ||= {}).inputs ||= {})[i.id] = v.default;
    }
  }
}

/**
 * What a model set, moved to where the inputs keep it: model.inputs[id] and model.i18n[lang].inputs[id].
 * @param {any} m the copy being written @param {any} model as it was @param {InputDef[]} inputs
 */
function moveInputs(m, model, inputs) {
  /** @type {Record<string, any>} */
  const own = { ...(model.inputs || {}) };
  /** @type {Record<string, Record<string, any>>} */
  const trs = {};
  const tr = (/** @type {string} */ lang, /** @type {string} */ id, /** @type {any} */ v) =>
    ((trs[lang] ||= {})[id] = v);
  for (const i of inputs) {
    const leg = i.legacy || {};
    if (leg.var) {
      const v = model.vars?.[leg.var];
      if (v !== undefined && v !== null) own[i.id] = v;
      for (const [lang, L] of Object.entries(model.i18n || {})) {
        const t = /** @type {any} */ (L)?.vars?.[leg.var];
        if (typeof t === "string" && t.trim()) tr(lang, i.id, t);
      }
      continue;
    }
    const st = leg.sec ? model.sections?.[leg.sec] : null;
    if (!st) continue;
    if (leg.item) {
      if (typeof st.items?.[leg.item] === "boolean") own[i.id] = st.items[leg.item];
    } else if (leg.custom) {
      if (Array.isArray(st.custom) && st.custom.length) own[i.id] = [...st.custom];
      for (const [lang, S] of Object.entries(st.i18n || {}))
        if (Array.isArray(/** @type {any} */ (S)?.custom)) tr(lang, i.id, [.../** @type {any} */ (S).custom]);
    } else if (leg.text) {
      if (typeof st.text === "string") own[i.id] = st.text;
      for (const [lang, S] of Object.entries(st.i18n || {})) {
        const t = /** @type {any} */ (S)?.text;
        if (typeof t === "string" && t.trim()) tr(lang, i.id, t);
      }
    }
  }
  if (Object.keys(own).length) m.inputs = own;
  for (const [lang, map] of Object.entries(trs)) ((m.i18n ||= {})[lang] ||= {}).inputs = map;
  for (const L of Object.values(m.i18n || {})) delete (/** @type {any} */ (L).vars);
}
