// @ts-check
// Description templates · a model against its template: empty model, section state, items on / off, variables, texts, plans.
import { fillVars } from "../../../core/md.js";
import { compareVersions } from "../../../core/text.js";
import { tr } from "../../../core/lang.js";

/* ---------- model helpers ---------- */

/** A new model (the model template's inputs: their defaults until it sets them). @param {string} id */
export function emptyModel(id) {
  const now = new Date().toISOString();
  return {
    schema: 1,
    id,
    game: "",
    title: "",
    titleMakerWorld: "",
    summary: "",
    privateNotes: "",
    createdAt: now,
    updatedAt: now,
    published: { printables: null, makerworld: null },
    files: { folder: "", photosDir: "", stlDir: "", threeMf: [], photoOrder: [], photoExcluded: [], extraSets: [] },
    stats: { filament: "", bedX: "", bedY: "", parts: "", plates: "", printSettings: "" },
    inputs: {},
    sections: {},
    features: [],
    expansions: {},
    expansionNotes: {},
    upgrades: {},
    upgradeNotes: {},
    updates: [],
    tags: { extra: [], removed: [] },
  };
}

export function regex(src) {
  try {
    return src ? new RegExp(src, "i") : null;
  } catch {
    return null;
  }
}

export function sectionState(model, sid) {
  if (!model.sections[sid]) model.sections[sid] = {};
  return model.sections[sid];
}

/** Default on/off of a preset item for this model's files. */
export function itemDefault(item, ctx) {
  const re = regex(item.when);
  if (re) return (ctx.files || []).some((f) => re.test(f));
  return !!item.on;
}

export function itemOn(model, section, item, ctx) {
  const st = model.sections?.[section.id]?.items?.[item.id];
  return typeof st === "boolean" ? st : itemDefault(item, ctx);
}

export function buildVars(model, template) {
  const vars = {};
  for (const v of template.vars || []) vars[v.id] = v.default ?? "";
  const { i18n: _i18n, ...stats } = model.stats || {};
  Object.assign(vars, { game: model.game }, stats);
  for (const [k, v] of Object.entries(model.vars || {})) if (v !== undefined && v !== null) vars[k] = v;
  return vars;
}

/** Text for a list item after placeholders; null = skipped (missing var). */
/** An item's text for this model: the model's own override (`sections[id].overrides[itemId]`) or the template's. */
export function itemSource(model, section, item) {
  const o = model.sections?.[section.id]?.overrides?.[item.id];
  return typeof o === "string" ? o : item.text;
}

export function itemText(model, section, item, vars) {
  return fillVars(itemSource(model, section, item), vars);
}

export function sectionTextFor(model, section) {
  const st = model.sections?.[section.id];
  return st && typeof st.text === "string" ? st.text : section.text || "";
}

export const filledHeading = (h, vars) => (fillVars(h, vars) || "").trim();
export const sortedUpdates = (model) =>
  [...(model.updates || [])]
    .filter((u) => u.on !== false)
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || compareVersions(b.version || "0", a.version || "0"));
export const normGame = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Plans shown in a plans section: not done, not kept out of posts, of the section's kind, and not about the posted game. */
export function plansFor(sec, model, plans = []) {
  return plans.filter(
    (p) =>
      !p.done &&
      p.post !== false &&
      (!sec.filter || sec.filter === "all" || p.kind === sec.filter) &&
      (!model.game || normGame(p.game) !== normGame(model.game)),
  );
}

const ticked = (flags) => Object.keys(flags || {}).filter((k) => flags[k]);

/**
 * A plan's variables in a plans section's line: game, expansions (" (ALL IN)", " + A, B", then " · upgrades"), text,
 * when. A format without {{expansions}} gets them after the game's name, so older templates list them too.
 * @param {any} p the plan @param {string} format the section's item format
 * @param {{ lang?: string, gameNames?: Record<string, string> }} [opts]
 */
export function planVars(p, format, { lang = "en", gameNames = {} } = {}) {
  const exps = ticked(p.expansions);
  const ups = ticked(p.upgrades);
  const expansions =
    (p.allIn ? " (ALL IN)" : exps.length ? ` + ${exps.join(", ")}` : "") + (ups.length ? ` · ${ups.join(", ")}` : "");
  const name = gameNames[p.game] || p.game;
  return {
    game: /\{\{\s*expansions\s*\}\}/.test(format || "") ? name : name + expansions,
    expansions,
    text: tr(p, "text", lang) || "",
    when: tr(p, "when", lang) || "",
  };
}

/** A plan's line (markdown) in a plans section. */
export const planLine = (p, sec, opts) => {
  const format = sec.itemFormat || "**{{game}}** – {{text}}";
  const pv = planVars(p, format, opts);
  return fillVars(format, pv) ?? fillVars("**{{game}}** – {{text}}", pv) ?? `**${pv.game}**`;
};
