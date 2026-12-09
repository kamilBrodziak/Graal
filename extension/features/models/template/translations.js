// @ts-check
// Description templates · what would go out untranslated for a language and site.
import { fillVars, varsUsed } from "../../../core/md.js";
import { BASE, localizeModel, hasTr, needsWords } from "../../../core/lang.js";
import { buildVars, itemOn, plansFor, sortedUpdates } from "./model.js";
import { enabledExpansions, enabledUpgrades } from "./expansions.js";
import { renderBlocks } from "./render.js";
import { moduleLabels, format } from "../../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

/**
 * Every text of a template worth translating (with words once variables and links are out), grouped: the titles,
 * each section, the variables. A group: { id, sec? , rows }; a row: { key, obj, field, what, name } – the English is
 * `obj[field]`, its translation `obj.i18n[lang][field]` (core/lang.js); `key` is the editors' field key, `what` says
 * what the text is (the page words it), `name` an item's or a variable's id.
 * @param {any} template
 */
export function templateTexts(template) {
  const row = (key, obj, field, what, name = "") => ({ key, obj, field, what, name });
  const worth = (rows) => rows.filter((r) => needsWords(r.obj[r.field]));
  const groups = [
    {
      id: "@titles",
      rows: worth([
        row("pattern", template, "titlePattern", "pattern"),
        row("forumPattern", template, "forumTitlePattern", "forumPattern"),
      ]),
    },
  ];
  for (const sec of template.sections) {
    const rows = [];
    if (sec.kind === "updates") {
      rows.push(row(`heading:${sec.id}`, sec, "heading", "updateHeading"));
      rows.push(row(`heading:${sec.id}:nov`, sec, "headingNoVersion", "updateHeadingNoVersion"));
    } else rows.push(row(`heading:${sec.id}`, sec, "heading", "heading"));
    if (sec.kind === "text") rows.push(row(`sec:${sec.id}:text`, sec, "text", "text"));
    for (const it of sec.items || []) {
      if (it.id === "@expansions") rows.push(row(`slot:${sec.id}`, it, "text", "expansionsLine"));
      else if (it.id === "@upgrades") rows.push(row(`slot:${sec.id}:up`, it, "text", "upgradesLine"));
      else if (it.id !== "@custom") rows.push(row(`item:${sec.id}:${it.id}`, it, "text", "item", it.id));
    }
    if (sec.kind === "features" || sec.kind === "links" || sec.kind === "plans")
      rows.push(row(`format:${sec.id}`, sec, "itemFormat", "itemFormat"));
    groups.push({ id: sec.id, sec, rows: worth(rows) });
  }
  groups.push({
    id: "@vars",
    rows: worth((template.vars || []).map((v) => row(`tvar:${v.id}`, v, "default", "var", v.id))),
  });
  return groups.filter((g) => g.rows.length);
}

/**
 * Texts that would be published in English while publishing in `lang`. Each entry:
 * { key, scope: "model" | "template" | "plan", label }. `key` matches the editors' data-key attributes.
 */
export function untranslated(model, template, ctx = {}, opts = {}) {
  const { lang = BASE, site } = opts;
  if (lang === BASE) return [];
  const out = new Map();
  const add = (key, scope, label) => out.has(key) || out.set(key, { key, scope, label });
  const short = (s) => {
    const x = String(s ?? "")
      .replace(/\s+/g, " ")
      .trim();
    return x.length > 50 ? `${x.slice(0, 48)}…` : x;
  };
  const check = (base, has, key, scope, label) =>
    needsWords(base) && !has && add(key, scope, `${label}: "${short(base)}"`);
  // variables used by a text: a model's own English value needs a model translation, a template default a template one
  const lm = localizeModel(model, lang, ctx.gameNames);
  const checkVars = (text) => {
    for (const k of varsUsed(text)) {
      const own = model.vars?.[k];
      const v = (template.vars || []).find((x) => x.id === k);
      if (own !== undefined && own !== null && String(own).trim()) {
        if (!String(lm.vars?.[k] ?? "").trim() || lm.vars[k] === own)
          check(own, false, `var:${k}`, "model", format(labels.variable, { k }));
      } else if (v)
        check(v.default, hasTr(v, "default", lang), `tvar:${k}`, "template", format(labels.variableDefault, { k }));
      else if (k === "printSettings")
        check(
          model.stats?.printSettings,
          hasTr(model.stats, "printSettings", lang),
          "var:printSettings",
          "model",
          labels.printSettings,
        );
    }
  };
  const blocks = new Set(renderBlocks(model, template, ctx, opts).map((b) => b.sid));
  const custom = model.customTitle ?? !!(model.title || "").trim();
  if (custom && (site !== "forum" || /\{\{\s*title/.test(template.forumTitlePattern || "")))
    check(model.title, hasTr(model, "title", lang), "title", "model", labels.title);
  else if (site !== "forum")
    check(template.titlePattern, hasTr(template, "titlePattern", lang), "pattern", "template", labels.titlePattern);
  if (site === "forum" && template.forumTitlePattern)
    check(
      template.forumTitlePattern,
      hasTr(template, "forumTitlePattern", lang),
      "forumPattern",
      "template",
      labels.forumTitlePattern,
    );
  if (site === "printables") check(model.summary, hasTr(model, "summary", lang), "summary", "model", labels.summary);

  for (const sec of template.sections) {
    if (!blocks.has(sec.id)) continue;
    const st = model.sections?.[sec.id] || {};
    const S = st.i18n?.[lang] || {};
    const name = sec.heading ? short(sec.heading) : sec.id;
    if (sec.kind !== "updates")
      check(sec.heading, hasTr(sec, "heading", lang), `heading:${sec.id}`, "template", labels.heading);
    if (sec.kind === "text") {
      if (typeof S.text === "string" && S.text.trim()) continue;
      const own = typeof st.text === "string";
      check(
        own ? st.text : sec.text,
        own ? false : hasTr(sec, "text", lang),
        `sec:${sec.id}:text`,
        own ? "model" : "template",
        format(labels.sectionText, { name }),
      );
      checkVars(own ? st.text : sec.text);
    } else if (sec.kind === "list") {
      for (const it of sec.items || []) {
        if (it.id === "@custom") {
          (st.custom || []).forEach((x, i) =>
            check(
              x,
              String(S.custom?.[i] ?? "").trim() !== "",
              `custom:${sec.id}:${i}`,
              "model",
              format(labels.ownItem, { name }),
            ),
          );
        } else if (it.id === "@expansions") {
          const names = enabledExpansions(model, ctx);
          if (names.length && it.text)
            check(
              it.text,
              hasTr(it, "text", lang),
              `slot:${sec.id}`,
              "template",
              format(labels.expansionsLine, { name }),
            );
          for (const n of names)
            check(
              model.expansionNotes?.[n],
              String(model.i18n?.[lang]?.expansionNotes?.[n] ?? "").trim() !== "",
              `exp:${n}`,
              "model",
              format(labels.expansion, { n }),
            );
        } else if (it.id === "@upgrades") {
          const names = enabledUpgrades(model, ctx);
          if (names.length && it.text)
            check(
              it.text,
              hasTr(it, "text", lang),
              `slot:${sec.id}:up`,
              "template",
              format(labels.upgradesLine, { name }),
            );
          for (const n of names)
            check(
              model.upgradeNotes?.[n],
              String(model.i18n?.[lang]?.upgradeNotes?.[n] ?? "").trim() !== "",
              `upg:${n}`,
              "model",
              format(labels.upgrade, { n }),
            );
        } else if (itemOn(model, sec, it, ctx)) {
          if (String(S.overrides?.[it.id] ?? "").trim()) continue;
          const own = typeof st.overrides?.[it.id] === "string";
          const src = own ? st.overrides[it.id] : it.text;
          if (fillVars(src, buildVars(model, template)) === null) continue; // hidden: empty variable
          check(
            src,
            own ? false : hasTr(it, "text", lang),
            `item:${sec.id}:${it.id}`,
            own ? "model" : "template",
            format(labels.item, { name }),
          );
          checkVars(src);
        }
      }
    } else if (sec.kind === "features") {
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
      check(
        sec.itemFormat,
        hasTr(sec, "itemFormat", lang),
        `format:${sec.id}`,
        "template",
        format(labels.itemFormat, { name }),
      );
    } else if (sec.kind === "updates") {
      const ups = sortedUpdates(model);
      if (ups.some((u) => u.version))
        check(sec.heading, hasTr(sec, "heading", lang), `heading:${sec.id}`, "template", labels.updateHeading);
      if (ups.some((u) => !u.version))
        check(
          sec.headingNoVersion || sec.heading,
          hasTr(sec, sec.headingNoVersion ? "headingNoVersion" : "heading", lang),
          `heading:${sec.id}`,
          "template",
          labels.updateHeading,
        );
      for (const u of ups) {
        const i = model.updates.indexOf(u);
        check(
          (u.items || []).join("\n") || u.text,
          hasTr(u, "items", lang) || hasTr(u, "text", lang),
          `upd:${i}`,
          "model",
          format(labels.update, { v: u.version || u.date || "" }).trim(),
        );
      }
    } else if (sec.kind === "plans") {
      check(
        sec.itemFormat,
        hasTr(sec, "itemFormat", lang),
        `format:${sec.id}`,
        "template",
        format(labels.itemFormat, { name }),
      );
      for (const p of plansFor(sec, model, ctx.plans)) {
        check(p.text, hasTr(p, "text", lang), `plan:${p.id}`, "plan", format(labels.plan, { game: short(p.game) }));
        if (/\{\{\s*when/.test(sec.itemFormat || ""))
          check(
            p.when,
            hasTr(p, "when", lang),
            `plan:${p.id}`,
            "plan",
            format(labels.planWhen, { game: short(p.game) }),
          );
      }
    }
  }
  return [...out.values()];
}
