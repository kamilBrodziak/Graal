// @ts-check
// Section templates · what would go out untranslated when a model is published in a language other than English:
// the model's own texts the site's sections show (its inputs, features, updates, expansion and upgrade notes, print
// settings, summary, title) without a translation, and the plans the forum lists. Each: { key, scope, label } – `key`
// is the field's key on the model page (data-fkey), scope "model" or "plan".
import { BASE, hasTr, needsWords } from "../../../core/lang.js";
import { parse, varsIn } from "../../templates/engine/syntax.js";
import { moduleLabels, format } from "../../../core/ui/component/labels.js";
import { enabledExpansions, enabledUpgrades } from "../template/expansions.js";
import { plansFor, sortedUpdates } from "../template/model.js";
import { modelSectionOn, modelShows, modelSectionText } from "./render.js";

const labels = await moduleLabels(import.meta.url);

/** The lists a plans variable goes over (template/model.js plansFor's filter). */
const PLAN_LISTS = { plans: "all", plansNew: "new", plansUpdate: "update" };

/**
 * @param {any} model @param {any} template the model template @param {any} ctx models/context.js ctxFor()
 * @param {{ lang?: string, site?: string }} [opts]
 * @returns {{ key: string, scope: "model" | "plan", label: string }[]}
 */
export function untranslated(model, template, ctx = {}, { lang = BASE, site = "printables" } = {}) {
  if (lang === BASE) return [];
  /** @type {Map<string, { key: string, scope: "model" | "plan", label: string }>} */
  const out = new Map();
  const short = (/** @type {any} */ s) => {
    const x = String(s ?? "")
      .replace(/\s+/g, " ")
      .trim();
    return x.length > 50 ? `${x.slice(0, 48)}…` : x;
  };
  const check = (
    /** @type {any} */ base,
    /** @type {boolean} */ has,
    /** @type {string} */ key,
    /** @type {"model" | "plan"} */ scope,
    /** @type {string} */ label,
  ) => {
    if (needsWords(base) && !has && !out.has(key)) out.set(key, { key, scope, label: `${label}: "${short(base)}"` });
  };
  const custom = model.customTitle ?? !!(model.title || "").trim();
  if (custom && (site !== "forum" || /\{\{\s*title/.test(template.forumTitlePattern || "")))
    check(model.title, hasTr(model, "title", lang), "title", "model", labels.title);
  if (site === "printables") check(model.summary, hasTr(model, "summary", lang), "summary", "model", labels.summary);

  // what the site's sections read
  const used = new Set();
  for (const sec of template.sections || []) {
    if (!modelSectionOn(model, sec, site) || !modelShows(model, sec)) continue;
    for (const p of varsIn(parse(modelSectionText(model, sec, site)))) used.add(p.split(".")[0]);
  }
  const L = model.i18n?.[lang] || {};
  for (const i of template.inputs || []) {
    if (!used.has(i.id) || i.kind === "yesno") continue;
    const own = model.inputs?.[i.id];
    if (Array.isArray(own))
      own.forEach((x, n) =>
        check(x, String(L.inputs?.[i.id]?.[n] ?? "").trim() !== "", `in:${i.id}:${n}`, "model", i.label),
      );
    else if (own !== undefined && own !== null)
      check(own, String(L.inputs?.[i.id] ?? "").trim() !== "", `in:${i.id}`, "model", i.label);
    else if (!hasTr(i, "default", lang))
      check(i.default, false, `in:${i.id}`, "model", format(labels.byDefault, { name: i.label }));
  }
  if (used.has("printSettings"))
    check(
      model.stats?.printSettings,
      hasTr(model.stats, "printSettings", lang),
      "var:printSettings",
      "model",
      labels.printSettings,
    );
  if (used.has("summary") && site !== "printables")
    check(model.summary, hasTr(model, "summary", lang), "summary", "model", labels.summary);
  if (used.has("features"))
    for (const f of model.features || []) {
      if (f.on === false || !(f.title || "").trim()) continue;
      check(f.title, hasTr(f, "title", lang), `feat:${f.id}:title`, "model", labels.featureName);
      check(
        f.text,
        hasTr(f, "text", lang),
        `feat:${f.id}:text`,
        "model",
        format(labels.feature, { name: short(f.title) }),
      );
    }
  if (used.has("updates"))
    for (const u of sortedUpdates(model)) {
      check(
        (u.items || []).join("\n") || u.text,
        hasTr(u, "items", lang) || hasTr(u, "text", lang),
        `upd:${model.updates.indexOf(u)}`,
        "model",
        format(labels.update, { v: u.version || u.date || "" }).trim(),
      );
    }
  if (used.has("expansions"))
    for (const n of enabledExpansions(model, ctx))
      check(
        model.expansionNotes?.[n],
        String(L.expansionNotes?.[n] ?? "").trim() !== "",
        `exp:${n}`,
        "model",
        format(labels.expansion, { n }),
      );
  if (used.has("upgrades"))
    for (const n of enabledUpgrades(model, ctx))
      check(
        model.upgradeNotes?.[n],
        String(L.upgradeNotes?.[n] ?? "").trim() !== "",
        `upg:${n}`,
        "model",
        format(labels.upgrade, { n }),
      );
  for (const [list, filter] of Object.entries(PLAN_LISTS)) {
    if (!used.has(list)) continue;
    for (const p of plansFor({ filter }, model, ctx.plans || []))
      check(p.text, hasTr(p, "text", lang), `plan:${p.id}`, "plan", format(labels.plan, { game: short(p.game) }));
  }
  return [...out.values()];
}
