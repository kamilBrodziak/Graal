// @ts-check
// Section templates · a model written with a section template, for one site: each section the site shows (its own
// version of the section when it has one), filled with the model's variables (scope.js), as HTML (Printables,
// MakerWorld), BBCode (the forum) or plain text. A section left with nothing but its heading isn't shown, and neither
// is one the model switched off.
import { toBBCode, toHtml, toText } from "../../templates/engine/output.js";
import { modelScope } from "./scope.js";
import { fillSections, recordShows, recordSectionOn, recordSectionText } from "../../templates/sections.js";

/** @typedef {import("./convert.js").NextTemplate} NextTemplate @typedef {import("./convert.js").NextSection} NextSection */
/** @typedef {import("../../forum-editor/tree.js").Node} OutNode */

export { sectionOn, sectionTextFor, ownSection, templateChanged } from "../../templates/sections.js";
/** Whether a model shows a section (sections.js recordShows). */
export const modelShows = recordShows;
/** Whether a model's section shows on a site (sections.js recordSectionOn). */
export const modelSectionOn = recordSectionOn;
/** The text a model's section has on a site (sections.js recordSectionText). */
export const modelSectionText = recordSectionText;

/**
 * The model's sections on a site, filled: [{ id, nodes }].
 * @param {any} model @param {NextTemplate} next @param {any} ctx models/context.js ctxFor() in the site's language
 * @param {{ site: string, lang: string }} opts @returns {{ id: string, nodes: OutNode[] }[]}
 */
export function renderSections(model, next, ctx, opts) {
  return fillSections(model, next, modelScope(model, next, ctx, opts), opts);
}

/** The description as HTML (Printables, MakerWorld). @param {any} model @param {NextTemplate} next @param {any} ctx @param {{ site: string, lang: string }} opts */
export const nextHtml = (model, next, ctx, opts) =>
  renderSections(model, next, ctx, opts)
    .map((s) => toHtml(s.nodes))
    .join("");

/** The description as BBCode (the forum): sections a blank line apart. @param {any} model @param {NextTemplate} next @param {any} ctx @param {{ site: string, lang: string }} opts */
export const nextBBCode = (model, next, ctx, opts) =>
  renderSections(model, next, ctx, opts)
    .map((s) => toBBCode(s.nodes))
    .filter(Boolean)
    .join("\n\n");

/** The description as plain text. @param {any} model @param {NextTemplate} next @param {any} ctx @param {{ site: string, lang: string }} opts */
export const nextText = (model, next, ctx, opts) =>
  renderSections(model, next, ctx, opts)
    .map((s) => toText(s.nodes))
    .filter(Boolean)
    .join("\n\n");
