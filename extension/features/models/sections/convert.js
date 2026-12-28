// @ts-check
// Section templates · your current model template written as a section template, so you can compare the two on your
// models. Each section becomes one text (BBCode with variables, repeats and conditions: templates/engine/syntax.js);
// a site in another language gets its own version of a section, in that language. What a model sets for a section
// today becomes an input of the new template, read from the same place in the model:
//   a list's line (on or off for each model, by default or by the model's files)  -> a yes / no input
//   your own lines in a list                                                     -> a lines input
//   a section whose text each model writes (What's next)                         -> a longer text input
//   the template's variables                                                      -> text inputs
import { BASE, localizeTemplate } from "../../../core/lang.js";
import { inlineBB } from "../../../core/bbcode.js";
import { itemTree, stripMd } from "../../../core/md.js";
import { LINK_SITES } from "../template/defaults.js";
import { SITES } from "./scope.js";

/** @typedef {import("./scope.js").InputDef} InputDef */
/**
 * @typedef {{ id: string, name: string, on?: string[], off?: boolean, text: string, variants?: Record<string, string> }} NextSection
 *   on: the sites it shows on (none: every site); off: shown only on models that switch it on
 * @typedef {{ schema: 1, kind: "model", from: number, sections: NextSection[], inputs: InputDef[],
 *   titlePattern?: string, forumTitlePattern?: string, i18n?: any }} NextTemplate
 */

/**
 * The current template as a section template.
 * @param {any} old the current template (templates/model/vN.json)
 * @param {{ langs?: Record<string, string>, ownText?: string[], words?: { ownLines?: string } }} [opts]
 *   langs: each site's language (Settings); ownText: the sections whose text a model has written itself (they
 *   become inputs); words.ownLines: an own-lines input's name ("{section} – your own lines")
 * @returns {NextTemplate}
 */
export function convertTemplate(old, { langs = {}, ownText = [], words = {} } = {}) {
  /** @type {InputDef[]} */
  const inputs = [];
  const seen = new Set();
  const addInput = (/** @type {InputDef} */ i) => {
    if (seen.has(i.id)) return;
    seen.add(i.id);
    inputs.push(i);
  };
  for (const v of old.vars || []) {
    addInput({
      id: v.id,
      label: v.label || v.id,
      kind: "text",
      default: v.default ?? "",
      ...(v.i18n ? { i18n: v.i18n } : {}),
      legacy: { var: v.id },
    });
  }
  const own = new Set(ownText);
  const otherLangs = [...new Set(SITES.map((s) => langs[s] || BASE).filter((l) => l !== BASE))];
  const localized = Object.fromEntries(otherLangs.map((l) => [l, localizeTemplate(old, l)]));

  /** @type {NextSection[]} */
  const sections = (old.sections || []).map((/** @type {any} */ sec, /** @type {number} */ i) => {
    const text = sectionText(sec, { inputs: addInput, own, words, lang: BASE });
    /** @type {NextSection} */
    const out = { id: sec.id, name: sectionName(sec), text };
    if (Array.isArray(sec.sites) && sec.sites.length) out.on = [...sec.sites];
    for (const site of SITES) {
      const l = langs[site] || BASE;
      if (l === BASE || (out.on && !out.on.includes(site))) continue;
      const t = sectionText(localized[l].sections[i], { inputs: () => {}, own, words, lang: l });
      if (t !== text) (out.variants ||= {})[site] = t;
    }
    return out;
  });
  return {
    schema: 1,
    kind: "model",
    from: old.version,
    sections,
    inputs,
    ...(old.titlePattern ? { titlePattern: old.titlePattern } : {}),
    ...(old.forumTitlePattern ? { forumTitlePattern: old.forumTitlePattern } : {}),
    ...(old.i18n ? { i18n: structuredClone(old.i18n) } : {}),
  };
}

/**
 * A section's name in the list (only you see it): its heading, else what it says (its first words), else its kind.
 * @param {any} sec
 */
function sectionName(sec) {
  const plain = (/** @type {string} */ t) =>
    stripMd(t || "")
      .replace(/\{\{\s*(\w+)\??\s*\}\}/g, "…")
      .replace(/\s+/g, " ")
      .trim();
  if (sec.kind === "updates") return "Updates";
  if (sec.kind === "links") return "Links";
  const name = plain(sec.heading) || plain(sec.text) || sec.id;
  return name.length > 40 ? `${name.slice(0, 38).trim()}…` : name;
}

/** An input's id for a section's line ("supports" + "vertical" -> "supports_vertical"). */
export const inputId = (/** @type {string[]} */ ...parts) => parts.join("_").replace(/[^\w]/g, "_");

/**
 * One section's text.
 * @param {any} sec @param {{ inputs: (i: InputDef) => void, own: Set<string>, words: { ownLines?: string }, lang: string }} o
 */
function sectionText(sec, o) {
  const heading = sec.heading ? `[h]${md(sec.heading)}[/h]\n` : "";
  const body = sectionBody(sec, o, heading);
  return sec.spoiler && sec.kind !== "updates"
    ? `${heading}[spoiler]\n${body}\n[/spoiler]`
    : sec.kind === "updates"
      ? body
      : `${heading}${body}`;
}

/** @param {any} sec @param {{ inputs: (i: InputDef) => void, own: Set<string>, words: { ownLines?: string }, lang: string }} o @param {string} heading */
function sectionBody(sec, o, heading) {
  switch (sec.kind) {
    case "text": {
      if (o.own.has(sec.id) || (sec.suggestions?.length ?? 0) > 0 || !String(sec.text || "").trim()) {
        const id = inputId(sec.id, "text");
        o.inputs({
          id,
          label: stripMd(sec.heading || "").trim() || sec.id,
          kind: "longtext",
          default: sec.text || "",
          ...(sec.i18n ? { i18n: textI18n(sec.i18n) } : {}),
          ...(sec.suggestions?.length ? { suggestions: [...sec.suggestions] } : {}),
          legacy: { sec: sec.id, text: true },
        });
        return `{{${id}}}`;
      }
      return paragraphs(sec.text);
    }
    case "list":
      return listBody(sec, o);
    case "features": {
      const f = vars(sec.itemFormat || "**{{title}}** – {{text}}", { title: "feature.title", text: "feature.text" });
      return `[each=features as=feature][list][*][if=feature.text]${md(f)}[else][b]{{feature.title}}[/b][/if][/list][/each]`;
    }
    case "updates": {
      const h = (/** @type {string} */ t) => md(vars(t, { date: "update.date", version: "update.version" }));
      const withVersion = h(sec.heading || "");
      const noVersion = h(sec.headingNoVersion || sec.heading || "");
      const head =
        withVersion === noVersion
          ? `[h]${withVersion}[/h]`
          : `[if=update.version][h]${withVersion}[/h][else][h]${noVersion}[/h][/if]`;
      return `[each=updates as=update]\n${head}\n[if=update.items][each=update.items as=item][list][*]{{item}}[/list][/each][else]{{update.text}}[/if]\n[/each]`;
    }
    case "links": {
      const lines = LINK_SITES.map((s) => {
        const v = `${s.id}Url`;
        return `[if=${v}]${md(vars(sec.itemFormat || "[{{site}}]({{url}})", { site: s.name, url: v }, true))}[/if]`;
      });
      return lines.join("\n");
    }
    case "plans": {
      const list = sec.filter === "new" ? "plansNew" : sec.filter === "update" ? "plansUpdate" : "plans";
      const format = sec.itemFormat || "**{{game}}** – {{text}}";
      const game = /\{\{\s*expansions\s*\}\}/.test(format) ? "plan.game" : "plan.full";
      // a plan without expansions or a date still has its line (the current template falls back to a shorter one)
      const f = vars(format.replace(/\{\{\s*(expansions|when)\s*\}\}/g, "{{$1?}}"), {
        game,
        expansions: "plan.expansions",
        text: "plan.text",
        when: "plan.when",
      });
      return `[each=${list} as=plan][list][*]${md(f)}[/list][/each]`;
    }
    default:
      return heading ? "" : paragraphs(sec.text || "");
  }
}

/** A list section: its lines (each on or off for a model: a yes / no input), your own lines, the expansions and upgrades. */
function listBody(
  /** @type {any} */ sec,
  /** @type {{ inputs: (i: InputDef) => void, words: { ownLines?: string } }} */ o,
) {
  const parts = [];
  /** @type {string[]} */
  let run = [];
  const close = () => {
    if (run.length) parts.push(`[list]\n${run.join("\n")}\n[/list]`);
    run = [];
  };
  const slot = (/** @type {string} */ list, /** @type {string} */ as, /** @type {any} */ it) => {
    const line = `[b]{{${as}.name}}[/b][if=${as}.note] – {{${as}.note}}[/if]`;
    const head = String(it.text || "").trim();
    // its heading line only when there are some
    if (head) run.push(`[*][if=${list}]${md(head)}[each=${list} as=${as}][list][*]${line}[/list][/each][/if]`);
    else {
      close();
      parts.push(`[each=${list} as=${as}][list][*]${line}[/list][/each]`);
    }
  };
  for (const it of sec.items || []) {
    if (it.id === "@custom") {
      close();
      const id = inputId(sec.id, "custom");
      const name = stripMd(sec.heading || "").trim() || sec.id;
      o.inputs({
        id,
        label: (o.words.ownLines || "{section}").replace("{section}", name),
        kind: "lines",
        default: [],
        legacy: { sec: sec.id, custom: true },
      });
      parts.push(`[each=${id} as=line][list][*]{{line}}[/list][/each]`);
    } else if (it.id === "@expansions") slot("expansions", "expansion", it);
    else if (it.id === "@upgrades") slot("upgrades", "upgrade", it);
    else {
      const id = inputId(sec.id, it.id);
      o.inputs({
        id,
        label: short(stripMd(it.text || it.id).replace(/\{\{[^}]*\}\}/g, "…")),
        kind: "yesno",
        default: !!it.on,
        ...(it.when ? { when: it.when } : {}),
        legacy: { sec: sec.id, item: it.id },
      });
      run.push(`[*][if=${id}]${item(it.text || "")}[/if]`);
    }
  }
  close();
  return parts.join("\n");
}

export const short = (/** @type {string} */ s) => {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > 70 ? `${one.slice(0, 67)}…` : one;
};

/** A section's i18n reduced to its text (an input's default in each language). @param {any} i18n */
function textI18n(i18n) {
  return Object.fromEntries(
    Object.entries(i18n).flatMap(([l, v]) =>
      typeof (/** @type {any} */ (v)?.text) === "string" ? [[l, { default: /** @type {any} */ (v).text }]] : [],
    ),
  );
}

/** A format's own names (title, text…) as the template's variables. {{name?}} (optional) shows only when it's there. */
function vars(/** @type {string} */ text, /** @type {Record<string, string>} */ map, literal = false) {
  return String(text ?? "").replace(/\{\{\s*(\w+)(\?)?\s*\}\}/g, (m, k, opt) => {
    const to = map[k];
    if (to === undefined) return opt ? `[if=${k}]{{${k}}}[/if]` : m;
    if (literal && !/\./.test(to) && !/Url$/.test(to)) return to;
    return opt ? `[if=${to}]{{${to}}}[/if]` : `{{${to}}}`;
  });
}

/** Markdown (**bold**, *italic*, [text](address), {{x?}}) -> BBCode. */
export function md(/** @type {string} */ text) {
  const s = String(text ?? "").replace(/\{\{\s*(\w+)\?\s*\}\}/g, "[if=$1]{{$1}}[/if]");
  // links first: their address may be a variable
  return inlineBB(s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "[url=$2]$1[/url]"));
}

/** Paragraph text: lines as they are, a blank line between paragraphs. */
export const paragraphs = (/** @type {string} */ text) =>
  String(text ?? "")
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => p.split(/\r?\n/).map(md).join("\n"))
    .join("\n\n");

/** A list line: its first lines are the text, "- " lines a list under it (md.js itemTree). */
export function item(/** @type {string} */ text) {
  const one = (/** @type {{ text: string, sub: any[] }} */ n) =>
    `${md(n.text)}${n.sub.length ? `\n[list]\n${n.sub.map((s) => `[*]${one(s)}`).join("\n")}\n[/list]` : ""}`;
  return one(itemTree(text));
}
