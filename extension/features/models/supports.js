// @ts-check
// Whether a model prints with supports, read from its 3MFs, and the description's lines about it: "Supports: not
// needed" and "No supports needed" (the template's inputs below). A model not published yet follows its 3MFs by
// itself; a published one's text changes only when you say so (the Files tab offers it).
import { objectSettings, paintShares, platesOf } from "./project-mesh.js";
import { BASE, setTrIn, tr } from "../../core/lang.js";

/**
 * @typedef {{ on: boolean, all: boolean, names: string[] }} Supports all: every object; names: the ones with them
 */

/** The template's inputs that say it: a text ("not needed"), a yes / no line ("No supports needed."). */
export const NEEDED = "supportsNeeded";
export const NONE = "instructions_noSupports";

/** What the text says in the description, by its language. */
const WORDS = /** @type {Record<string, { needed: string, some: string, only: string }>} */ ({
  en: { needed: "needed", some: "needed for some parts", only: "needed only for " },
  pl: { needed: "potrzebny", some: "potrzebny do niektórych części", only: "potrzebny tylko do: " },
});

const yes = (/** @type {any} */ v) => v === "1" || v === 1 || v === true || v === "true";

/** Supports painted on by hand (state 1; 2 is a blocker). @param {string} model a .model file's text */
export const paintedSupports = (model) =>
  [...new Set([...model.matchAll(/(?:paint_supports|custom_supports)="([0-9A-Fa-f]+)"/g)].map((m) => m[1]))].some(
    (code) => paintShares(code).has(1),
  );

/**
 * What a 3MF prints with supports: what the slicer said when it's sliced, else its settings – the project's, an
 * object's or part's own; with "manual" supports only painted ones count.
 * @param {{ names: () => string[], text: (name: string) => Promise<string | null> }} zip
 * @param {any} settings the project's (threemf.js: Bambu Studio's names) @returns {Promise<Supports | null>} null: it doesn't say
 */
export async function readSupports(zip, settings) {
  if (!settings) return null;
  const xml = (await zip.text("Metadata/model_settings.config")) || "";
  const own = objectSettings(xml || (await zip.text("Metadata/Slic3r_PE_model.config")) || "");
  const plates = platesOf(xml);
  const printed = [...own].filter(([id]) => !plates || [...plates.keys()].some((k) => k.startsWith(`${id}:`)));
  const isOn = (/** @type {Record<string, string>} */ s, /** @type {boolean} */ base) => {
    const v = s.enable_support ?? s.support_material;
    return v === undefined ? base : yes(v);
  };
  const base = yes(settings.enable_support);
  const manual = /manual/i.test(settings.support_type || "") || settings.support_auto === "0";
  const none = { on: false, all: false, names: [] };
  const withThem = printed.filter(([, o]) => isOn(o.own, base) || o.parts.some((p) => isOn(p.own, false)));
  if (printed.length ? !withThem.length : !base) return none;
  // sliced: whether any came out of it
  const said = [
    ...((await zip.text("Metadata/slice_info.config")) || "").matchAll(/key="support_used" value="(\w+)"/g),
  ];
  const plateCount = plates ? new Set(plates.values()).size : 1;
  if (said.length && said.length >= plateCount && said.every((m) => m[1] === "false")) return none;
  if (manual) {
    let painted = false;
    for (const n of zip.names()) if (/\.model$/i.test(n)) painted ||= paintedSupports((await zip.text(n)) || "");
    if (!painted) return none;
  }
  const names = withThem.map(([, o]) => o.own.name || "").filter(Boolean);
  return { on: true, all: withThem.length === printed.length, names: [...new Set(names)] };
}

/** Several 3MFs' together. @param {(Supports | null)[]} list @returns {Supports | null} */
export function mergeSupports(list) {
  const known = /** @type {Supports[]} */ (list.filter(Boolean));
  if (!known.length) return null;
  return {
    on: known.some((s) => s.on),
    all: known.every((s) => s.all),
    names: [...new Set(known.flatMap((s) => s.names))],
  };
}

/** What the description would say. @param {Supports} s @param {string} lang */
export function supportsText(s, lang) {
  const w = WORDS[lang] || WORDS[BASE];
  if (s.all) return w.needed;
  if (!s.names.length || s.names.length > 3) return w.some;
  return (
    w.only +
    s.names
      .map((n) =>
        n
          .replace(/\.(stl|step|stp|obj)$/i, "")
          .replace(/[\s_-]+/g, " ")
          .trim(),
      )
      .join(", ")
  );
}

/**
 * The template's lines that say there are none while the 3MF prints with them. @param {any} model
 * @param {{ inputs?: any[] }} template @returns {string[]} the inputs' ids
 */
export function wrongLines(model, template) {
  if (!model.files?.analysis?.supports?.on) return [];
  return (template.inputs || [])
    .filter((i) => {
      const own = model.inputs?.[i.id];
      if (i.id === NONE) return own ?? !!i.default;
      return i.id === NEEDED && (own === undefined || own === null || own === tr(i, "default", BASE));
    })
    .map((i) => i.id);
}

/** Those lines put right. @param {any} model @param {{ inputs?: any[] }} template */
export function putRight(model, template) {
  const s = model.files?.analysis?.supports;
  for (const id of wrongLines(model, template)) {
    if (id === NONE) setTrIn(model, "inputs", NONE, BASE, false);
    else for (const lang of Object.keys(WORDS)) setTrIn(model, "inputs", NEEDED, lang, supportsText(s, lang));
  }
}

/**
 * After its files are read: a model published nowhere says what its 3MFs do – and again what the template says when
 * they print without. What you set yourself stays. @param {any} model @param {{ inputs?: any[] }} template
 */
export function followSupports(model, template) {
  if (Object.values(model.published || {}).some((p) => p?.url)) return;
  const auto = model.files.supportsSet;
  if (auto) {
    // what it set last time, unless you changed it since
    for (const [id, v] of Object.entries(auto)) {
      if (model.inputs?.[id] !== v) continue;
      delete model.inputs[id];
      for (const L of Object.values(model.i18n || {})) delete (/** @type {any} */ (L).inputs?.[id]);
    }
    delete model.files.supportsSet;
  }
  const ids = wrongLines(model, template).filter((id) => model.inputs?.[id] === undefined);
  if (!ids.length) return;
  putRight(model, { inputs: (template.inputs || []).filter((i) => ids.includes(i.id)) });
  model.files.supportsSet = Object.fromEntries(ids.map((id) => [id, model.inputs[id]]));
}
