// @ts-check
// Teaching a sale portal how its "new offer" form is filled in: on the portal's page you pick each field (the title,
// the description, the photos…) and, on a form of several screens, the button that goes on to the next one. What you
// taught is kept on the portal (portals.json `taught`); the Sell page will fill offers in with it. Nothing here clicks
// the portal's final button: it's only recorded, so a fill knows where the form ends.
//
// A screen's fields are in the order a fill goes through them: a field that appears only after another is answered
// (OLX: the category's own fields, like the condition, after the category) comes after it. Besides the offer's own
// fields (title, description…) a screen can have your own ones with a fixed answer (a parcel size, "private person").
//
// taught = { at (ISO), url (where the form starts), screens: [screen], final: button | null,
//            startOver: button | null (the portal offers to continue an unfinished offer first: a fill starts over) }
// screen = { id, url, fields: [field], next: button | null }   (next: how to reach the screen after it)
// field  = { id ("title"… or your own field's id), name? (your own field's), answer? (what a fill puts in: your own
//            fields, the category), answers? (the category's for an offer type: { insert: … }), sel (CSS), control, label (the page's name for it), sample, max? (the page's
//            character limit), min? (its least), drop? (the photo area, when a file field appears only once it's
//            used), multiple?, options? (a list's choices: read off the page) }
// control = "input" | "textarea" | "editable" | "select" | "choice" (radio buttons, a row of buttons, the site's own
//           list) | "check" | "file"
// A game fact's field (players, play time…: facts.js) is chosen per offer from the game's BGG facts among its
// options; its answer, when given, is what's chosen when none fits.
// button = { sel, text }
import { OFFER_TYPES } from "./template/defaults.js";
import { newId } from "../../core/id.js";
import { FACTS } from "./facts.js";

/**
 * The offer's fields a portal's form is taught. `need`: an offer can't go out without it. `kind`: what a field like it
 * is – text (typed), file (photos), choice (picked from a list: a select, radio buttons or the site's own dropdown).
 * `when`: only for a portal whose own form asks for it (portals.js fields). `answer`: you say what a fill picks
 * (the category: the same for every offer). `fact`: one of the game's facts (facts.js), chosen per offer.
 * @type {{ id: string, kind: string, need: boolean, answer?: boolean, when?: string, fact?: boolean }[]}
 */
export const TEACH_FIELDS = [
  { id: "category", kind: "choice", need: false, answer: true },
  { id: "title", kind: "text", need: true },
  { id: "description", kind: "text", need: true },
  { id: "photos", kind: "file", need: true },
  { id: "price", kind: "text", need: true, when: "price" },
  { id: "condition", kind: "choice", need: false, when: "condition" },
  { id: "exchange", kind: "choice", need: false, when: "exchange" },
  // the game's facts (BGG), where the form asks for them (OLX's Gry planszowe: Liczba graczy, Czas gry, Wiek…)
  ...FACTS.map((id) => ({ id, kind: "choice", need: false, fact: true })),
];

/** A game fact's field (chosen per offer from the game's facts). @param {string} id */
export const isFact = (id) => FACTS.includes(id);

/** What your own field is: typed text, a choice from a list, or a checkbox / switch. */
export const OWN_KINDS = ["text", "choice", "check"];

/** The offer's fields to teach on this portal (price, condition, exchange only where its form asks for them). @param {any} portal */
export const teachFields = (portal) => TEACH_FIELDS.filter((f) => !f.when || portal?.fields?.[f.when]);

/** @param {number} n */
const newScreen = (n) => ({ id: `${newId("s")}${n}`, url: "", fields: [], next: null });

/** The panel's working copy: what the portal was taught before, or one empty screen. @param {any} portal */
export function newDraft(portal) {
  const t = portal?.taught;
  if (t?.screens?.length)
    return structuredClone({
      screens: t.screens,
      final: t.final || null,
      startOver: t.startOver || null,
      url: t.url || "",
    });
  return { screens: [newScreen(1)], final: null, startOver: null, url: portal?.url || "" };
}

/** Where a field is: { screen, at } (indexes), or null. @param {any} draft @param {string} id */
export function findField(draft, id) {
  for (let screen = 0; screen < draft.screens.length; screen++) {
    const at = draft.screens[screen].fields.findIndex((/** @type {any} */ f) => f.id === id);
    if (at >= 0) return { screen, at };
  }
  return null;
}

/** A field as taught, or null. @param {any} draft @param {string} id */
export function fieldOf(draft, id) {
  const w = findField(draft, id);
  return w ? draft.screens[w.screen].fields[w.at] : null;
}

/**
 * A field picked on screen i: picked again on the same screen it keeps its place (and its name and answer), else it
 * goes to the end of screen i (a field is on one screen). @param {any} draft @param {number} i @param {any} field
 */
export function setField(draft, i, field) {
  const w = findField(draft, field.id);
  if (w && w.screen === i) {
    const old = draft.screens[i].fields[w.at];
    draft.screens[i].fields[w.at] = {
      ...field,
      name: field.name ?? old.name,
      answer: field.answer ?? old.answer,
      answers: field.answers ?? old.answers,
    };
    return;
  }
  const old = w ? draft.screens[w.screen].fields.splice(w.at, 1)[0] : null;
  draft.screens[i].fields.push({
    ...field,
    name: field.name ?? old?.name,
    answer: field.answer ?? old?.answer,
    answers: field.answers ?? old?.answers,
  });
}

/** A field forgotten. @param {any} draft @param {string} id */
export function dropField(draft, id) {
  const w = findField(draft, id);
  if (w) draft.screens[w.screen].fields.splice(w.at, 1);
}

/** A field moved up (-1) or down (+1) on its screen: the order a fill goes through them. @param {any} draft @param {string} id @param {number} by */
export function moveField(draft, id, by) {
  const w = findField(draft, id);
  if (!w) return;
  const list = draft.screens[w.screen].fields;
  const to = w.at + by;
  if (to < 0 || to >= list.length) return;
  [list[w.at], list[to]] = [list[to], list[w.at]];
}

/** Your own field (not picked yet: it gets its place when it is). @param {string} name @param {string} kind -> { id, name, kind } */
export const ownField = (name, kind) => ({
  id: newId("f"),
  name: name.trim(),
  kind: OWN_KINDS.includes(kind) ? kind : "text",
});

/** The next screen (after the last one). @param {any} draft */
export function addScreen(draft) {
  draft.screens.push(newScreen(draft.screens.length + 1));
  return draft.screens.length - 1;
}

/** A screen taken out with what was picked on it; the last one left has no "next". @param {any} draft @param {number} i */
export function removeScreen(draft, i) {
  if (draft.screens.length < 2) return;
  draft.screens.splice(i, 1);
  const last = draft.screens.at(-1);
  if (last) last.next = null;
}

/** The offer's fields not picked yet that an offer needs. @param {any} draft @param {any} portal */
export const missingFields = (draft, portal) =>
  teachFields(portal)
    .filter((f) => f.need && !findField(draft, f.id))
    .map((f) => f.id);

/** Screens (all but the last) without their "next" button: a fill couldn't go on from them. @param {any} draft */
export const missingNext = (draft) =>
  draft.screens
    .slice(0, -1)
    .map((/** @type {any} */ s, /** @type {number} */ i) => (s.next ? -1 : i))
    .filter((/** @type {number} */ i) => i >= 0);

/** Fields that need an answer and have none (your own fields, the category). @param {any} draft */
export const missingAnswers = (draft) =>
  draft.screens
    .flatMap((/** @type {any} */ s) => s.fields)
    .filter((/** @type {any} */ f) => needsAnswer(f) && !String(f.answer ?? "").trim())
    .map((/** @type {any} */ f) => f.id);

/** The offer types the category can be taught another answer for (`answers: { <type>: option }`; empty: `answer`). */
export const CATEGORY_TYPES = OFFER_TYPES.filter((t) => t !== "game");

/** A field whose answer you give: your own ones (not a checkbox: on is its answer) and the category. @param {any} f */
export const needsAnswer = (f) =>
  f.id === "category" || (!TEACH_FIELDS.some((t) => t.id === f.id) && f.control !== "check");

/**
 * What's saved on the portal: the screens with something on them (empty ones at the end dropped; the last one has
 * no "next"). @param {any} draft @param {string} [at] when (ISO) -> taught
 */
export function taughtFrom(draft, at = new Date().toISOString()) {
  const screens = structuredClone(draft.screens);
  while (screens.length > 1 && !screens.at(-1).fields.length) screens.pop();
  if (screens.length) screens.at(-1).next = null;
  return {
    at,
    url: draft.url || screens[0]?.url || "",
    screens,
    final: draft.final || null,
    startOver: draft.startOver || null,
  };
}

/**
 * The portal's limits read off its form (a title / description field's maxlength), for the ones you haven't set.
 * @param {any} portal @param {any} taught -> { titleMax?, textMax? } to merge into your changes to the portal
 */
export function limitsFrom(portal, taught) {
  const out = /** @type {{ titleMax?: number, textMax?: number }} */ ({});
  const max = (/** @type {string} */ id) => Number(fieldOf(taught, id)?.max) || 0;
  if (!Number(portal?.titleMax) && max("title")) out.titleMax = max("title");
  if (!Number(portal?.textMax) && max("description")) out.textMax = max("description");
  return out;
}

/**
 * How taught a portal is: none (never), partly (a field an offer needs, an answer, or a screen's "next" is
 * missing), taught. @param {any} portal -> { state, missing: field ids, noNext: screen indexes, noAnswer, screens, at }
 */
export function teachStatus(portal) {
  const t = portal?.taught;
  if (!t?.screens?.length) return { state: "none", missing: [], noNext: [], noAnswer: [], screens: 0, at: "" };
  const missing = missingFields(t, portal);
  const noNext = missingNext(t);
  const noAnswer = missingAnswers(t);
  return {
    state: missing.length || noNext.length || noAnswer.length ? "partly" : "taught",
    missing,
    noNext,
    noAnswer,
    screens: t.screens.length,
    at: t.at || "",
  };
}

/**
 * The words of a form's final button (publish it), in the portals' languages: picked as a screen's "next" it's
 * refused – a fill must never press it. The sites' publish forms have their own list (publish/page/dom.js).
 */
export const FINAL_WORDS = String.raw`^\W*(publish|post( it| ad)?|list( it| item)?|submit|confirm|place ad|dodaj( ogłoszenie)?|opublikuj|wystaw( ofertę| przedmiot)?|wyślij|zapisz|save)\W*$`;

/** The words before a field's least number of characters, beside it on the page ("Wpisz przynajmniej 16 znaków"). */
export const MIN_WORDS = String.raw`przynajmniej|co najmniej|minimum|at least|min\.?`;

/** A button that looks like the form's final one. @param {string} text */
export const looksFinal = (text) => new RegExp(FINAL_WORDS, "i").test(String(text || "").trim());
