// The kinds of section template the template page edits – the model template (your listings on Printables,
// MakerWorld and the forum), the sell offer template and the list post template (sale portals), the posts' templates
// (a month, a year, want to buy: features/posts) – and what differs
// between them: where each is kept, the sites a section shows on, the languages it has versions in, the offer types,
// the records with their own text for a section (models, offers), and how the preview writes one for a site.
import {
  state,
  modelTemplate,
  saveModelTemplate,
  saveModel,
  siteLang,
  ctxFor,
  sellTemplate,
  saveSellSectionTemplate,
  saveSell,
  gameNames,
  savePostTemplate,
} from "../../app/state.js";
import { LANGS, BASE } from "../../core/lang.js";
import { SITES, MODEL_VARS } from "../models/sections/scope.js";
import { renderSections } from "../models/sections/render.js";
import { titleFor } from "../models/template.js";
import { toBBCode, toHtml } from "./engine/output.js";
import { OFFER_VARS, LIST_VARS } from "../sell/sections/scope.js";
import { renderSell } from "../sell/sections/render.js";
import { langHeading } from "../sell/template/render.js";
import { portalList, activePortals } from "../sell/portals.js";
import { OFFER_TYPES } from "../sell/template/defaults.js";
import { PLACES, renderPost } from "../posts/render.js";
import { MONTH_VARS, YEAR_VARS, WANT_VARS } from "../posts/scope.js";
import { sampleScope } from "../posts/samples.js";
import { placeLang } from "../posts/posts-data.js";
import { SAMPLE_IDS, SAMPLE_VARS, sampleOffer, sampleList } from "../sell/template/samples.js";

const SITE_NAMES = { printables: "Printables", makerworld: "MakerWorld", forum: "Forum" };

/** The sale portals (built in and yours), every one: a section may show on any. */
const portals = () =>
  portalList(
    state.portals,
    LANGS.map((l) => l.id),
  );

/** The portals you sell on (Settings › Portals): the preview's tabs. */
const onPortals = () =>
  activePortals(
    state.portals,
    LANGS.map((l) => l.id),
  ).map((p) => ({ id: p.id, name: p.name }));

/** The languages besides the template's own a sell template can have a version of a section in. */
const otherLangs = (t) => LANGS.map((l) => l.id).filter((l) => l !== (t?.lang || BASE));

/** The model as the template writes it for a site (the template's text in every section: a model's own would hide what you change). */
function modelPreview(t, id, site) {
  const m = state.models.find((x) => x.id === id);
  if (!m) return null;
  const lang = siteLang(site);
  const ctx = ctxFor(m, lang);
  const opts = { site, lang };
  const shown = {
    ...m,
    sections: Object.fromEntries(
      Object.entries(m.sections || {}).map(([sid, st]) => [sid, { off: st.off, show: st.show }]),
    ),
  };
  const forum = site === "forum";
  const blocks = renderSections(shown, t, ctx, opts).map((b) => ({
    id: b.id,
    text: forum ? toBBCode(b.nodes) : toHtml(b.nodes),
  }));
  return {
    title: titleFor(shown, t, ctx, opts),
    format: forum ? "bbcode" : "html",
    blocks,
    text: blocks.map((b) => b.text).join(forum ? "\n\n" : ""),
  };
}

/** A made-up offer (or list post) as the template writes it for a portal, in every language the portal is set to. */
function sellPreview(t, sample, site, kind) {
  const portal = portals().find((p) => p.id === site);
  if (!portal) return null;
  const record = kind === "list" ? sampleList() : sampleOffer(sample);
  const ctx = {
    gameNames: gameNames(portal.langs[0]),
    sampleVars: SAMPLE_VARS,
    portalNames: Object.fromEntries(portals().map((p) => [p.id, p.name])),
    offerTemplate: kind === "list" ? sellTemplate("sell") : t,
  };
  const r = renderSell(record, t, portal, { lang: portal.langs[0], ctx });
  const blocks = r.parts.flatMap((p) => [
    ...(r.langs.length > 1 ? [{ id: "", sep: true, text: langHeading(t, p.lang) }] : []),
    ...p.sections,
  ]);
  return { title: r.title, format: r.format, blocks, text: r.text };
}

/** A made-up summary (or want to buy post) as the template writes it for a place, in the language it gets. */
function postPreview(t, place) {
  const lang = placeLang(place);
  const r = renderPost(t, sampleScope(t.kind, { lang, site: place }), { place, lang });
  return { ...r, format: r.format === "text" ? "text" : "bbcode" };
}

/** A post's kind (features/posts): written live from your data, so there are no records with their own text. */
const postKind = (id, vars) => ({
  id,
  post: true,
  file: `templates/sections/${id}.json`,
  vars,
  template: () => state.postTemplates[id],
  save: (t) => savePostTemplate(t),
  sites: () => PLACES.map((p) => ({ id: p.id, name: p.name })),
  previewSites: () => PLACES.map((p) => ({ id: p.id, name: p.name })),
  langs: (t) => otherLangs(t),
  types: null,
  records: () => [],
  saveRecords: async () => {},
  samples: () => [{ id, name: "", type: id }],
  preview: (t, sample, place) => postPreview(t, place),
});

export const KINDS = {
  model: {
    id: "model",
    file: "templates/sections/model.json",
    vars: MODEL_VARS,
    template: () => modelTemplate(),
    save: (t) => saveModelTemplate(t),
    sites: () => SITES.map((id) => ({ id, name: SITE_NAMES[id] })),
    previewSites: () => SITES.map((id) => ({ id, name: SITE_NAMES[id] })),
    langs: () => [],
    types: null,
    /** the records that can have their own text for a section */
    records: () => state.models,
    saveRecords: async (list) => {
      for (const m of list) await saveModel(m);
    },
    /** what the preview can show: one of your models */
    samples: () =>
      [...state.models]
        .sort((a, b) => String(a.title || a.id).localeCompare(String(b.title || b.id)))
        .map((m) => ({ id: m.id, name: m.title || m.game || m.id })),
    preview: (t, sample, site) => modelPreview(t, sample, site),
  },
  sell: {
    id: "sell",
    file: "templates/sections/sell.json",
    vars: OFFER_VARS,
    template: () => sellTemplate("sell"),
    save: (t) => saveSellSectionTemplate(t),
    sites: () => portals().map((p) => ({ id: p.id, name: p.name })),
    previewSites: onPortals,
    langs: (t) => otherLangs(t),
    types: OFFER_TYPES,
    records: () => Object.values(state.sell.offers || {}),
    saveRecords: () => saveSell(),
    /** made-up offers, one of each type (the label names them: sample_<type>) */
    samples: () => SAMPLE_IDS.map((id) => ({ id, name: "", type: id })),
    preview: (t, sample, site) => sellPreview(t, sample, site, "sell"),
  },
  list: {
    id: "list",
    file: "templates/sections/list.json",
    vars: LIST_VARS,
    template: () => sellTemplate("list"),
    save: (t) => saveSellSectionTemplate(t),
    sites: () => portals().map((p) => ({ id: p.id, name: p.name })),
    previewSites: onPortals,
    langs: (t) => otherLangs(t),
    types: null,
    records: () => [],
    saveRecords: async () => {},
    samples: () => [{ id: "list", name: "", type: "list" }],
    preview: (t, sample, site) => sellPreview(t, sample, site, "list"),
  },
  month: postKind("month", MONTH_VARS),
  year: postKind("year", YEAR_VARS),
  want: postKind("want", WANT_VARS),
};

/** A kind (the model template's when it's unknown). @param {string} kind */
export const kindOf = (kind) => KINDS[kind] || KINDS.model;
