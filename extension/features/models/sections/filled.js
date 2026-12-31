// @ts-check
// A record's section as you edit it on its page – a model's here; an offer's: sell/sections/filled.js. On the model page: its text filled in (your lines, features and updates as text;
// the model's figures – filament, bed – stay variables, so they follow the files), and what you typed put where it
// belongs. The new text is compared line by line with the filled one:
//   - a template's line gone or back: its yes / no input;
//   - your own lines, features, an update's points: the list they come from, translations kept in step;
//   - a value inside a line ("Lid lift: none"): its input, a feature's text, an expansion's note.
// It counts only when the section filled again reads exactly as what you typed; anything else (the template's wording
// changed) makes the text the model's own (sections.js), in this site's version only.
import { parse, serialize, varsIn, ifArgs } from "../../templates/engine/syntax.js";
import { fill } from "../../templates/engine/fill.js";
import { ownSection, sectionTextFor, sameText, customize, useTemplateText } from "../../templates/sections.js";
import { localizeModel, tr, setTr, setTrIn, BASE } from "../../../core/lang.js";
import { newId } from "../../../core/id.js";
import { enabledExpansions, enabledUpgrades } from "../template/expansions.js";
import { sortedUpdates } from "../template/model.js";
import { MODEL_VARS, modelScope } from "./scope.js";

/**
 * @typedef {{ kind: string, depth: number, bb: string, src?: any, owner?: Owner }} Line
 * @typedef {{ key: string, index: number, sub: boolean }} Owner  the list's item a line is of ("features", "supports_custom", "update.items/2")
 * @typedef {{ inputs?: import("./scope.js").InputDef[], sections?: any[] }} Template
 * @typedef {{ template: Template, ctx: any, site: string, lang: string, scopeOf?: (record: any) => any, kept?: Set<string>, textLang?: string }} Where
 *   an offer's section (sell/sections/filled.js): scopeOf its variables, kept the ones that stay, textLang the language's version of the text
 * @typedef {{ old: number | null, lines: Line[], same: boolean }} Item  one of a list's items as it reads now: the one it was
 */

/** What stays a variable in the text: the model's own figures and names. */
const KEPT = new Set(
  MODEL_VARS.filter((v) => v.type !== "list" && v.type !== "yesno" && v.id !== "site").map((v) => v.id),
);
/** What the variables left in the text show. @param {Record<string, any>} scope @returns {Record<string, string>} */
export const figures = (scope, kept = KEPT) =>
  Object.fromEntries([...kept].map((k) => [k, String(scope[k] ?? "")]).filter(([, v]) => v));
const optsFor = (kept = KEPT) => ({ trace: true, keep: (/** @type {string} */ p) => kept.has(p) });
/** A record's variables where its text is shown. @param {any} record @param {Where} at */
const scopeAt = (record, at) => (at.scopeOf ? at.scopeOf(record) : modelScope(record, at.template, at.ctx, at));
/** A section's text there. @param {any} sec @param {Where} at */
const textAt = (sec, at) => sectionTextFor(sec, at.site, at.textLang);
const NOTES = /** @type {Record<string, string>} */ ({ expansions: "expansionNotes", upgrades: "upgradeNotes" });

/** A list whose items are typed here: your lines, the features, an update's points (not the expansions: Basics has them). @param {string} list */
const isYours = (list) => list === "features" || list.endsWith(".items") || !MODEL_VARS.some((v) => v.id === list);

const clean = (/** @type {string} */ s) =>
  s
    .replace(/\u200b/g, "")
    .replace(/[\s\u00a0]+/g, " ")
    .trim();
const keyOf = (/** @type {Line} */ l) => `${l.kind}|${l.depth}|${l.bb}`;
/** A line's words without its formatting. */
const plain = (/** @type {string} */ bb) => clean(bb.replace(/\[\/?[a-z*]+(?:=[^\]]*)?\]/gi, ""));

/* ---------- reading ---------- */

/** A text's lines: headings, paragraphs, list items (`depth`), blocks (a quote, a spoiler) whole; blank ones left out. @param {any[]} nodes @returns {Line[]} */
export function linesOf(nodes) {
  /** @type {Line[]} */
  const out = [];
  /** @type {any[]} */
  let cur = [];
  const add = (
    /** @type {string} */ kind,
    /** @type {number} */ depth,
    /** @type {any[]} */ kids,
    /** @type {any} */ src,
  ) => {
    const bb = clean(serialize(kids));
    if (bb) out.push({ kind, depth, bb, ...(src ? { src } : {}) });
  };
  const flush = () => {
    add("p", 0, cur, null);
    cur = [];
  };
  const list = (/** @type {any} */ n, /** @type {number} */ depth) => {
    for (const it of n.kids) {
      if (it.t !== "tag" || it.name !== "*") continue;
      const isList = (/** @type {any} */ k) => k.t === "tag" && k.name === "list";
      add(
        `li${n.arg}`,
        depth,
        it.kids.filter((/** @type {any} */ k) => !isList(k)),
        it.src,
      );
      for (const k of it.kids.filter(isList)) list(k, depth + 1);
    }
  };
  for (const n of nodes) {
    if (n.t === "text")
      n.v.split("\n").forEach((/** @type {string} */ v, /** @type {number} */ i) => {
        if (i) flush();
        if (v) cur.push({ t: "text", v });
      });
    else if (n.t === "tag" && ["list", "h", "quote", "spoiler", "code"].includes(n.name)) {
      flush();
      if (n.name === "list") list(n, 1);
      else if (n.name === "h") add("h", 0, n.kids, null);
      else add("block", 0, [n], null);
    } else cur.push(n);
  }
  flush();
  return out;
}

/** A section's text filled for editing: its text (the model's figures as variables) and its lines, each with where it's from. @param {string} text @param {any} scope @param {Set<string>} [kept] */
export function filled(text, scope, kept) {
  const nodes = /** @type {any[]} */ (fill(parse(text), scope, optsFor(kept)));
  const lines = linesOf(nodes);
  lines.forEach((l, i) => {
    const item = l.src?.scope.$item;
    const prev = lines[i - 1];
    if (item && isYours(item.list))
      l.owner = { key: item.up ? `${item.list}/${item.up.index}` : item.list, index: item.index, sub: false };
    // "- " lines under one of your lines
    else if (!item && !l.src && prev?.owner && l.depth > 1) l.owner = { ...prev.owner, sub: true };
  });
  return { text: serialize(/** @type {any} */ (nodes)), lines };
}

/** Where the version of a section shown there is kept: a site's own, a language's, or null (every site's). @param {any} sec @param {Where} at */
const versionOf = (sec, at) =>
  sec.variants?.[at.site] !== undefined
    ? { map: "variants", key: at.site }
    : at.textLang && sec.langs?.[at.textLang] !== undefined
      ? { map: "langs", key: at.textLang }
      : null;

/** What the model page shows of a section: filled, of the version its site gets. @param {any} model @param {any} sec @param {Where} at */
export function sectionFilled(model, sec, at) {
  return filled(textAt(ownSection(model, sec.id) || sec, at), scopeAt(model, at), at.kept);
}

/** Whether two texts read the same (blank lines and spaces aside). @param {string} a @param {string} b */
export const readsSame = (a, b) => {
  const [x, y] = [a, b].map((t) => linesOf(parse(t)).map((l) => `${l.kind.slice(0, 2)}|${plain(l.bb)}`));
  return x.length === y.length && x.every((k, i) => k === y[i]);
};

/** The yes / no input a template's list line hangs on: the line is one [if=input]. @param {any} node @param {Template} template */
function switchOf(node, template) {
  const kids = (node?.kids || []).filter((/** @type {any} */ k) => k.t !== "text" || k.v.trim());
  if (kids.length !== 1 || kids[0].name !== "if" || kids[0].else?.length) return "";
  const { path, op } = ifArgs(kids[0].arg);
  return op === "has" && template.inputs?.some((i) => i.id === path && i.kind === "yesno") ? path : "";
}

/**
 * The template's lines a section doesn't show because the model switched them off: [{ id: the input, line }].
 * @param {string} text @param {any} scope @param {Template} template @param {Set<string>} [kept]
 */
export function offLines(text, scope, template, kept) {
  const off = (template.inputs || []).filter((i) => i.kind === "yesno" && !scope[i.id]).map((i) => i.id);
  if (!off.length) return [];
  const all = filled(text, { ...scope, ...Object.fromEntries(off.map((id) => [id, true])) }, kept);
  return all.lines
    .filter((l) => !l.owner && l.src)
    .map((line) => ({ id: switchOf(line.src.node, template), line }))
    .filter((x) => off.includes(x.id));
}

/* ---------- a changed line: which values changed ---------- */

/** Formatting as your data keeps it (markdown); null: something it has no way of writing. @param {any[]} nodes @returns {string | null} */
function markdown(nodes) {
  let out = "";
  for (const n of nodes) {
    if (n.t === "text" || n.t === "raw") {
      out += n.v;
      continue;
    }
    const inner = n.t === "tag" ? markdown(n.kids) : null;
    if (inner === null) return null;
    if (n.name === "b") out += `**${inner}**`;
    else if (n.name === "i") out += `*${inner}*`;
    else if (n.name === "url") out += `[${inner}](${n.arg.replace(/^=/, "")})`;
    else return null;
  }
  return out.replace(/\u200b/g, "").replace(/\u00a0/g, " ");
}
const mdOf = (/** @type {string} */ bb) => markdown(parse(bb));

/** What can be typed over in a template's line: text inputs, a feature's name and text, an expansion's or upgrade's note. @param {any} src @param {Where} at */
function editable(src, { template, scopeOf }) {
  const item = src.scope.$item;
  const fields = scopeOf ? [] : item?.list === "features" ? ["title", "text"] : NOTES[item?.list] ? ["note"] : [];
  return varsIn([src.node]).filter(
    (p) =>
      template.inputs?.some((i) => i.id === p && (i.kind === "text" || i.kind === "longtext")) ||
      fields.some((f) => p === `${item.as}.${f}`),
  );
}

/**
 * The values a line has now, read against its template line: tried with each of its values there or empty (an empty
 * one often takes words around it along). -> { path: value } or null @param {any} src @param {string} bb @param {Where} at
 */
function readValues(src, bb, at) {
  const paths = editable(src, at);
  if (!paths.length || paths.length > 4) return null;
  const { scope } = src;
  const valueOf = (/** @type {string} */ p) => p.split(".").reduce((o, k) => o?.[k], scope);
  const now = paths.reduce((a, p, i) => a | (String(valueOf(p) ?? "").trim() ? 1 << i : 0), 0);
  const tries = [...Array(1 << paths.length).keys()].sort((a, b) => Number(b === now) - Number(a === now) || b - a);
  for (const mask of tries) {
    /** @type {any} */
    const probe = { ...scope };
    paths.forEach((p, i) => {
      const token = mask & (1 << i) ? `\ue020${i}\ue021` : "";
      const [as, field] = p.split(".");
      probe[as] = field ? { ...probe[as], [field]: token } : token;
    });
    const line = linesOf(fill([{ t: "tag", name: "list", arg: "", kids: [src.node] }], probe, optsFor(at.kept)))[0]?.bb;
    if (!line) continue;
    /** @type {string[]} */
    const order = [];
    const re = line
      .split(/\ue020(\d)\ue021/)
      .map((x, i) => (i % 2 ? (order.push(paths[Number(x)]), "(.+?)") : x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
      .join("");
    const m = new RegExp(`^${re}$`, "s").exec(bb);
    if (!m) continue;
    /** @type {Record<string, string>} */
    const out = Object.fromEntries(paths.map((p) => [p, ""]));
    const values = m.slice(1).map(mdOf);
    if (values.some((v) => v === null)) continue;
    order.forEach((p, i) => (out[p] = String(values[i])));
    return out;
  }
  return null;
}

/* ---------- writing ---------- */

const shownFeatures = (/** @type {any} */ m) =>
  (m.features || []).filter((/** @type {any} */ f) => f.on !== false && String(f.title || "").trim());

/** A line's values into the model. @param {any} m @param {any} src @param {Record<string, string>} values @param {Where} at */
function setValues(m, src, values, at) {
  const item = src.scope.$item;
  for (const [path, v] of Object.entries(values)) {
    const [as, field] = path.split(".");
    if (String(path.split(".").reduce((o, k) => o?.[k], src.scope) ?? "").trim() === v.trim()) continue;
    if (!field) setTrIn(m, "inputs", as, at.lang, v);
    else if (item.list === "features") setTr(shownFeatures(m)[item.index], field, at.lang, v);
    else {
      const names = (item.list === "expansions" ? enabledExpansions : enabledUpgrades)(m, at.ctx);
      setTrIn(m, NOTES[item.list], names[item.index], at.lang, v);
    }
  }
}

/** One of your lines as it's kept: its text, "- " lines under it. @param {Line[]} lines */
function lineValue(lines) {
  const parts = lines.map((l) => mdOf(l.bb));
  if (parts.some((p) => p === null) || lines.some((l) => l.depth > lines[0].depth + 1)) return null;
  return parts.map((p, i) => (i ? `- ${p}` : p)).join("\n");
}

/** Translations of a list follow its items. @param {any} holder the object with i18n's list @param {string} key @param {Item[]} items @param {number[]} at each old item's place in the raw list */
function moveTranslations(holder, key, items, at) {
  const list = holder?.[key];
  if (!Array.isArray(list)) return;
  const next = items.map((x) => (x.old === null ? "" : (list[at[x.old]] ?? "")));
  if (next.some((x) => String(x).trim())) holder[key] = next;
  else delete holder[key];
}

const filledAt = (/** @type {any[]} */ list) => list.flatMap((x, i) => (String(x ?? "").trim() ? [i] : []));

/** A list's items as they read now into the model. -> false when they can't be @param {any} m @param {string} key @param {Item[]} items @param {Where} at */
function setList(m, key, items, at) {
  const base = !at.lang || at.lang === BASE;
  const [list, up] = key.split("/");
  if (list === "features") return setFeatures(m, items, at);
  const update = list.endsWith(".items") && up !== undefined;
  const def = at.template.inputs?.find((i) => i.id === list && i.kind === "lines");
  if (!update && !def) return false;
  const u = update ? sortedUpdates(m)[Number(up)] : null;
  if (update && !u) return false;
  const loc = localizeModel(m, at.lang, {});
  const shown = update ? sortedUpdates(loc)[Number(up)].items || [] : (loc.inputs?.[list] ?? def?.default ?? []);
  const places = filledAt(shown);
  const values = items.map((x) => (x.same && x.old !== null ? shown[places[x.old]] : lineValue(x.lines)));
  if (values.some((v) => v === null)) return false;
  if (!base) {
    // a translation: the same lines in another language, so none more or fewer
    if (items.length !== places.length || items.some((x, i) => x.old !== i)) return false;
    if (u) setTr(u, "items", at.lang, values);
    else
      items.forEach(
        (x, i) =>
          x.same ||
          setTrIn(m, "inputs", list, at.lang, withAt(m.i18n?.[at.lang]?.inputs?.[list], places[i], values[i])),
      );
    return true;
  }
  const i18n = Object.values((u || m).i18n || {});
  for (const L of i18n) moveTranslations(u ? L : /** @type {any} */ (L).inputs, u ? "items" : list, items, places);
  if (u) u.items = values;
  else (m.inputs ||= {})[list] = values;
  return true;
}

/** A list with one place set. @param {any} list @param {number} i @param {any} v */
function withAt(list, i, v) {
  const out = Array.isArray(list) ? [...list] : [];
  while (out.length < i) out.push("");
  out[i] = v;
  return out;
}

/** Features as they read now: one gone is switched off (its files stay with it), a new line is a new one. @param {any} m @param {Item[]} items @param {Where} at */
function setFeatures(m, items, at) {
  const base = !at.lang || at.lang === BASE;
  const was = shownFeatures(m);
  if (!base && items.some((x) => x.old === null)) return false;
  const now = items.map((x) => {
    const f = x.old !== null ? was[x.old] : { id: newId("f"), title: "", text: "", parts: [], on: true };
    if (x.same) return f;
    const got = x.lines.length === 1 ? featureOf(x.lines[0].bb, String(tr(f, "title", at.lang) || "")) : null;
    if (!got) return null;
    setTr(f, "title", at.lang, got.title);
    setTr(f, "text", at.lang, got.text);
    return f;
  });
  if (now.some((f) => !f)) return false;
  for (const f of was) if (!now.includes(f)) f.on = false;
  // the ones not shown stay after the one they were after
  const out = [...now];
  (m.features || []).forEach((/** @type {any} */ f, /** @type {number} */ i) => {
    if (now.includes(f)) return;
    const before = m.features
      .slice(0, i)
      .reverse()
      .find((/** @type {any} */ x) => out.includes(x));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, f);
  });
  m.features = out;
  return true;
}

/**
 * "**Name** – text", or without the bold, or all of it bold (typed right after the name): " – " parts them, unless the
 * name had one. @param {string} bb @param {string} was its name until now
 */
function featureOf(bb, was) {
  const bold = /^\[b\]((?:(?!\[\/?b\]).)+)\[\/b\]$/s.exec(bb);
  const m =
    bold && was.trim().includes(" – ")
      ? [bb, bold[1], ""]
      : (!bold && /^\[b\](.+?)\[\/b\](?:\s*[–-]\s+(.+))?$/s.exec(bb)) ||
        /^(.+?)(?:\s[–-]\s+(.+))?$/s.exec(bold ? bold[1] : bb);
  const title = m && mdOf(m[1]);
  const text = m && mdOf(m[2] || "");
  return title === null || text === null || m === null
    ? null
    : {
        title: String(title)
          .replace(/^\*\*|\*\*$/g, "")
          .trim(),
        text: String(text).trim(),
      };
}

/* ---------- an edit ---------- */

/** The longest run of lines both have, in order: [[old, new]]. @param {string[]} a @param {string[]} b */
function common(a, b) {
  const w = b.length + 1;
  const best = new Uint16Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      best[i * w + j] =
        a[i] === b[j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
  /** @type {[number, number][]} */
  const out = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; )
    if (a[i] === b[j]) out.push([i++, j++]);
    else if (best[(i + 1) * w + j] >= best[i * w + j + 1]) i++;
    else j++;
  return out;
}

/**
 * The model with an edit put where it belongs, when the section filled again reads as what was typed; else null.
 * @param {any} model @param {string} text the section's text (the template's, or the model's own) @param {string} typed @param {Where} at
 */
function mapped(model, text, typed, at) {
  const scope = scopeAt(model, at);
  const was = filled(text, scope, at.kept).lines;
  const nodes = parse(typed);
  const now = linesOf(nodes);
  const whole = wholeInput(text, at.template);
  if (whole) return wholeValue(model, whole, nodes, text, at);
  const lists = [...new Set([...was.flatMap((l) => (l.owner ? [l.owner.key] : [])), ...listsIn(text, at.template)])];
  // a new line beside a list's goes to it; with none beside it, each list the section has is tried
  for (const fallback of ["", ...lists]) {
    const m = placed(model, was, now, fallback, text, scope, at);
    if (m && readsAs(m, text, now, at)) return m;
  }
  return null;
}

/** The lists of the model a section's text goes over (its lines inputs, the features). @param {string} text @param {Template} template */
const listsIn = (text, template) =>
  varsIn(parse(text)).filter((p) => p === "features" || template.inputs?.some((i) => i.id === p && i.kind === "lines"));

/** A section that is one text input under its heading ("What's next"). @param {string} text @param {Template} template */
function wholeInput(text, template) {
  const body = parse(text).filter((n) => !(n.t === "tag" && n.name === "h") && (n.t !== "text" || n.v.trim()));
  const one = body.length === 1 ? body[0] : null;
  const path = one?.t === "var" ? one.path : "";
  return template.inputs?.some((i) => i.id === path && (i.kind === "text" || i.kind === "longtext")) ? path : "";
}

/** @param {any} model @param {string} id @param {any[]} nodes @param {string} text @param {Where} at */
function wholeValue(model, id, nodes, text, at) {
  const value = markdown(nodes.filter((n) => !(n.t === "tag" && n.name === "h")));
  if (value === null) return null;
  const m = structuredClone(model);
  setTrIn(m, "inputs", id, at.lang, value.trim());
  return value.trim() && readsAs(m, text, linesOf(nodes), at) ? m : null;
}

/** The section filled again reads as the lines typed. @param {any} m @param {string} text @param {Line[]} now @param {Where} at */
function readsAs(m, text, now, at) {
  const got = filled(text, scopeAt(m, at), at.kept).lines;
  return (
    got.length === now.length &&
    got.every((l, i) => {
      // a feature's name is bold by itself
      if (l.owner?.key === "features") return l.depth === now[i].depth && plain(l.bb) === plain(now[i].bb);
      return keyOf(l) === keyOf(now[i]);
    })
  );
}

/** @param {any} model @param {Line[]} was @param {Line[]} now @param {string} fallback @param {string} text @param {any} scope @param {Where} at */
function placed(model, was, now, fallback, text, scope, at) {
  const m = structuredClone(model);
  const pairs = [...common(was.map(keyOf), now.map(keyOf)), /** @type {[number, number]} */ ([was.length, now.length])];
  /** @type {(Owner | null)[]} */
  const owners = now.map(() => null);
  /** @type {Set<number>} */
  const same = new Set();
  /** @type {{ src: any, values: Record<string, string> }[]} */
  const values = [];
  /** @type {Record<string, boolean>} */
  const switches = {};
  const back = offLines(text, scope, at.template, at.kept);
  const touched = new Set();
  let [i, j] = [0, 0];
  for (const [ti, tj] of pairs) {
    const gapFrom = i;
    let left = now.slice(j, tj).map((line, n) => ({ line, at: j + n }));
    // a template's line that was off is back
    left = left.filter(({ line }) => {
      const hit = back.find((b) => keyOf(b.line) === keyOf(line) && !(b.id in switches));
      if (hit) switches[hit.id] = true;
      return !hit;
    });
    let gone = 0;
    while (i < ti) {
      const o = was[i];
      if (o.owner) {
        // a list's run: the new lines here are its own, but for the ones the template's lines after it need
        const { key } = o.owner;
        const run = [];
        while (i < ti && was[i].owner?.key === key) run.push(was[i++]);
        touched.add(key);
        const rest = was.slice(i, ti).filter((l) => !l.owner).length;
        const mine = left.splice(0, Math.max(0, left.length - rest));
        const heads = run.filter((l) => !l.owner?.sub);
        const top = Math.min(...run.map((l) => l.depth));
        let n = 0;
        for (const x of mine)
          owners[x.at] = {
            key,
            index: x.line.depth > top ? -2 : (heads[n++]?.owner?.index ?? -1),
            sub: x.line.depth > top,
          };
        continue;
      }
      i++;
      const next = left[0]?.line;
      const got =
        next && o.src && next.kind === o.kind && next.depth === o.depth ? readValues(o.src, next.bb, at) : null;
      if (got) {
        values.push({ src: o.src, values: got });
        left.shift();
        continue;
      }
      const id = o.src ? switchOf(o.src.node, at.template) : "";
      if (id) switches[id] = false;
      else if (!was.slice(gapFrom, i - 1).some((p) => p.src && p.depth < o.depth)) return null;
      gone++;
    }
    if (left.length) {
      if (gone) return null; // the template's line reworded
      const key = was[gapFrom - 1]?.owner?.key || was[ti]?.owner?.key || fallback;
      if (!key) return null;
      touched.add(key);
      for (const x of left) owners[x.at] = { key, index: x.line.depth > 1 ? -2 : -1, sub: x.line.depth > 1 };
    }
    if (ti < was.length) {
      owners[tj] = was[ti].owner || null;
      same.add(tj);
    }
    [i, j] = [ti + 1, tj + 1];
  }
  for (const v of values) setValues(m, v.src, v.values, at);
  for (const [id, on] of Object.entries(switches)) setTrIn(m, "inputs", id, BASE, on);
  for (const key of touched) if (!setList(m, key, itemsOf(key, was, now, owners, same), at)) return null;
  return m;
}

/** A list's items as they read now. @param {string} key @param {Line[]} was @param {Line[]} now @param {(Owner | null)[]} owners @param {Set<number>} same @returns {Item[]} */
function itemsOf(key, was, now, owners, same) {
  /** @type {Item[]} */
  const out = [];
  now.forEach((line, n) => {
    const o = owners[n];
    if (o?.key !== key) return;
    const last = out[out.length - 1];
    if (o.sub && last) {
      last.lines.push(line);
      if (!same.has(n)) last.same = false;
      return;
    }
    out.push({ old: o.index >= 0 ? o.index : null, lines: [line], same: same.has(n) });
  });
  // a point taken from under a line: it isn't the same any more
  const count = (/** @type {number} */ i) => was.filter((l) => l.owner?.key === key && l.owner.index === i).length;
  for (const x of out) if (x.old !== null && x.same && x.lines.length !== count(x.old)) x.same = false;
  // moved: the same words as one that's gone from its place
  const used = new Set(out.map((x) => x.old));
  for (const x of out) {
    if (x.old !== null) continue;
    const from = was.find(
      (l) => l.owner?.key === key && !l.owner.sub && !used.has(l.owner.index) && keyOf(l) === keyOf(x.lines[0]),
    );
    if (!from?.owner) continue;
    x.old = from.owner.index;
    used.add(x.old);
  }
  return out;
}

/**
 * What you typed in a section, into a copy of the model: where it belongs, or as the model's own text for the version
 * its site shows (the other versions stay the template's). Back to the template by itself when it reads as it again.
 * @param {any} model @param {any} sec the template's section @param {string} typed @param {Where} at
 */
export function editSection(model, sec, typed, at) {
  const own = ownSection(model, sec.id);
  const keys = (/** @type {Line[]} */ lines) => lines.map(keyOf).join("\n");
  if (!own && keys(sectionFilled(model, sec, at).lines) === keys(linesOf(parse(typed)))) return model;
  if (!own || onlyThis(own, sec, at)) {
    const m = mapped(model, textAt(sec, at), typed, at);
    if (m) {
      if (own) useTemplateText(m.sections[sec.id]);
      return m;
    }
  }
  if (own && !readsSame(typed, sectionFilled(model, sec, at).text)) {
    const m = mapped(model, textAt(own, at), typed, at);
    if (m) return m;
  }
  const m = structuredClone(model);
  const st = ((m.sections ||= {})[sec.id] ||= {});
  if (!own) customize(st, sec);
  const v = versionOf(st, at);
  if (v) st[v.map][v.key] = typed;
  else st.text = typed;
  return m;
}

/** The model's own text differs from the template it came from only in this site's version (and the template is still that). */
function onlyThis(/** @type {any} */ own, /** @type {any} */ sec, /** @type {Where} */ at) {
  if (!own.base || !sameText(own.base, sec)) return false;
  const x = structuredClone(own);
  const v = versionOf(sec, at);
  if (v) (x[v.map] ||= {})[v.key] = sec[v.map][v.key];
  else x.text = sec.text;
  return sameText(x, sec);
}
