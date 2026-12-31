// @ts-check
// Section templates (the model template) · what a model gives its template: the variables (the catalog the editor
// offers, by id – the page words them) and their values for one model on one site, in that site's language. A
// template's inputs are what you fill in on each model (model.inputs; translated in i18n.<lang>.inputs).
import { localizeModel, tr } from "../../../core/lang.js";
import { formatDate } from "../../../core/text.js";
import { enabledExpansions, enabledUpgrades } from "../template/expansions.js";
import { tipLink } from "../tips.js";
import { filamentName, filamentsOf } from "../../filaments/filaments.js";
import { itemDefault, plansFor, planVars, sortedUpdates } from "../template/model.js";

/**
 * @typedef {{ id: string, type: "text" | "number" | "yesno" | "list", as?: string, link?: boolean,
 *   fields?: { id: string, type: "text" | "number" | "yesno" | "list", fields?: { id: string, type: string }[] }[] }} VarDef
 * @typedef {{ id: string, label: string, kind: "text" | "longtext" | "yesno" | "lines", default?: any,
 *   when?: string, auto?: string, suggestions?: string[], i18n?: Record<string, any>, price?: boolean,
 *   legacy?: { var?: string, sec?: string, item?: string, custom?: boolean, text?: boolean } }} InputDef
 */

/** The variables every model has (the page's labels name them: var_<id>, field_<id>); `link`: an address a link can go to. @type {VarDef[]} */
export const MODEL_VARS = [
  { id: "game", type: "text" },
  { id: "title", type: "text" },
  { id: "summary", type: "text" },
  { id: "filament", type: "number" },
  { id: "filamentNames", type: "text" },
  {
    id: "filaments",
    type: "list",
    as: "usedFilament",
    fields: [
      { id: "name", type: "text" },
      { id: "brand", type: "text" },
      { id: "material", type: "text" },
      { id: "color", type: "text" },
    ],
  },
  { id: "bedX", type: "number" },
  { id: "bedY", type: "number" },
  { id: "parts", type: "number" },
  { id: "plates", type: "number" },
  { id: "printSettings", type: "text" },
  { id: "box", type: "text" },
  { id: "allIn", type: "yesno" },
  { id: "printablesUrl", type: "text", link: true },
  { id: "makerworldUrl", type: "text", link: true },
  { id: "tipLink", type: "text", link: true },
  { id: "site", type: "text" },
  {
    id: "features",
    type: "list",
    as: "feature",
    fields: [
      { id: "title", type: "text" },
      { id: "text", type: "text" },
    ],
  },
  {
    id: "expansions",
    type: "list",
    as: "expansion",
    fields: [
      { id: "name", type: "text" },
      { id: "note", type: "text" },
    ],
  },
  {
    id: "upgrades",
    type: "list",
    as: "upgrade",
    fields: [
      { id: "name", type: "text" },
      { id: "note", type: "text" },
    ],
  },
  {
    id: "updates",
    type: "list",
    as: "update",
    fields: [
      { id: "date", type: "text" },
      { id: "version", type: "text" },
      { id: "text", type: "text" },
      { id: "items", type: "list" },
    ],
  },
  ...["plans", "plansNew", "plansUpdate"].map(
    (id) =>
      /** @type {VarDef} */ ({
        id,
        type: "list",
        as: "plan",
        fields: [
          { id: "game", type: "text" },
          { id: "full", type: "text" },
          { id: "expansions", type: "text" },
          { id: "text", type: "text" },
        ],
      }),
  ),
];

/** The sites a model's listing goes to; their ids are what [if=site=…] compares. */
export const SITES = ["printables", "makerworld", "forum"];

/** An input's kind as a variable's type. @param {InputDef} i @returns {VarDef} */
export const inputVar = (i) => ({
  id: i.id,
  type: i.kind === "yesno" ? "yesno" : i.kind === "lines" ? "list" : "text",
  as: i.kind === "lines" ? "line" : undefined,
});

/**
 * A model's variables on a site, in that site's language.
 * @param {any} model @param {{ inputs?: InputDef[] }} next the template
 * @param {any} ctx models/context.js ctxFor() (in `lang`)
 * @param {{ site: string, lang: string }} opts @returns {Record<string, any>}
 */
export function modelScope(model, next, ctx, { site, lang }) {
  const m = localizeModel(model, lang, ctx.gameNames);
  const stats = m.stats || {};
  const note = (/** @type {any} */ v) =>
    String(v ?? "")
      .replace(/\s+/g, " ")
      .trim();
  const named = (/** @type {string[]} */ names, /** @type {Record<string, string>} */ notes) =>
    names.map((n) => ({ name: ctx.itemNames?.[n] || n, note: note(notes?.[n]) }));
  const plans = (/** @type {string} */ filter) =>
    plansFor({ filter }, model, ctx.plans || []).map((p) => {
      const v = planVars(p, "{{expansions}}", { lang, gameNames: ctx.gameNames });
      return { game: v.game, full: v.game + v.expansions, expansions: v.expansions, text: v.text, when: v.when };
    });
  const filaments = filamentsOf(ctx.filaments, model);
  /** @type {Record<string, any>} */
  const scope = {
    game: m.game || "",
    title: m.title || "",
    summary: m.summary || "",
    filament: stats.filament ?? "",
    filamentNames: filaments.map(filamentName).join(", "),
    filaments: filaments.map((f) => ({
      name: filamentName(f),
      brand: f.brand,
      material: f.material,
      color: f.name,
    })),
    bedX: stats.bedX ?? "",
    bedY: stats.bedY ?? "",
    parts: stats.parts ?? "",
    plates: stats.plates ?? "",
    printSettings: stats.printSettings ?? "",
    box: ctx.box || "",
    allIn: !!model.allIn,
    printablesUrl: model.published?.printables?.url || "",
    makerworldUrl: model.published?.makerworld?.url || "",
    tipLink: tipLink(ctx.tipUrl, model, site),
    site,
    features: (m.features || [])
      .filter((f) => f.on !== false && String(f.title || "").trim())
      .map((f) => ({ title: f.title.trim(), text: String(f.text || "").trim() })),
    expansions: named(enabledExpansions(m, ctx), m.expansionNotes),
    upgrades: named(enabledUpgrades(m, ctx), m.upgradeNotes),
    updates: sortedUpdates(m).map((u) => ({
      date: formatDate(u.date),
      version: u.version || "",
      text: u.text || "",
      items: (u.items || []).filter((x) => String(x ?? "").trim()),
    })),
    plans: plans("all"),
    plansNew: plans("new"),
    plansUpdate: plans("update"),
  };
  for (const i of next.inputs || []) scope[i.id] = inputValue(i, m, ctx, lang);
  return scope;
}

/**
 * An input's value for a model: what the model set (model.inputs, in the language), or the input's default – a yes /
 * no input with a "when" goes by the model's files (a file name matching it: yes).
 * @param {InputDef} i @param {any} m the model in the language @param {any} ctx @param {string} lang
 */
export function inputValue(i, m, ctx, lang) {
  const own = m.inputs?.[i.id];
  if (own !== undefined && own !== null)
    return Array.isArray(own) ? own.filter((/** @type {any} */ x) => String(x ?? "").trim()) : own;
  if (i.kind === "yesno") return i.when ? itemDefault({ when: i.when, on: !!i.default }, ctx) : !!i.default;
  return tr(i, "default", lang) ?? (i.kind === "lines" ? [] : "");
}

/** Whether a yes / no input follows the model's files (it has a "when" and the model didn't set it). @param {InputDef} i @param {any} model */
export const inputIsAuto = (i, model) => i.kind === "yesno" && !!i.when && typeof model.inputs?.[i.id] !== "boolean";

/* ---------- what the editor offers ---------- */

/**
 * @typedef {{ list: string, as: string }} Loop
 * @typedef {{ path: string, label: string, type?: string, group?: string, link?: boolean }} Choice
 * @typedef {{ name: (id: string) => string, field: (list: string, field: string) => string, item: string,
 *   part?: (id: string) => string,
 *   groups: { model: string, inputs: string, item: string } }} Words
 *   name: a model variable's name (game, features…); field: a list's item field's name (features + title); item:
 *   "{list} › {field}" ("Feature › Title"); part: a short name for a variable with fields ("Insert › Link"); groups: the variable picker's groups ("{list}": a repeat's item)
 */

/**
 * The variables and lists the editor offers for a template, aware of the repeats the caret is in, and the name each
 * variable's pill shows. @param {{ inputs?: InputDef[] }} next @param {Words} w
 * @param {VarDef[]} [vars] what a record of the template's kind has (a model's; an offer's: sell/sections/scope.js)
 */
export function catalog(next, w, vars = MODEL_VARS) {
  const inputs = (next.inputs || []).map((i) => ({ ...inputVar(i), label: i.label }));
  /** The variable a list's path is: a model's, an input, or a field of an item a repeat is on. @param {string} path @param {Loop[]} loops */
  const listOf = (path, loops) => {
    const top = vars.find((v) => v.id === path) || inputs.find((v) => v.id === path);
    if (top) return { def: top, label: "label" in top ? String(top.label) : w.name(top.id) };
    const [as, field] = path.split(".");
    const loop = loops.find((l) => l.as === as);
    const owner = loop && listOf(loop.list, loops);
    const f = owner?.def.fields?.find((x) => x.id === field);
    return f
      ? { def: { id: field, type: f.type, as: "item", fields: f.fields }, label: w.field(owner.def.id, field) }
      : null;
  };
  const itemLabel = (/** @type {Loop} */ l, /** @type {Loop[]} */ loops) => listOf(l.list, loops)?.label || l.list;
  const fieldsOf = (/** @type {Loop} */ l, /** @type {Loop[]} */ loops) => {
    const def = listOf(l.list, loops)?.def;
    const group = w.groups.item.replace("{list}", itemLabel(l, loops));
    if (!def?.fields?.length) return [{ path: l.as, label: itemLabel(l, loops), type: "text", group }];
    return def.fields.map((f) => ({
      path: `${l.as}.${f.id}`,
      label: w.item.replace("{list}", itemLabel(l, loops)).replace("{field}", w.field(def.id, f.id)),
      type: f.type,
      group,
    }));
  };
  // a variable that is one thing with fields (an offer's only insert): the fields after it, named by it
  const model = vars.flatMap((v) => [
    { path: v.id, label: w.name(v.id), type: v.type, group: w.groups.model, link: v.link },
    ...(v.type === "list" ? [] : v.fields || []).map((f) => ({
      path: `${v.id}.${f.id}`,
      label: w.item.replace("{list}", (w.part || w.name)(v.id)).replace("{field}", w.field(v.id, f.id)),
      type: f.type,
      group: w.groups.model,
    })),
  ]);
  const own = inputs.map((i) => ({ path: i.id, label: i.label, type: i.type, group: w.groups.inputs }));
  return {
    /** what a pill shows */
    label(/** @type {string} */ path, /** @type {Loop[]} */ loops) {
      const loop = [...loops].reverse().find((l) => path === l.as || path.startsWith(`${l.as}.`));
      if (loop) return fieldsOf(loop, loops).find((c) => c.path === path)?.label || path;
      return [...model, ...own].find((c) => c.path === path)?.label || path;
    },
    /** what a condition checks, or a variable put in: the innermost repeat's item first */
    vars: (/** @type {Loop[]} */ loops) => [
      ...[...loops].reverse().flatMap((l) => fieldsOf(l, loops)),
      ...model,
      ...own,
    ],
    /** the variables a link can go to */
    links: () => model.filter((c) => "link" in c && c.link),
    /** what a repeat goes over */
    lists: (/** @type {Loop[]} */ loops) =>
      [...[...loops].reverse().flatMap((l) => fieldsOf(l, loops)), ...model, ...own].filter((c) => c.type === "list"),
  };
}
