// @ts-check
// Sell offer templates · every text worth translating, grouped for the Translations tab and the field keys the
// editors use (`title:titleGame`, `heading:<section>`, `field:<section>:<field>`, `item:<section>:<item>`,
// `tvar:<variable>`, `ptitle:<portal>:<field>`).
import { needsWords } from "../../../core/lang.js";
import { KIND_FIELDS, TITLE_FIELDS, TITLE_PARTS } from "./defaults.js";
import { kindOf, titleKeysOf } from "./kinds.js";

/** The offer template's title fields (a list post template has its own: kinds.js titleKeysOf). */
export const TITLE_KEYS = [...Object.values(TITLE_FIELDS), ...TITLE_PARTS, "langSeparator"];

/**
 * Groups of { key, obj, field, what, name }: the English is `obj[field]`, its translation `obj.i18n[lang][field]`
 * (core/lang.js). `what` says what the text is (the page words it), `name` a field's, item's or variable's id.
 * @param {any} template
 */
export function sellTemplateTexts(template) {
  const row = (key, obj, field, what, name = "") => ({ key, obj, field, what, name });
  const worth = (rows) => rows.filter((r) => needsWords(r.obj[r.field]));
  const groups = [
    { id: "@titles", rows: worth(titleKeysOf(template).map((f) => row(`title:${f}`, template, f, "title", f))) },
  ];
  const titleFields = kindOf(template).titles.map((x) => x.field);
  for (const sec of template.sections) {
    const rows = [row(`heading:${sec.id}`, sec, "heading", "heading")];
    for (const f of KIND_FIELDS[sec.kind] || []) rows.push(row(`field:${sec.id}:${f}`, sec, f, "field", f));
    for (const it of sec.items || []) rows.push(row(`item:${sec.id}:${it.id}`, it, "text", "item", it.id));
    groups.push({ id: sec.id, sec, rows: worth(rows) });
  }
  groups.push({
    id: "@vars",
    rows: worth((template.vars || []).map((v) => row(`tvar:${v.id}`, v, "default", "var", v.id))),
  });
  for (const [id, p] of Object.entries(template.portals || {}))
    groups.push({
      id: `@portal:${id}`,
      portal: id,
      rows: worth(titleFields.map((f) => row(`ptitle:${id}:${f}`, p, f, "title", f))),
    });
  return groups.filter((g) => g.rows.length);
}
