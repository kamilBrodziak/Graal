// The teaching panel's state (<g-sell-teach-panel> reads and writes it): the portal, what's picked so far (the draft,
// kept in chrome.storage `portalTeach`, so a page load – a form of several pages, a login – keeps it), the screen
// you're on, which taught fields this page has, and the work: picking, trying, saving (`portalTaught:<portal>`,
// taken into portals.json by the app: ../teach-sync.js).
import { reactive, toRaw } from "../../../core/vendor/reactivity.js";
import { watchBurst } from "../../../core/data/autosave.js";
import { send } from "./bridge.js";
import {
  TEACH_FIELDS,
  teachFields,
  findField,
  fieldOf,
  setField,
  dropField,
  moveField,
  ownField,
  addScreen,
  removeScreen,
  missingFields,
  missingNext,
  missingAnswers,
  taughtFrom,
  FINAL_WORDS,
  MIN_WORDS,
  isFact,
} from "../teaching.js";
import { chooseOption, gameFacts } from "../facts.js";

/**
 * portal: the portal taught ({ id, name, url, fields, titleMax, textMax }); draft: teaching.js's; cur: the screen
 * you're on; here: { <field id | "next" | "final">: found on this page }; picking: what a pick waits for; note: the
 * last pick's or try's outcome ({ key, kind: ok | warn, vars }); saved: when it was last saved (this teaching).
 */
export const tp = reactive({
  ready: false,
  none: false,
  portal: null,
  draft: null,
  cur: 0,
  url: "",
  here: {},
  picking: "",
  note: null,
  saved: "",
});

const KINDS = Object.fromEntries(TEACH_FIELDS.map((f) => [f.id, f.kind]));
/** What a field is picked as: the offer's fields by their kind, your own by theirs. */
export const kindOf = (f) => KINDS[f.id] || f.kind || "text";
/** The offer's fields for this portal, and your own fields not picked yet (draft.own). */
export const offerFields = () => teachFields(tp.portal);

/** The teaching left by the app (and by this panel before a page load). -> false when there's none for this tab */
export async function init() {
  const { portalTeach: t } = await chrome.storage.local.get("portalTeach");
  if (!t?.portal || !t.draft) return false;
  tp.portal = t.portal;
  t.draft.own ||= [];
  tp.draft = t.draft;
  tp.cur = Math.min(t.cur || 0, t.draft.screens.length - 1);
  tp.saved = t.saved || "";
  const where = await send("where");
  tp.url = where?.url || "";
  // the form's start: the first page you teach on (after a login, the portal's own address for it)
  if (!tp.draft.url) tp.draft.url = tp.url;
  if (!tp.draft.screens[tp.cur].url) tp.draft.screens[tp.cur].url = tp.url;
  tp.ready = true;
  // kept for the next page load
  watchBurst(
    () => [tp.draft, tp.cur, tp.saved],
    async () => {
      const { portalTeach: now } = await chrome.storage.local.get("portalTeach");
      if (!now) return;
      await chrome.storage.local.set({
        portalTeach: { ...now, draft: structuredClone(toRaw(tp.draft)), cur: tp.cur, saved: tp.saved },
      });
    },
  );
  await look();
  return true;
}

/** Which taught fields and buttons this page has now. */
export async function look() {
  const sels = {};
  for (const s of tp.draft.screens) {
    for (const f of s.fields) sels[f.id] = f.sel || f.drop;
    if (s.next) sels[`next:${s.id}`] = s.next.sel;
  }
  if (tp.draft.final) sels.final = tp.draft.final.sel;
  if (tp.draft.startOver) sels.startOver = tp.draft.startOver.sel;
  tp.here = (await send("check", { sels })) || {};
}

/** Pick a field on the page for the screen you're on (Esc stops). `f`: an offer field or one of your own. */
export async function pick(f) {
  tp.picking = f.id;
  tp.note = null;
  const r = await send("pickField", { kind: kindOf(f), minWords: MIN_WORDS });
  tp.picking = "";
  if (!r) return;
  if (r.error || r.__error) {
    tp.note = { key: r.__error ? "failed" : `err_${r.error}`, kind: "warn", vars: { error: r.__error || "" } };
    return;
  }
  const own = tp.draft.own.find((o) => o.id === f.id);
  setField(tp.draft, tp.cur, { id: f.id, ...(own ? { name: own.name, kind: own.kind } : {}), ...r });
  if (own) tp.draft.own = tp.draft.own.filter((o) => o.id !== f.id);
  tp.note = { key: r.sel ? "picked" : "pickedDrop", kind: "ok", vars: { label: r.label || "" } };
  await look();
}

/** The options of a list you opened on the page (the site's own lists exist only while open). */
export async function readOptions(f) {
  tp.note = null;
  const r = await send("readOptions");
  const options = r?.options || [];
  if (!options.length) {
    tp.note = { key: "noOptions", kind: "warn", vars: {} };
    return;
  }
  const field = fieldOf(tp.draft, f.id);
  if (field) field.options = options;
  tp.note = { key: "readOptions", kind: "ok", vars: { n: options.length } };
}

/** A made-up game's facts (BGG's shape): what a game fact's field would choose, shown while teaching. */
export const SAMPLE_GAME = {
  name: "Example Game",
  minPlayers: 1,
  maxPlayers: 4,
  minPlayTime: 60,
  maxPlayTime: 90,
  minAge: 12,
  publishers: ["Example Games GmbH", "Rebel Sp. z o.o."],
  categories: ["Economic", "City Building"],
};
/** A game fact field's choice for the sample game (its answer when none fits), or "". */
export const sampleChoice = (f) =>
  isFact(f.id) ? chooseOption(f.id, gameFacts(SAMPLE_GAME), f.options || []) || f.answer || "" : "";

/** The screen's "next" button (role next), the form's final one (role final: recorded, never pressed), or the
 * button that starts over when the portal offers to continue an unfinished offer first (role startOver). */
export async function pickButton(role) {
  tp.picking = role;
  tp.note = null;
  const r = await send("pickButton", { final: FINAL_WORDS });
  tp.picking = "";
  if (!r) return;
  if (r.error || r.__error) {
    tp.note = { key: r.__error ? "failed" : `err_${r.error}`, kind: "warn", vars: { error: r.__error || "" } };
    return;
  }
  const button = { sel: r.sel, text: r.text };
  if (role === "final") tp.draft.final = button;
  else if (role === "startOver") tp.draft.startOver = button;
  else if (r.looksFinal) {
    // a fill would press "next": never the button that publishes
    tp.note = { key: "nextIsFinal", kind: "warn", vars: { text: r.text } };
    return;
  } else {
    tp.draft.screens[tp.cur].next = button;
    if (tp.cur === tp.draft.screens.length - 1) addScreen(tp.draft);
  }
  tp.note = { key: `picked_${role}`, kind: "ok", vars: { text: r.text } };
  await look();
}

/** Made-up values for trying a field: what a fill would put there. */
const SAMPLES = {
  title: "Graal test – Example Game + 2 expansions",
  description: "Graal test: your offer's description goes here.\n\n• Example Game (PL)\n• Example Expansion",
  price: "123",
};
/** Try a taught field: the sample typed in, a made-up picture for the photos, its answer chosen (a game fact: what
 * the made-up game's facts choose; any other list: its first option when it has no answer). */
export async function tryField(f) {
  tp.note = null;
  const value = isFact(f.id)
    ? sampleChoice(f)
    : f.answer ||
      SAMPLES[f.id] ||
      (f.control === "choice" || f.control === "select" ? f.options?.[0] : "") ||
      "Graal test";
  if (!value) {
    tp.note = { key: "noTryValue", kind: "warn", vars: {} };
    return;
  }
  const r = await send("tryField", { rule: toRaw(f), value, final: FINAL_WORDS });
  if (r?.ok) tp.note = { key: `tried_${r.how}`, kind: "ok", vars: { value } };
  else if (r?.error === "noOption") tp.note = { key: "err_noOption", kind: "warn", vars: { text: r.text } };
  else tp.note = { key: r?.__error ? "failed" : "err_notFound", kind: "warn", vars: { error: r?.__error || "" } };
}

/** Scroll to a taught field (or button) and mark it. */
export async function show(rule) {
  const r = await send("showField", { sel: rule.sel, drop: rule.drop });
  if (!r?.found) tp.note = { key: "err_notFound", kind: "warn", vars: {} };
}

export const forget = (id) => dropField(tp.draft, id);
export const move = (id, by) => moveField(tp.draft, id, by);
export const setAnswer = (id, answer) => {
  const f = fieldOf(tp.draft, id);
  if (f) f.answer = answer;
};
/** The category's answer for an offer type (empty: the same as a game's). */
export const setTypeAnswer = (id, type, answer) => {
  const f = fieldOf(tp.draft, id);
  if (!f) return;
  const answers = (f.answers ||= {});
  if (answer) answers[type] = answer;
  else delete answers[type];
};
/** Your own field, to pick next (it gets its place on the screen you pick it on). */
export function addOwn(name, kind) {
  if (!name.trim()) return;
  tp.draft.own.push(ownField(name, kind));
}
export const dropOwn = (id) => (tp.draft.own = tp.draft.own.filter((o) => o.id !== id));

/** Go to a screen: you clicked the portal's "next" yourself, the panel follows. */
export async function goScreen(i) {
  tp.cur = i;
  if (!tp.draft.screens[i].url) tp.draft.screens[i].url = tp.url;
  tp.note = null;
  await look();
}
export function newScreen() {
  tp.cur = addScreen(tp.draft);
  tp.draft.screens[tp.cur].url = tp.url;
}
export function dropScreen(i) {
  removeScreen(tp.draft, i);
  tp.cur = Math.min(tp.cur, tp.draft.screens.length - 1);
}
export const clearNext = () => (tp.draft.screens[tp.cur].next = null);
export const clearFinal = () => (tp.draft.final = null);
export const clearStartOver = () => (tp.draft.startOver = null);

/** What's still missing before an offer could be filled in: { fields, noNext (screen numbers), noAnswer }. */
export const missing = () => ({
  fields: missingFields(tp.draft, tp.portal),
  noNext: missingNext(tp.draft).map((i) => i + 1),
  noAnswer: missingAnswers(tp.draft),
});

/** Saved for the app (it takes it into portals.json when it's open, or the next time it opens). */
export async function save() {
  const taught = taughtFrom(toRaw(tp.draft));
  const p = tp.portal;
  await chrome.storage.local.set({
    [`portalTaught:${p.id}`]: {
      portalId: p.id,
      name: p.name,
      portal: { titleMax: p.titleMax, textMax: p.textMax },
      taught,
    },
  });
  tp.saved = taught.at;
}

export { findField };
