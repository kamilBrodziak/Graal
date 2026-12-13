// @ts-check
// Description templates · checking a model and upgrading it to a newer template version.
import { fillVars, varsUsed } from "../../../core/md.js";
import { buildVars, itemOn, itemSource } from "./model.js";
import { moduleLabels, format } from "../../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

/** Warnings shown in the editor (missing vars of enabled items, etc). */
export function lintModel(model, template, ctx = {}) {
  const vars = buildVars(model, template);
  if (ctx.box && !vars.box) vars.box = ctx.box;
  const warn = [];
  for (const sec of template.sections) {
    if (model.sections?.[sec.id]?.off || sec.kind !== "list") continue;
    for (const it of sec.items || []) {
      if (it.id.startsWith("@") || !itemOn(model, sec, it, ctx)) continue;
      const src = itemSource(model, sec, it);
      if (fillVars(src, vars) === null) {
        // the box size is BGG's: a game without one just leaves its line out
        const missing = varsUsed(src).filter(
          (k) => k !== "box" && !String(vars[k] ?? "").trim() && !new RegExp(`\\{\\{\\s*${k}\\?`).test(src),
        );
        if (!missing.length) continue;
        warn.push(format(labels.hidden, { section: sec.heading || sec.id, item: it.id, vars: missing.join(", ") }));
      }
    }
  }
  if (!model.title) warn.push(labels.noTitle);
  return warn;
}

/** Move a model to a newer template version, keeping everything that still exists. */
export function upgradeModel(model, newTemplate, oldTemplate = null, ctx = {}) {
  const m = structuredClone(model);
  for (const [sid, st] of Object.entries(m.sections || {})) {
    const sec = newTemplate.sections.find((s) => s.id === sid);
    if (!sec) {
      // keep custom content around so nothing is lost
      continue;
    }
    const ids = new Set((sec.items || []).map((i) => i.id));
    // an overridden item the new template drops becomes a custom item (if it was shown), so the text isn't lost
    const oldSec = oldTemplate?.sections.find((s) => s.id === sid);
    for (const [k, text] of Object.entries(st.overrides || {})) {
      if (ids.has(k)) continue;
      const oldItem = oldSec?.items?.find((i) => i.id === k);
      const shown = oldItem ? itemOn(model, oldSec, oldItem, ctx) : st.items?.[k] !== false;
      if (shown && text.trim()) {
        st.custom = st.custom || [];
        const at = st.custom.push(text) - 1;
        // its translations go with it, to the same custom position
        for (const L of Object.values(st.i18n || {})) {
          const own = L.overrides?.[k];
          if (typeof own === "string" && own.trim()) {
            L.custom = L.custom || [];
            while (L.custom.length < at) L.custom.push("");
            L.custom[at] = own;
          }
        }
      }
      delete st.overrides[k];
    }
    for (const L of Object.values(st.i18n || {})) {
      for (const k of Object.keys(L.overrides || {})) if (!ids.has(k)) delete L.overrides[k];
      if (L.overrides && !Object.keys(L.overrides).length) delete L.overrides;
    }
    if (st.overrides && !Object.keys(st.overrides).length) delete st.overrides;
    if (st.items) {
      for (const k of Object.keys(st.items)) if (!ids.has(k)) delete st.items[k];
    }
  }
  m.templateVersion = newTemplate.version;
  return m;
}
