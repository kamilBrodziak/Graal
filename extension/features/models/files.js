// @ts-check
// Looking at a model folder on disk: which subfolders hold photos / models, and what the files tell us.
import { listEntries, resolvePath } from "../../core/data/store.js";
import { read3mf, stlGeometry, estimateGrams } from "./threemf.js";
import { minBed, diagonalSquare, partCount, parsePart } from "../../core/text.js";
import { toWebp } from "../../core/image.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

export const IMAGE_RE = /\.(jpe?g|png|webp|gif)$/i;
export const MODEL_RE = /\.(stl|step|stp|obj)$/i;
/** Inside a photos folder: the edited copies of its photos (photo-edits.js). */
export const EDITED_DIR = "graal-edited";
export const SELL_RE = /(^|[^a-z])sell([^a-z]|$)/i;

/** Classify subfolders and root files of a model folder. */
export async function scanFolder(folder) {
  const { dirs, files } = await listEntries(folder);
  const out = { dirs: [], threeMf: [], other: [] };
  for (const d of dirs) {
    if (d.name === EDITED_DIR) continue;
    const { files: inner } = await listEntries(d.handle);
    const images = inner.filter((f) => IMAGE_RE.test(f.name)).length;
    const models = inner.filter((f) => MODEL_RE.test(f.name)).length;
    out.dirs.push({ name: d.name, images, models, sell: SELL_RE.test(d.name) });
  }
  for (const f of files) {
    if (/\.3mf$/i.test(f.name)) out.threeMf.push({ name: f.name, sell: SELL_RE.test(f.name) });
    else out.other.push(f.name);
  }
  return out;
}

/** Best guesses for the main file set. */
export function suggestMain(scan) {
  const usable = scan.dirs.filter((d) => !d.sell);
  const pick = (re, key) =>
    usable.find((d) => re.test(d.name) && d[key]) || usable.filter((d) => d[key]).sort((a, b) => b[key] - a[key])[0];
  const photos = pick(/^(photos?|phoyos|pictures?|images?)$/i, "images");
  const stl = pick(/^(stl|stls|stil|models?)$/i, "models");
  const threeMf = scan.threeMf.filter((f) => !f.sell);
  // prefer the 3MF named after the folder / without version suffix
  return {
    photosDir: photos?.name || "",
    stlDir: stl?.name || "",
    threeMf: threeMf.length ? [threeMf.sort((a, b) => a.name.length - b.name.length)[0].name] : [],
  };
}

// `dir` is the model's folder handle (see modelDir in ui/state.js).
async function filesIn(dir, path, re) {
  if (!dir) return [];
  try {
    const d = path ? await resolvePath(dir, path) : dir;
    const { files } = await listEntries(d);
    return files.filter((f) => re.test(f.name));
  } catch {
    return [];
  }
}

/** The folder's photos; one with an edited copy (`edits`: photo-edits.js) comes as that copy, under its own name. */
export async function photoFiles(dir, photosDir, edits = {}) {
  if (!photosDir) return [];
  const files = await filesIn(dir, photosDir, IMAGE_RE);
  return files.length ? withEdits(await resolvePath(dir, photosDir), files, edits) : files;
}

/** The photos in a folder itself, in their names' order, the edited ones as their copies (an offer's folder: photos only). */
export async function photosIn(dir, edits = {}) {
  const files = (await listEntries(dir)).files
    .filter((f) => IMAGE_RE.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return withEdits(dir, files, edits);
}

/**
 * The photos of `dir` ({ name, handle }) with their edited copies in place: { name (the photo's own), handle (the
 * copy's), original (its own handle), edit }. A copy that's gone: the photo as it is.
 */
export async function withEdits(dir, files, edits = {}) {
  if (!files.some((f) => edits?.[f.name])) return files;
  const copies = await dir.getDirectoryHandle(EDITED_DIR).catch(() => null);
  if (!copies) return files;
  const out = [];
  for (const f of files) {
    const rec = edits[f.name];
    const handle = rec && (await copies.getFileHandle(rec.file).catch(() => null));
    out.push(handle ? { ...f, handle, original: f.handle, edit: rec.edit } : f);
  }
  return out;
}

export async function stlFiles(dir, stlDir) {
  return stlDir ? filesIn(dir, stlDir, MODEL_RE) : [];
}

export async function threeMfFiles(dir, names) {
  if (!(names || []).length) return [];
  const all = await filesIn(dir, "", /\.3mf$/i);
  return all.filter((f) => names.includes(f.name));
}

/**
 * What the model's STL / 3MF files are now: { name: "size|modified" }. Kept with the analysis (files.analysis.sig)
 * to notice files added, changed or removed since they were read. Only reads the files' details, not their content.
 * @param {FileSystemDirectoryHandle | null} dir @param {any} files the model's `files`
 */
export async function filesSignature(dir, files) {
  /** @type {Record<string, string>} */
  const sig = {};
  for (const f of [...(await stlFiles(dir, files.stlDir)), ...(await threeMfFiles(dir, files.threeMf))]) {
    const file = await f.handle.getFile();
    sig[f.name] = `${file.size}|${file.lastModified}`;
  }
  return sig;
}

/**
 * Files added / removed / changed between two signatures. `before` null (read before signatures were kept): by
 * the STL names read then (`names`) only. -> { added, removed, changed, any }
 * @param {Record<string, string> | null} before @param {Record<string, string>} now @param {string[]} [names]
 */
export function filesChanges(before, now, names = []) {
  const nowNames = Object.keys(now);
  if (!before) {
    const stl = nowNames.filter((n) => !/\.3mf$/i.test(n));
    const added = stl.filter((n) => !names.includes(n));
    const removed = names.filter((n) => !stl.includes(n));
    return { added, removed, changed: [], any: !!(added.length || removed.length) };
  }
  const added = nowNames.filter((n) => !(n in before));
  const removed = Object.keys(before).filter((n) => !(n in now));
  const changed = nowNames.filter((n) => n in before && before[n] !== now[n]);
  return { added, removed, changed, any: !!(added.length || removed.length || changed.length) };
}

/** Photos in the model's chosen order (new photos appended, excluded ones flagged). */
export function orderPhotos(files, order = [], excluded = []) {
  const byName = new Map(files.map((f) => [f.name, f]));
  const ordered = order.filter((n) => byName.has(n)).map((n) => byName.get(n));
  for (const f of files) if (!order.includes(f.name)) ordered.push(f);
  return ordered.map((f) => ({ ...f, excluded: excluded.includes(f.name) }));
}

const norm = (n) =>
  n
    .toLowerCase()
    .replace(/\.(stl|step|stp|obj)$/i, "")
    .trim();

/**
 * Read the main STL folder + 3MF(s): bed size, parts, plates, settings, consistency warnings.
 * onProgress(text)
 */
/** @param {FileSystemDirectoryHandle} dir @param {any} files @param {(text: string) => void} [onProgress] */
export async function analyze(dir, files, onProgress = () => {}) {
  const res = {
    stlNames: [],
    footprints: {},
    bed: null,
    diagonal: null,
    parts: 0,
    plates: 0,
    printSettings: "",
    printer: "",
    // exact: summed from the sliced 3MFs; else an estimate from the meshes (threemf.js estimateGrams)
    filamentGrams: null,
    filamentEstimate: null,
    warnings: [],
    thumbnail: null,
  };
  const stls = await stlFiles(dir, files.stlDir);
  res.stlNames = stls.map((f) => f.name);
  let i = 0;
  // all printed parts (copies counted, optional ones not): for the filament estimate
  const geo = { volume: 0, area: 0 };
  for (const f of stls) {
    onProgress(format(labels.measuring, { name: f.name, n: ++i, total: stls.length }));
    if (!/\.stl$/i.test(f.name)) continue;
    try {
      const g = await stlGeometry(await f.handle.getFile());
      if (g) {
        res.footprints[f.name] = [g.size[0], g.size[1]];
        const p = parsePart(f.name);
        const copies = p.optional ? 0 : p.asNeeded ? 1 : p.count;
        geo.volume += g.volume * copies;
        geo.area += g.area * copies;
      }
    } catch (e) {
      res.warnings.push(format(labels.couldntRead, { name: f.name, error: e.message }));
    }
  }
  res.parts = partCount(res.stlNames);

  const tmfs = await threeMfFiles(dir, files.threeMf);
  if ((files.threeMf || []).length && !tmfs.length) res.warnings.push(labels.no3mf);
  for (const [idx, f] of tmfs.entries()) {
    onProgress(format(labels.reading, { name: f.name }));
    try {
      const info = await read3mf(await f.handle.getFile());
      if (idx === 0) {
        res.plates = info.plates;
        res.printSettings = info.settingsText;
        res.printer = info.printer;
        res.printerBed = info.bedSize || null;
        res.settings = info.settings;
        res.thumbnail = info.thumbnail;
      }
      // a sliced 3MF knows the weight; several 3MFs (the insert split in projects) add up
      if (info.filamentGrams) res.filamentGrams = (res.filamentGrams || 0) + info.filamentGrams;
      // consistency between STL folder and 3MF objects
      if (stls.length && info.objects.length) {
        const inStl = new Set(res.stlNames.map(norm));
        const in3mf = new Set(info.objects.map(norm));
        const missing = [...inStl].filter((n) => !in3mf.has(n));
        const extra = [...in3mf].filter((n) => !inStl.has(n));
        if (missing.length) res.warnings.push(format(labels.notIn3mf, { name: f.name, list: missing.join(", ") }));
        if (extra.length) res.warnings.push(format(labels.noStl, { name: f.name, list: extra.join(", ") }));
      }
      // plate footprints fill in parts we couldn't measure, and win when the part is rotated on
      // the plate to fit (its longest side on the plate is clearly shorter than the STL's)
      for (const [name, fp] of Object.entries(info.footprints)) {
        const k = res.stlNames.find((n) => norm(n) === norm(name));
        if (!k) continue;
        const stl = res.footprints[k];
        if (!stl) res.footprints[k] = fp;
        else if (Math.max(...fp) < Math.max(...stl) - 5) {
          res.footprints[k] = fp;
          (res.rotated = res.rotated || []).push(k);
        }
      }
    } catch (e) {
      res.warnings.push(format(labels.couldntRead, { name: f.name, error: e.message }));
    }
  }
  if (!res.filamentGrams && geo.volume > 0) res.filamentEstimate = estimateGrams(geo, res.settings) || null;
  delete res.settings;
  const fps = Object.values(res.footprints);
  res.bed = minBed(fps);
  if (res.bed && res.printerBed && res.bed[0] > Math.max(...res.printerBed)) {
    res.warnings.push(format(labels.rotated, { len: res.bed[0], bed: res.printerBed.join(" × ") }));
  }
  res.diagonal = fps.length ? diagonalSquare(fps) : null;
  if (res.bed) {
    const big = Object.entries(res.footprints).sort((a, b) => Math.max(...b[1]) - Math.max(...a[1]))[0];
    res.biggest = big ? big[0] : "";
  }
  onProgress("");
  return res;
}

/** A small WebP for tiles / thumbnails (480 px: twice a tile's width, for sharp screens). */
export const thumbnailOf = (blob, width = 480) => toWebp(blob, { width, quality: 0.75 });
