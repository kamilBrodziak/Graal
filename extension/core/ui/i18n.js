// Inputs for translatable texts. In English they edit the field itself; in another language they edit
// its translation (lib/lang.js), with the English text as the grey placeholder. An empty translation
// falls back to English and is marked (.untr) so it's easy to spot.
import { h, autoGrow } from "./dom.js";
import { BASE, ownTr, setTr, ownTrIn, setTrIn, trIn, needsWords } from "../lang.js";

function make({ value, base, lang, multiline, rows = 1, placeholder, dataKey, onInput, ...props }) {
  const translating = lang && lang !== BASE;
  const el = h(multiline ? "textarea" : "input", {
    ...props,
    value: value ?? "",
    rows: multiline ? rows : undefined,
    placeholder: translating ? base || placeholder || "" : placeholder || "",
    title: translating && base ? `English: ${base}` : props.title,
  });
  if (dataKey) el.dataset.key = dataKey;
  const mark = () => el.classList.toggle("untr", !!translating && !el.value.trim() && needsWords(base));
  el.addEventListener("input", () => {
    el.classList.remove("invalid");
    onInput(el.value);
    mark();
  });
  mark();
  if (multiline) autoGrow(el);
  return el;
}

/** obj[key] in `lang`. */
export function trField(obj, key, lang, onChange, opts = {}) {
  return make({
    ...opts,
    lang,
    value: lang === BASE ? obj[key] : ownTr(obj, key, lang),
    base: obj[key],
    onInput: (v) => (setTr(obj, key, lang, v), onChange?.(v)),
  });
}

/** obj[mapKey][sub] in `lang` (a var value, an override, a custom item, an expansion note…). base: English shown as placeholder. */
export function trInField(obj, mapKey, sub, lang, onChange, opts = {}) {
  const base = opts.base ?? (lang === BASE ? undefined : trIn(obj, mapKey, sub, BASE));
  return make({
    ...opts,
    lang,
    value: ownTrIn(obj, mapKey, sub, lang) ?? "",
    base,
    // empty = no value of its own (English: back to the default; other languages: back to English)
    onInput: (v) => (setTrIn(obj, mapKey, sub, lang, v.trim() ? v : lang === BASE ? undefined : ""), onChange?.(v)),
  });
}

/** Small "PL" chip next to a heading, so it's clear which language a card edits. */
export function langNote(lang) {
  return lang && lang !== BASE ? h("span.badge.lang", lang.toUpperCase()) : null;
}
