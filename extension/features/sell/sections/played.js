// @ts-check
// Section templates · the sell template's Condition from before offers knew your plays (the app's start-up, once:
// state.js). The ticks "New, still in shrink" and "Played a few times" become lines by what the offer says of its plays
// (`played`, `plays`: ../auto.js), with a line for their number and one for a game never played; "Cards sleeved" follows
// the sleeves the offer lists; "Complete, components counted" is off until you tick it. The template's own words stay.
import { BASE } from "../../../core/lang.js";

const GONE = ["condition_shrink", "condition_played"];

/** The words of the new lines, and the ones of "a few times" the number takes the place of. */
const WORDS = {
  en: {
    exact: "Played {{timesPlayed}}, in very good condition",
    unplayed: "Opened, never played",
    few: /a few times|several times/i,
  },
  pl: {
    exact: "{{timesPlayed}}, stan bardzo dobry",
    unplayed: "Rozpakowana, nierozegrana",
    few: /kilka (?:partii|razy)/i,
  },
};

/** Whether a template still has the ticks. @param {any} template */
export const needsPlayed = (template) =>
  !!template?.inputs?.some((/** @type {any} */ i) => GONE.includes(i.id)) && template.kind !== "list";

/** A section's text with the ticks as lines by `played`. @param {string} text @param {string} lang */
export function playedText(text, lang) {
  if (typeof text !== "string") return text;
  const words = WORDS[/** @type {"en" | "pl"} */ (lang)] || (WORDS.pl.few.test(text) ? WORDS.pl : WORDS.en);
  return text
    .split("\n")
    .flatMap((line) => {
      const m = line.match(/^(.*\[if=condition_played\](?:\[if=[^\]]*\])*)([^[]*)((?:\[\/if\])+.*)$/);
      if (!m) return [line];
      const exact = words.few.test(m[2]) ? m[2].replace(words.few, "{{timesPlayed}}") : words.exact;
      const as = (/** @type {string} */ value) => m[1].replace("[if=condition_played]", `[if=played=${value}]`);
      return [as("unplayed") + words.unplayed + m[3], as("exact") + exact + m[3], line];
    })
    .join("\n")
    .replaceAll("[if=condition_shrink]", "[if=played=new]")
    .replaceAll("[if=condition_played]", "[if=played=rough]");
}

/** Every version of a section's text (a template's section, or an offer's own). @param {any} sec @param {string} lang */
function versions(sec, lang) {
  if (!sec) return;
  if (sec.text !== undefined) sec.text = playedText(sec.text, lang);
  for (const [l, text] of Object.entries(sec.langs || {})) sec.langs[l] = playedText(text, l);
  for (const [p, text] of Object.entries(sec.variants || {})) sec.variants[p] = playedText(text, "");
}

/** The template and the offers' own texts changed, in place. @param {any} template @param {any[]} offers */
export function addPlayed(template, offers) {
  const lang = template.lang || BASE;
  for (const sec of template.sections || []) versions(sec, lang);
  template.inputs = template.inputs
    .filter((/** @type {any} */ i) => !GONE.includes(i.id))
    .map((/** @type {any} */ i) =>
      i.id === "condition_sleeved"
        ? { ...i, auto: "sleeves" }
        : i.id === "condition_complete"
          ? { ...i, default: false }
          : i,
    );
  for (const o of offers)
    for (const st of Object.values(o.sections || {})) {
      versions(st, lang);
      versions(/** @type {any} */ (st)?.base, lang);
    }
}
