// @ts-check
// A publish job: everything the site panel needs for one model (texts in the site's language, tags, files).
// Built by the model editor (Publish / Update) and by the panel itself (on a site's edit or new page).
// For an update, only files that are new or changed since the site got them are attached; the job lists
// what to replace or remove on the site by hand.
// The functions get the data they work from (`data`: the app's state, or a panel's workspace – app/workspace.js:
// settings, templates, games, bgg, plans, modelsRoot) instead of importing the app.
import { modelTemplate, siteLang, ctxFor } from "../models/context.js";
import { nextHtml, nextBBCode } from "../models/sections/render.js";
import { modelDir } from "../models/folders.js";
import { titleFor } from "../models/template.js";
import { buildTags } from "../../core/text.js";
import { isEdited } from "../../core/photo-edit.js";
import { photoFiles, orderPhotos, stlFiles, threeMfFiles } from "../models/files.js";
import { saveJob, kvGet, kvSet } from "../../core/data/store.js";
import { SITES } from "./sites.js";
import { editUrl, profileEditUrl, fileEntry, hashDiff, siteDiff } from "../models/published.js";
import { siteFiles } from "../sync/sources.js";
import { tr } from "../../core/lang.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

export function htmlToText(html) {
  const d = document.createElement("div");
  d.innerHTML = html.replace(/<\/(p|h3|li)>/g, "</$1>\n");
  return d.textContent.replace(/\n{3,}/g, "\n\n").trim();
}

/** "new" when the model isn't on the site yet, else "update". */
export const modeFor = (site, model) => (site !== "forum" && editUrl(site, model) ? "update" : "new");

/** The model's files as File objects with their manifest entries: { stl, threeMf, photos, extra }, and which photos are
 * edited copies (editedPhotos: names) */
async function collectFiles(data, site, model, report) {
  const f = model.files;
  // first await in a click, so Chrome can still show its "allow access" prompt (the forum takes no files)
  const root = site === "forum" ? null : await modelDir(data.modelsRoot, f, true);
  const out = { stl: [], threeMf: [], photos: [], extra: [], editedPhotos: [] };
  if (!root) return out;
  // the file on disk (not a copy in memory: a model's 3MF / STL set can be hundreds of MB); saveJob stores each
  // one in IndexedDB on its own
  const toFile = async (x) => {
    const file = await x.handle.getFile();
    return file.type
      ? file
      : new File([file], file.name, { type: "application/octet-stream", lastModified: file.lastModified });
  };
  const toFiles = async (xs) => {
    const out = [];
    for (const x of xs) out.push(await toFile(x));
    return out;
  };
  report(labels.collecting);
  const all = orderPhotos(await photoFiles(root, f.photosDir, f.photoEdits), f.photoOrder, f.photoExcluded);
  const ph = all.filter((p) => !p.excluded);
  const max = SITES[site].photoMax || ph.length;
  out.photos = await toFiles(ph.slice(0, max));
  out.editedPhotos = out.photos.filter((_, i) => ph[i].edit && isEdited(ph[i].edit)).map((x) => x.name);
  out.stl = await toFiles(await stlFiles(root, f.stlDir));
  out.threeMf = await toFiles(await threeMfFiles(root, f.threeMf));
  for (const s of f.extraSets || []) {
    const files = [...(await stlFiles(root, s.stlDir)), ...(await threeMfFiles(root, s.threeMf))];
    // folder: the set's name (on the site such files usually sit in a folder of that name, e.g. "Version 1")
    if (files.length)
      out.extra.push({
        name: s.name || "Extra files",
        folder: s.name || "",
        kind: "files",
        files: await toFiles(files),
      });
    const ph2 = await photoFiles(root, s.photosDir, s.photoEdits);
    if (ph2.length)
      out.extra.push({
        name: `${s.name || "Extra"} photos`,
        folder: s.name || "",
        kind: "photos",
        files: await toFiles(ph2),
      });
  }
  return out;
}

/**
 * A file's manifest entry; its content hash is remembered (IndexedDB `hash:<name>|<size>|<modified>`), so a file
 * that hasn't changed since the last job or check isn't read and hashed again.
 * @param {File} f
 */
async function cachedEntry(f) {
  const key = `hash:${f.name}|${f.size}|${f.lastModified}`;
  const hash = await kvGet(key).catch(() => null);
  if (hash) return { name: f.name, size: f.size, hash };
  const entry = await fileEntry(f);
  await kvSet(key, entry.hash).catch(() => {});
  return entry;
}

/** Manifest of the folder's current files (what the site will have once this job is published). */
export async function manifestOf(files) {
  const m = {};
  // one at a time: a file not hashed before is read whole
  for (const g of ["stl", "threeMf", "photos"]) {
    m[g] = [];
    for (const f of files[g] || []) m[g].push(await cachedEntry(f));
  }
  return m;
}

const GROUPS = ["stl", "threeMf", "photos"];
const pathOf = (name, folder) => (folder ? `${folder}/${name}` : name);

/**
 * What an update has to upload. Exact when the panel recorded the site's files (content fingerprints) at
 * the last publish / update; otherwise from the site's file list (fetched now): dates, names and folders.
 * -> { source: "hash" | "site" | "none", groups: { stl, threeMf, photos: diff }, warning? }
 */
/** @param {string} site @param {any} model @param {any} files @param {any} manifest @param {(text: string) => void} [report] */
export async function planUpdate(site, model, files, manifest, report = () => {}) {
  const had = model.published?.[site]?.files;
  if (had) return { source: "hash", groups: Object.fromEntries(GROUPS.map((g) => [g, hashDiff(manifest[g], had[g])])) };
  let list = null;
  try {
    report(format(labels.readingSite, { site: SITES[site].name }));
    list = await siteFiles(site, model.published?.[site]);
  } catch (e) {
    return {
      source: "none",
      groups: {},
      warning: format(labels.couldntRead, { site: SITES[site].name, error: e.message }),
    };
  }
  if (!list)
    return {
      source: "none",
      groups: {},
      warning: labels.noSiteId,
    };
  const entry = (f, folder) => ({ name: f.name, size: f.size, time: f.lastModified, folder });
  const extraOf = (re) =>
    files.extra
      .filter((x) => x.kind === "files")
      .flatMap((x) => x.files.filter((f) => re.test(f.name)).map((f) => entry(f, x.folder)));
  const local = {
    stl: [...files.stl.map((f) => entry(f, "")), ...extraOf(/\.(stl|step|stp|obj)$/i)],
    threeMf: [...files.threeMf.map((f) => entry(f, "")), ...extraOf(/\.3mf$/i)],
    photos: [...files.photos, ...files.extra.filter((x) => x.kind === "photos").flatMap((x) => x.files)].map((f) =>
      entry(f, ""),
    ),
  };
  return {
    source: "site",
    at: list.at,
    groups: {
      stl: siteDiff(local.stl, list.stl),
      threeMf: siteDiff(local.threeMf, list.threeMf, { dateOnly: site === "makerworld" }),
      photos: siteDiff(local.photos, list.photos, {
        photos: true,
        edited: files.editedPhotos,
        since: model.published?.[site]?.updated || model.published?.[site]?.date,
      }),
    },
  };
}

/** Keep only the files the plan uploads (changed + added); `skip` holds paths the user unticked. */
export function applyPlan(files, plan, skip = new Set()) {
  if (!plan || plan.source === "none") return;
  const up = new Set(
    GROUPS.flatMap((g) => [...(plan.groups[g]?.changed || []), ...(plan.groups[g]?.added || [])]).filter(
      (p) => !skip.has(p),
    ),
  );
  for (const g of GROUPS) files[g] = files[g].filter((f) => up.has(f.name));
  if (plan.source === "site") {
    for (const x of files.extra)
      x.files = x.files.filter((f) => up.has(x.kind === "photos" ? f.name : pathOf(f.name, x.folder)));
    files.extra = files.extra.filter((x) => x.files.length);
  }
}

/**
 * Build and store the job for a site; returns it. opts: { lang, mode, report(text) }.
 * Throws NeedsPermission (see modelDir) when the folder needs a click to allow access.
 */
export async function buildJob(data, site, model, opts = {}) {
  const lang = opts.lang || siteLang(data, site);
  const mode = opts.mode || modeFor(site, model);
  const report = opts.report || (() => {});
  const template = modelTemplate(data);
  const ctx = ctxFor(data, model, lang);
  const r = { lang, site };
  const files = await collectFiles(data, site, model, report);
  // the description names the files read last (Re-read files); the upload takes the folder as it is now
  const staleFiles = site === "forum" ? null : namesDiffer(model.files?.stlNames || [], files);
  const manifest = site === "forum" ? null : await manifestOf(files);
  // update: attach only what's new or changed since the site got it
  const update = mode === "update" && manifest ? await planUpdate(site, model, files, manifest, report) : null;
  if (update) applyPlan(files, update);
  const html = site === "forum" ? "" : nextHtml(model, template, ctx, r);
  const bbcode = site === "forum" ? nextBBCode(model, template, ctx, r) : "";
  const job = {
    site,
    lang,
    mode,
    modelId: model.id,
    modelTitle: model.title,
    editUrl: editUrl(site, model),
    profileUrl: site === "makerworld" ? profileEditUrl(model) : "",
    title: titleFor(model, template, ctx, r),
    summary: site === "printables" ? tr(model, "summary", lang) || "" : "",
    html,
    bbcode,
    text: site === "forum" ? bbcode : htmlToText(html),
    tags: site === "forum" ? [] : buildTags(model.game, { ...model.tags, site }),
    files,
    manifest,
    update,
    ...(staleFiles ? { staleFiles } : {}),
    createdAt: new Date().toISOString(),
  };
  await saveJob(site, job);
  await chrome.storage.local.set({ [`job:${site}`]: { modelId: model.id, title: job.title, mode, at: job.createdAt } });
  report("");
  return job;
}

/**
 * The model files in the folder now vs the names its texts were written from: { added, removed } or null.
 * @param {string[]} read @param {any} files collectFiles' result
 */
export function namesDiffer(read, files) {
  // the main model files only: those are the ones read (analyze's stlNames); extra sets are listed by folder
  const now = files.stl.map((f) => f.name);
  const added = now.filter((n) => !read.includes(n));
  const removed = read.filter((n) => !now.includes(n));
  return added.length || removed.length ? { added, removed } : null;
}

/** Where Publish / Update opens the site. */
export function openUrl(data, site, model, mode) {
  if (mode === "update") return editUrl(site, model);
  return data.settings.publishUrls[site] || SITES[site].newUrl;
}

/** For the model's Files tab: what an update to the site would do now, and the folder's manifest (for "Mark"). */
export async function previewUpdate(data, site, model) {
  const files = await collectFiles(data, site, model, () => {});
  const manifest = await manifestOf(files);
  return { plan: await planUpdate(site, model, files, manifest), manifest };
}
