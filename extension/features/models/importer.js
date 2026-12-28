// @ts-check
// Turn an already published description (Printables/MakerWorld HTML) into a model config.
import { gameFromTitle, parseDate, slugify } from "../../core/text.js";
import { emptyModel } from "./template.js";
import { moduleLabels } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

/* ---------- tiny HTML tree (enough for TipTap-style descriptions) ---------- */

const VOID = new Set(["br", "img", "hr", "input", "meta", "link"]);

export function parseHtml(html) {
  const root = { tag: "#root", children: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<\/?([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith("<!--")) continue;
    const top = stack[stack.length - 1];
    if (m[3] !== undefined) {
      top.children.push({ text: decodeEntities(m[3]) });
      continue;
    }
    const tag = m[1].toLowerCase();
    if (m[0][1] === "/") {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const attrs = {};
    for (const a of m[2].matchAll(/([a-zA-Z-]+)\s*=\s*"([^"]*)"/g)) attrs[a[1].toLowerCase()] = decodeEntities(a[2]);
    const node = { tag, attrs, children: [] };
    top.children.push(node);
    if (!VOID.has(tag) && !m[2].trim().endsWith("/")) stack.push(node);
  }
  return root;
}

export function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

/** Node -> our markdown subset (inline only). */
function md(node) {
  if (node.text !== undefined) return node.text.replace(/\s+/g, " ");
  const inner = node.children.map(md).join("");
  switch (node.tag) {
    case "strong":
    case "b":
      return inner.trim() ? `**${inner.trim()}**${/\s$/.test(inner) ? " " : ""}` : inner;
    case "em":
    case "i":
      return inner.trim() ? `*${inner.trim()}*` : inner;
    case "a":
      return node.attrs.href && node.attrs.href !== inner.trim() ? `[${inner.trim()}](${node.attrs.href})` : inner;
    case "br":
      return "\n";
    case "ul":
    case "ol":
      return "";
    default:
      return inner;
  }
}

export function plain(node) {
  if (node.text !== undefined) return node.text;
  return node.children.map(plain).join(node.tag === "li" || node.tag === "p" ? " " : "");
}

/** List item -> "text\n- sub\n- sub" */
function liText(li) {
  const main = md(li)
    .replace(/[ \t]+/g, " ")
    .trim();
  const subs = [];
  for (const c of li.children) {
    if (c.tag === "ul" || c.tag === "ol")
      for (const s of c.children.filter((x) => x.tag === "li")) subs.push(liText(s).replace(/\n/g, " "));
  }
  return [cleanItem(main), ...subs.map((s) => `- ${cleanItem(s)}`)].join("\n");
}

function cleanItem(s) {
  let t = s
    .replace(/\s+/g, " ")
    .replace(/\*\*\s*\*\*/g, "")
    .trim();
  t = t
    .replace(/\s*[,.;:]\s*\*\*$/, "**")
    .replace(/\s*[,;]\s*$/, "")
    .replace(/([^.])\.$/, "$1")
    .trim();
  return t.replace(/^(\**\s*)([a-z])/, (m, pre, ch) => pre + ch.toUpperCase());
}

/** Split description into [{ heading, lists: [itemText], paragraphs: [text] }]; the part before the first h3 has heading "". */
export function splitSections(html) {
  const root = parseHtml(html || "");
  const secs = [{ heading: "", items: [], paragraphs: [] }];
  const walk = (nodes) => {
    for (const n of nodes) {
      if (n.text !== undefined) continue;
      const cur = secs[secs.length - 1];
      if (/^h[1-6]$/.test(n.tag))
        secs.push({
          heading: plain(n).replace(/\s+/g, " ").trim().replace(/:$/, "").trim(),
          items: [],
          paragraphs: [],
        });
      else if (n.tag === "ul" || n.tag === "ol")
        cur.items.push(...n.children.filter((c) => c.tag === "li").map(liText));
      else if (n.tag === "p") {
        const t = md(n).trim();
        if (t) cur.paragraphs.push(t);
      } else walk(n.children);
    }
  };
  walk(root.children);
  return secs;
}

/** @type {[RegExp, string][]} heading on the published page -> template section id */
const HEADING_MAP = [
  [/^important/i, "notes"],
  [/^supports?\b/i, "supports"],
  [/features|what'?s included/i, "features"],
  [/^requirements?/i, "requirements"],
  [/^instructions?|^printing/i, "instructions"],
  [/future|what'?s next/i, "future"],
  [/^update/i, "updates"],
];

function presetMatch(section, text) {
  for (const it of section.items || []) {
    if (!it.match || it.id.startsWith("@")) continue;
    try {
      if (new RegExp(it.match, "i").test(text)) return it;
    } catch {
      /* bad regex in template */
    }
  }
  return null;
}

/**
 * Build a model from a published listing.
 * src = { title, summary, description (HTML), tags: [], firstPublish, datePublished, url, id, site }
 */
export function modelFromListing(src, template, id) {
  /** @type {any} */
  const model = emptyModel(id || slugify(src.title));
  // read against the latest model template from before section templates: import-data.js moves it on (sections/migrate.js)
  model.templateVersion = template.version;
  model.vars = {};
  model.title = src.title || "";
  model.summary = src.summary || "";
  model.game = gameFromTitle(src.title);
  if (src.firstPublish) model.createdAt = src.firstPublish;
  if (src.datePublished) model.updatedAt = src.datePublished;
  const leftovers = [];
  const secById = Object.fromEntries(template.sections.map((s) => [s.id, s]));

  for (const s of splitSections(src.description)) {
    const target = HEADING_MAP.find(([re]) => re.test(s.heading))?.[1];
    if (!s.heading) continue; // donation + intro: covered by the template
    if (target === "updates") {
      const date = parseDate(s.heading);
      const ver = (s.heading.match(/version\s+([\d.]+)/i) || [])[1] || "";
      model.updates.push({
        version: ver.replace(/\.$/, ""),
        date,
        items: s.items.length ? s.items : s.paragraphs,
        on: true,
      });
      continue;
    }
    if (target === "features") {
      for (const t of s.items) {
        const [first, ...rest] = t.split("\n");
        const m = first.match(/^\*\*(.+?)\*\*\s*[-–:]?\s*(.*)$/) || first.match(/^(.+?)\s+[-–]\s+(.*)$/);
        const title = (m ? m[1] : first).replace(/\s*[-–]\s*$/, "").trim();
        const text = [(m ? m[2] : "").replace(/^[-–]\s*/, ""), ...rest].join("\n").trim();
        model.features.push({
          id: `f${model.features.length + 1}`,
          title: title[0] ? title[0].toUpperCase() + title.slice(1) : title,
          text,
          parts: [],
          on: true,
        });
      }
      continue;
    }
    if (target === "future") {
      const text = [...s.paragraphs, ...s.items].filter((x) => !/^enjoy!?$/i.test(x.trim())).join("\n\n");
      if (text) model.sections.future = { text };
      continue;
    }
    if (!target) {
      leftovers.push(`## ${s.heading}\n${[...s.paragraphs, ...s.items.map((i) => `- ${i}`)].join("\n")}`);
      continue;
    }
    const sec = secById[target];
    const st = (model.sections[target] = model.sections[target] || {});
    st.items = st.items || {};
    st.custom = st.custom || [];
    for (const t of [...s.paragraphs, ...s.items]) {
      if (target === "requirements") {
        const g = t.match(/(\d[\d\s.,]*)\s*g\b/i);
        const bed = t.match(/(\d+(?:[.,]\d+)?)\s*(?:mm|cm)?\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm)?/i);
        const settings = t.match(/printed (?:it )?with ([^)]*?line width)/i);
        if (settings) {
          model.stats.printSettings = settings[1].replace(/\b0\.(\d+) line width/, "0.$1 mm line width");
          const instructions = (model.sections.instructions ||= {});
          instructions.items = { ...(instructions.items || {}), settings: true };
        }
        if (g && !/\bbed\b/i.test(t)) {
          model.stats.filament = g[1].replace(/[\s,]/g, "");
          st.items.filament = true;
          continue;
        }
        if (bed && /bed/i.test(t)) {
          const k = /cm/i.test(bed[0]) ? 10 : 1;
          model.stats.bedX = String(Math.round(parseFloat(bed[1].replace(",", ".")) * k));
          model.stats.bedY = String(Math.round(parseFloat(bed[2].replace(",", ".")) * k));
          const note = t
            .slice(t.indexOf(bed[0]) + bed[0].length)
            .replace(/^[\s,]*(print bed|bed)?/i, "")
            .trim();
          if (note) model.vars.bedNote = ` ${note}`;
          st.items.bed = true;
          continue;
        }
      }
      if (target === "supports" && /expansion/i.test(t) && !/sleeve/i.test(t)) {
        model.expansions[
          t
            .replace(/\*\*/g, "")
            .replace(/[,.;]\s*$/, "")
            .trim()
        ] = true;
        continue;
      }
      const preset = presetMatch(sec, t);
      if (preset) {
        st.items[preset.id] = true;
        if (preset.id === "sleeves") {
          const v = t
            .replace(/\*\*/g, "")
            .replace(/^sleeves?\b\s*[-–:]?\s*/i, "") // ("Sleeved cards…" is a text of its own)
            .trim();
          if (v) model.vars.sleeves = v;
        }
        continue;
      }
      if (/commercial licen/i.test(t)) continue; // in the template's support section
      st.custom.push(t);
    }
    // presets that weren't in the old description are off
    for (const it of sec.items || []) if (!it.id.startsWith("@") && !(it.id in st.items)) st.items[it.id] = false;
  }
  if (leftovers.length) model.privateNotes = `${labels.leftovers}\n\n${leftovers.join("\n\n")}`;
  model.tags.extra = (src.tags || []).map((t) => String(t).toLowerCase().replace(/_/g, " "));
  return model;
}
