// @ts-check
// Section templates · what every kind shares (the model template, the sell offer and list post templates): which sites
// a section shows on, which text it has for a site and a language (a site's own version, else the language's version,
// else the text every site gets), a record's own text for a section (a model's, an offer's: copied from the
// template's, which it remembers as `base`), and filling the sections a record shows.
//   section: { id, name, text, on?: [sites], off?: true, variants?: { site: text }, langs?: { lang: text }, types? }
//   record.sections[id]: { off?, show?, text?, variants?, langs?, on?, base?: { text, variants, langs, on } }
import { parse } from "./engine/syntax.js";
import { fill } from "./engine/fill.js";

/** @typedef {import("../forum-editor/tree.js").Node} OutNode */
/**
 * @typedef {{ id: string, name: string, text: string, on?: string[], off?: boolean, variants?: Record<string, string>,
 *   langs?: Record<string, string>, types?: string[] }} Section
 */

/** The parts of a section a record's own text copies (and compares). */
export const TEXT_KEYS = ["text", "variants", "langs", "on"];

/** Whether a section shows on a site. @param {{ on?: string[] }} sec @param {string} site */
export const sectionOn = (sec, site) => !Array.isArray(sec.on) || !sec.on.length || sec.on.includes(site);

/**
 * The text a section has for a site in a language: the site's own version, the language's, or every site's.
 * @param {{ text: string, variants?: Record<string, string>, langs?: Record<string, string> }} sec
 * @param {string} site @param {string} [lang]
 */
export const sectionTextFor = (sec, site, lang = "") =>
  sec.variants?.[site] ?? (lang ? sec.langs?.[lang] : undefined) ?? sec.text;

/** The same text and versions, on the same sites. @param {any} a @param {any} b */
export const sameText = (a, b) =>
  a.text === b.text &&
  JSON.stringify(a.variants || {}) === JSON.stringify(b.variants || {}) &&
  JSON.stringify(a.langs || {}) === JSON.stringify(b.langs || {}) &&
  JSON.stringify([...(a.on || [])].sort()) === JSON.stringify([...(b.on || [])].sort());

/** A record's own text for a section, or null: it uses the template's. @param {any} record @param {string} id */
export const ownSection = (record, id) => {
  const st = record?.sections?.[id];
  return st && typeof st.text === "string" ? st : null;
};

/** Whether a record shows a section: it didn't switch it off; one the template has off, only when it switched it on (show). @param {any} record @param {Section} sec */
export const recordShows = (record, sec) => {
  const st = record?.sections?.[sec.id] || {};
  return sec.off ? !!st.show && !st.off : !st.off;
};

/** Whether a record's section shows on a site: its own text's sites, else the template's. @param {any} record @param {Section} sec @param {string} site */
export const recordSectionOn = (record, sec, site) => {
  const own = ownSection(record, sec.id);
  return sectionOn(own && Array.isArray(own.on) ? own : sec, site);
};

/** The text a record's section has on a site: the record's own, else the template's. @param {any} record @param {Section} sec @param {string} site @param {string} [lang] */
export const recordSectionText = (record, sec, site, lang = "") =>
  sectionTextFor(ownSection(record, sec.id) || sec, site, lang);

/** The template's text changed since the record wrote its own (Use the template's text brings it). @param {any} record @param {Section} sec */
export const templateChanged = (record, sec) => {
  const base = ownSection(record, sec.id)?.base;
  return !!base && !sameText(base, sec);
};

/** The template's text, versions and sites of a section, as a record's own text starts (and remembers as base). @param {Section} sec */
export function textOf(sec) {
  /** @type {any} */
  const out = { text: sec.text };
  for (const k of TEXT_KEYS.slice(1)) {
    const v = /** @type {any} */ (sec)[k];
    if (v && (Array.isArray(v) ? v.length : Object.keys(v).length)) out[k] = structuredClone(v);
  }
  return out;
}

/** A record's section gets its own copy of the template's text. @param {any} st the record's section state (changed) @param {Section} sec */
export function customize(st, sec) {
  Object.assign(st, structuredClone(textOf(sec)), { base: textOf(sec) });
}

/** A record's section goes back to the template's text. @param {any} st */
export function useTemplateText(st) {
  for (const k of [...TEXT_KEYS, "base"]) delete st[k];
}

/** Something besides headings and blank lines. @param {OutNode[]} nodes */
export const hasBody = (nodes) =>
  nodes.some((n) => (n.t === "text" ? n.v.replace(/\u200b/g, "").trim() : !(n.t === "tag" && n.name === "h")));

/**
 * The sections a record shows on a site, filled: [{ id, nodes }]. A section left with nothing but its heading isn't
 * shown. @param {any} record @param {{ sections?: Section[] }} template @param {Record<string, any>} scope its variables
 * @param {{ site: string, lang?: string, keep?: (sec: Section) => boolean, onVar?: (path: string) => void }} opts
 *   keep: a kind's own rule (an offer's type); onVar: called with each variable whose value is written
 * @returns {{ id: string, nodes: OutNode[] }[]}
 */
export function fillSections(record, template, scope, { site, lang = "", keep = () => true, onVar }) {
  const out = [];
  const opts = onVar ? { keep: (/** @type {string} */ path) => (onVar(path), false) } : {};
  for (const sec of template.sections || []) {
    if (!keep(sec) || !recordSectionOn(record, sec, site) || !recordShows(record, sec)) continue;
    const nodes = fill(parse(recordSectionText(record, sec, site, lang)), scope, opts);
    if (hasBody(nodes)) out.push({ id: sec.id, nodes });
  }
  return out;
}
