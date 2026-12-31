// @ts-check
// Section templates · the names of the sell template's ticks that lost their facts: templates moved early kept "👥 …
// players" (or only "…", the game's description) where an offer's page puts the game's own facts (the app's start-up:
// state.js). The words are taken from the template's text again, with their {{variables}}; a name you gave stays.
import { BASE } from "../../../core/lang.js";
import { FACT_NAMES } from "./convert.js";

const LOST = "…";
const VARS = /\{\{\w+\}\}/g;

/** The words of a tick's line, their {{variables}} kept. @param {any} text @param {string} id */
function wordsOf(text, id) {
  const tick = `[if=${id}]`;
  const line = String(text || "")
    .split("\n")
    .find((l) => l.includes(tick));
  return line
    ? line
        .slice(line.indexOf(tick))
        .replace(/\[[^\]]*\]/g, "")
        .trim()
    : "";
}

/** The name for those words: a fact alone is named after it. @param {string} words @param {string} lang */
function nameOf(words, lang) {
  const only = /^\{\{(\w+)\}\}$/.exec(words);
  const names = only && /** @type {any} */ (FACT_NAMES)[only[1]];
  return names ? names[lang] || names[BASE] : words;
}

/** The template's names put right, in place; whether any was. @param {any} template */
export function mendLabels(template) {
  let any = false;
  for (const input of template?.inputs || []) {
    if (input.kind !== "yesno" || !input.label?.includes(LOST)) continue;
    const sec = (template.sections || []).find((/** @type {any} */ s) => wordsOf(s.text, input.id));
    const words = wordsOf(sec?.text, input.id);
    if (words.replace(VARS, LOST) !== input.label || !words.includes("{{")) continue;
    input.label = nameOf(words, BASE);
    any = true;
    for (const [lang, text] of Object.entries(sec.langs || {})) {
      const label = nameOf(wordsOf(text, input.id), lang);
      if (label && !input.i18n?.[lang]?.label) input.i18n = { ...input.i18n, [lang]: { label } };
    }
  }
  return any;
}
