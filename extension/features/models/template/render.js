// @ts-check
// Description templates · rendering a model: blocks, HTML (Printables / MakerWorld), BBCode (forum), titles.
import { fillVars, list, paragraphs, inline } from "../../../core/md.js";
import { formatDate, autoTitle, shortenTitle, DEFAULT_TITLE_PATTERN } from "../../../core/text.js";
import { BASE, localizeTemplate, localizeModel, ownTr, tr } from "../../../core/lang.js";
import { inlineBB, listBB, paragraphsBB } from "../../../core/bbcode.js";
import { DEFAULT_FORUM_TITLE, DEFAULT_FORUM_TITLE_I18N, LINK_SITES, showsOn } from "./defaults.js";
import { buildVars, filledHeading, itemOn, itemText, plansFor, sectionTextFor, sortedUpdates } from "./model.js";
import { enabledExpansions, expansionItems, upgradeItems } from "./expansions.js";

/**
 * The description as blocks: { sid, heading (markdown), parts: [{ p: text } | { list: [items] }], spoiler }.
 * opts = { lang, site }; ctx = { files: [stl names], expansions: [game expansion names], gameNames: {game: name in lang}, plans }
 */
export function renderBlocks(model, template, ctx = {}, opts = {}) {
  const { lang = BASE, site } = opts;
  const t = localizeTemplate(template, lang);
  const m = localizeModel(model, lang, ctx.gameNames);
  const vars = buildVars(m, t);
  const out = [];
  const push = (sec, heading, parts) => {
    parts = parts.filter((x) => (x.p !== undefined ? String(x.p).trim() : x.list.length));
    if (parts.length) out.push({ sid: sec.id, heading, parts, spoiler: !!sec.spoiler });
  };
  for (const sec of t.sections) {
    if (!showsOn(sec, site)) continue;
    const st = m.sections?.[sec.id] || {};
    if (st.off) continue;
    if (sec.kind === "text") {
      const text = fillVars(sectionTextFor(m, sec), vars);
      if (text && text.trim()) push(sec, filledHeading(sec.heading, vars), [{ p: text }]);
    } else if (sec.kind === "list") {
      const items = [];
      for (const it of sec.items || []) {
        if (it.id === "@custom") items.push(...(st.custom || []).map((x) => fillVars(x, vars) ?? x));
        else if (it.id === "@expansions") items.push(...expansionItems(m, it, vars, ctx));
        else if (it.id === "@upgrades") items.push(...upgradeItems(m, it, vars, ctx));
        else if (itemOn(m, sec, it, ctx)) {
          const x = itemText(m, sec, it, vars);
          if (x !== null) items.push(x);
        }
      }
      push(sec, filledHeading(sec.heading, vars), [{ list: items.filter((x) => String(x ?? "").trim()) }]);
    } else if (sec.kind === "features") {
      const items = (m.features || [])
        .filter((f) => f.on !== false && (f.title || "").trim())
        .map((f) =>
          f.text && f.text.trim()
            ? fillVars(sec.itemFormat || "**{{title}}** – {{text}}", { title: f.title.trim(), text: f.text.trim() })
            : `**${f.title.trim()}**`,
        );
      push(sec, filledHeading(sec.heading, vars), [{ list: items }]);
    } else if (sec.kind === "updates") {
      for (const u of sortedUpdates(m)) {
        const h = u.version ? sec.heading : sec.headingNoVersion || sec.heading;
        const hv = { ...vars, date: formatDate(u.date), version: u.version || "" };
        const items = (u.items || []).filter((x) => String(x).trim());
        push(sec, filledHeading(h, hv), [items.length ? { list: items } : { p: u.text || "" }]);
      }
    } else if (sec.kind === "links") {
      const lines = LINK_SITES.filter((s) => m.published?.[s.id]?.url).map((s) =>
        fillVars(sec.itemFormat || "[{{site}}]({{url}})", { ...vars, site: s.name, url: m.published[s.id].url }),
      );
      push(sec, filledHeading(sec.heading, vars), [{ p: lines.filter(Boolean).join("\n") }]);
    } else if (sec.kind === "plans") {
      const items = plansFor(sec, model, ctx.plans).map((p) => {
        const pv = {
          game: ctx.gameNames?.[p.game] || p.game,
          text: tr(p, "text", lang) || "",
          when: tr(p, "when", lang) || "",
        };
        return (
          fillVars(sec.itemFormat || "**{{game}}** – {{text}}", pv) ??
          fillVars("**{{game}}** – {{text}}", pv) ??
          `**${pv.game}**`
        );
      });
      push(sec, filledHeading(sec.heading, vars), [{ list: items }]);
    }
  }
  return out;
}

export function blocksToHtml(blocks) {
  return blocks
    .map(
      (b) =>
        (b.heading ? `<h3>${inline(b.heading)}</h3>` : "") +
        b.parts.map((x) => (x.p !== undefined ? paragraphs(x.p) : list(x.list))).join(""),
    )
    .join("");
}

/** BBCode: bold headings, [list]s, spoilers where the section asks for one; blocks apart by a blank line. */
export function blocksToBBCode(blocks) {
  return blocks
    .map((b) => {
      let body = b.parts.map((x) => (x.p !== undefined ? paragraphsBB(x.p) : listBB(x.list))).join("\n");
      if (b.spoiler) body = `[spoiler]\n${body}\n[/spoiler]`;
      return [b.heading ? `[b]${inlineBB(b.heading)}[/b]` : "", body].filter(Boolean).join("\n");
    })
    .join("\n\n");
}

/** Render the full description HTML. opts = { lang, site } (defaults: English, every section). */
export function renderDescription(model, template, ctx = {}, opts = {}) {
  return blocksToHtml(renderBlocks(model, template, ctx, opts));
}

export function renderBBCode(model, template, ctx = {}, opts = {}) {
  return blocksToBBCode(renderBlocks(model, template, ctx, { site: "forum", ...opts }));
}

/** The title for a site in a language: the model's own title (Custom title) or the template's pattern. */
export function titleFor(model, template, ctx = {}, opts = {}) {
  const { lang = BASE, site = "printables" } = opts;
  const t = localizeTemplate(template, lang);
  const m = localizeModel(model, lang, ctx.gameNames);
  const custom = model.customTitle ?? !!(model.title || "").trim();
  const exp = { count: enabledExpansions(model, ctx).length, allIn: !!model.allIn };
  const title = custom ? m.title : autoTitle(m.game, exp, t.titlePattern || ctx.titlePattern || DEFAULT_TITLE_PATTERN);
  if (site === "makerworld") return (ownTr(model, "titleMakerWorld", lang) || "").trim() || shortenTitle(title, 50);
  if (site === "forum") {
    const pattern =
      t.forumTitlePattern ||
      (lang !== BASE && DEFAULT_FORUM_TITLE_I18N[lang]?.forumTitlePattern) ||
      DEFAULT_FORUM_TITLE;
    return autoTitle(m.game, exp, pattern.replace(/\{\{\s*title\s*\}\}/g, title));
  }
  return title;
}
