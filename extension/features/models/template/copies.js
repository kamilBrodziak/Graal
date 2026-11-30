// @ts-check
// Description templates · telling a translation-only change from a real one; copying translations between versions; HTML escaping.
import { escapeHtml } from "../../../core/md.js";

/** A copy without any translations (to tell a translation-only change from a real one). */
export function withoutTranslations(x) {
  if (Array.isArray(x)) return x.map(withoutTranslations);
  if (!x || typeof x !== "object") return x;
  return Object.fromEntries(
    Object.entries(x)
      .filter(([k]) => k !== "i18n" && k !== "savedAt" && k !== "version")
      .map(([k, v]) => [k, withoutTranslations(v)]),
  );
}

export function onlyTranslationsDiffer(a, b) {
  return JSON.stringify(withoutTranslations(a)) === JSON.stringify(withoutTranslations(b));
}

/**
 * Copy translations from one template version to another wherever the English text is the same
 * (template, vars by id, sections by id, items by id). Returns true when `to` changed.
 */
export function copyTranslations(from, to) {
  let changed = false;
  const FIELDS = [
    "titlePattern",
    "forumTitlePattern",
    "default",
    "heading",
    "headingNoVersion",
    "text",
    "itemFormat",
    "suggestions",
  ];
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const copy = (src, dst) => {
    if (!src || !dst) return;
    for (const [lang, L] of Object.entries(src.i18n || {})) {
      for (const [k, v] of Object.entries(L)) {
        if (!FIELDS.includes(k) || !same(src[k], dst[k]) || same(dst.i18n?.[lang]?.[k], v)) continue;
        dst.i18n = dst.i18n || {};
        dst.i18n[lang] = dst.i18n[lang] || {};
        dst.i18n[lang][k] = structuredClone(v);
        changed = true;
      }
    }
  };
  copy(from, to);
  for (const v of from.vars || [])
    copy(
      v,
      (to.vars || []).find((x) => x.id === v.id),
    );
  for (const s of from.sections || []) {
    const d = (to.sections || []).find((x) => x.id === s.id);
    if (!d) continue;
    copy(s, d);
    for (const it of s.items || [])
      copy(
        it,
        (d.items || []).find((x) => x.id === it.id),
      );
  }
  return changed;
}

export function escape(s) {
  return escapeHtml(s);
}
