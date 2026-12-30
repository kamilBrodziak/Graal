// @ts-check
// Looking at a model folder on disk: which subfolders hold photos / models, and what the files tell us.
import { mergeSupports } from "./supports.js";
import { listEntries, resolvePath } from "../../core/data/store.js";
import { read3mf, stlGeometry, mergeUsed } from "./threemf.js";
import { DENSITY, estimateProject, stlInstances } from "./estimate.js";
import { minBed, diagonalSquare, partCount, parsePart } from "../../core/text.js";
import { toWebp } from "../../core/image.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

export const IMAGE_RE = /\.(jpe?g|png|webp|gif)$/i;
export const MODEL_RE = /\.(stl|step|stp|obj)$/i;
/** Inside a photos folder: the edited copies of its photos (photo-edits.js). */
export const EDITED_DIR = "graal-edited";
/** Inside a model's folder: its 3MFs as they were before their presets were updated (features/presets). */
export const BACKUP_DIR = "graal-backup";
export const SELL_RE = /(^|[^a-z])sell([^a-z]|$)/i;

/** Classify subfolders and root files of a model folder. */
export async function scanFolder(folder) {
  const { dirs, files } = await listEntries(folder);
  const out = { dirs: [], threeMf: [], other: [] };
  for (const d of dirs) {
    if (d.name === EDITED_DIR || d.name === BACKUP_DIR) continue;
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

/** A model's files as reading them should see them: what Slice said only while Slicing is on (Settings › Features). */
export const readAs = (/** @type {any} */ files, /** @type {boolean} */ on) => (on ? files : { ...files, sliced: {} });

/** What says a file is the same as when it was read or sliced. @param {File} file */
export const sigOf = (file) => `${file.size}|${file.lastModified}`;

/**
 * What a slicer said about a 3MF (features/slicing: files.sliced), while the file is still the one it sliced.
 * @param {any} files the model's `files` @param {string} name @param {File} file
 */
export const slicedOf = (files, name, file) => {
  const rec = files?.sliced?.[name];
  return rec?.sig === sigOf(file) ? rec : null;
};

/**
 * The model's 3MFs no slicer has said the grams of since they changed. failed: with the ones it couldn't slice.
 * @param {FileSystemDirectoryHandle | null} dir @param {any} files @param {{ failed?: boolean }} [opts]
 */
export async function unslicedIn(dir, files, { failed = false } = {}) {
  const out = [];
  for (const f of await threeMfFiles(dir, files.threeMf)) {
    const file = await f.handle.getFile();
    const read = files.analysis;
    // saved with its grams already (an exported sliced file)
    if (read?.inFile?.includes(f.name) && read.sig?.[f.name] === sigOf(file)) continue;
    const rec = slicedOf(files, f.name, file);
    if (!rec || (failed && rec.errors)) out.push({ name: f.name, file, handle: f.handle });
  }
  return out;
}

/**
 * The grams of a project the slicer didn't say, by slot. plates: only these.
 * @param {any} info read3mf's @param {number | null} density @param {number[]} [plates]
 */
async function estimated(info, density, plates) {
  const of = (/** @type {number} */ slot) => {
    const i = slot - 1;
    const type = String(info.settings?.filament_type?.[i] || "PLA").toUpperCase();
    return density || parseFloat(info.settings?.filament_density?.[i]) || DENSITY[type] || DENSITY.PLA;
  };
  const all = await info.instances();
  return estimateProject(
    plates ? all.filter((/** @type {any} */ x) => plates.includes(x.plate)) : all,
    info.settings,
    of,
    breathe,
  );
}

/**
 * The grams of a project by slot, from what Slice found and an estimate of the rest. -> { slots, own: some of it is estimated }
 * @param {any} info @param {any} rec slicedOf's @param {number | null} density
 */
async function gramsOf(info, rec, density) {
  const known = new Map(Object.entries(rec?.grams || {}).map(([k, v]) => [Number(k), Number(v)]));
  if (known.size && !rec.missing) return { slots: known, own: false };
  const slots = await estimated(info, density, known.size ? rec.missing : undefined);
  if (rec?.total) {
    // PrusaSlicer on another's project: how much, not of which
    const sum = [...slots.values()].reduce((a, g) => a + g, 0);
    if (sum) for (const [k, g] of slots) slots.set(k, (g * rec.total) / sum);
    else slots.set(1, rec.total);
  }
  for (const [k, g] of known) slots.set(k, (slots.get(k) || 0) + g);
  return { slots, own: true };
}

/** The page answers clicks between two parts. */
const breathe = () => new Promise((/** @type {(v?: any) => void} */ r) => setTimeout(r, 0));

/**
 * The filaments of the model's 3MFs (threemf.js usedFilaments), each once.
 * @param {FileSystemDirectoryHandle} dir @param {string[]} names
 */
export async function usedIn(dir, names) {
  const out = [];
  for (const f of await threeMfFiles(dir, names)) out.push(...(await read3mf(await f.handle.getFile())).used);
  return mergeUsed(out);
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
    sig[f.name] = sigOf(file);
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

/** A part's name to compare an STL with a 3MF's object: "Setup--Cover.stl" and "Setup - Cover" are the same. @param {string} n */
export const norm = (n) =>
  n
    .toLowerCase()
    .replace(/\.(stl|step|stp|obj)$/i, "")
    .replace(/[\s_-]+/g, " ")
    .trim();

/**
 * Read the main STL folder + 3MF(s): bed size, parts, plates, settings, consistency warnings.
 * onProgress(text)
 */
/**
 * @param {FileSystemDirectoryHandle} dir @param {any} files @param {(text: string) => void} [onProgress]
 * @param {number | null} [density] of the filament it's printed with, for the estimate (null: the 3MF's own)
 */
export async function analyze(dir, files, onProgress = () => {}, density = null) {
  const res = {
    stlNames: [],
    footprints: {},
    bed: null,
    diagonal: null,
    parts: 0,
    plates: 0,
    printSettings: "",
    printer: "",
    // exact: every 3MF's from a slicer (in the file, or Slice: files.sliced); else with an estimate (estimate.js)
    filamentGrams: null,
    filamentEstimate: null,
    // the density the estimate is for (null: its material's usual one)
    density,
    /** @type {import("../filaments/filaments.js").Used[]} */
    used: [],
    // the 3MFs that say their grams themselves
    /** @type {string[]} */
    inFile: [],
    warnings: [],
    // what prints with supports (supports.js; null: no 3MF says)
    /** @type {import("./supports.js").Supports | null} */
    supports: null,
    thumbnail: null,
  };
  const stls = await stlFiles(dir, files.stlDir);
  res.stlNames = stls.map((f) => f.name);
  let i = 0;
  // all printed parts (copies counted, optional ones not): for the filament estimate without a 3MF
  /** @type {{ mesh: import("./project-mesh.js").Mesh, count: number }[]} */
  const meshes = [];
  for (const f of stls) {
    onProgress(format(labels.measuring, { name: f.name, n: ++i, total: stls.length }));
    if (!/\.stl$/i.test(f.name)) continue;
    try {
      const g = await stlGeometry(await f.handle.getFile());
      if (g) {
        res.footprints[f.name] = [g.size[0], g.size[1]];
        const p = parsePart(f.name);
        const count = p.optional ? 0 : p.asNeeded ? 1 : p.count;
        if (count && g.volume > 0) meshes.push({ mesh: g.mesh, count });
      }
    } catch (e) {
      res.warnings.push(format(labels.couldntRead, { name: f.name, error: e.message }));
    }
  }
  res.parts = partCount(res.stlNames);

  const tmfs = await threeMfFiles(dir, files.threeMf);
  if ((files.threeMf || []).length && !tmfs.length) res.warnings.push(labels.no3mf);
  let [grams, exact] = [0, true];
  for (const [idx, f] of tmfs.entries()) {
    onProgress(format(labels.reading, { name: f.name }));
    try {
      const file = await f.handle.getFile();
      const info = await read3mf(file);
      res.supports = mergeSupports([res.supports, info.supports]);
      if (idx === 0) {
        res.plates = info.plates;
        res.printSettings = info.settingsText;
        res.printer = info.printer;
        res.printerBed = info.bedSize || null;
        res.settings = info.settings;
        res.density = density || (info.used.find((u) => !u.painted) || info.used[0])?.density || null;
        res.thumbnail = info.thumbnail;
      }
      // a sliced 3MF knows the weight; several 3MFs (the insert split in projects) add up
      if (info.filamentGrams) {
        res.inFile.push(f.name);
        grams += info.filamentGrams;
        res.used = mergeUsed([...res.used, ...info.used]);
      } else {
        const rec = slicedOf(files, f.name, file);
        if (!rec?.grams || rec.missing) onProgress(format(labels.estimating, { name: f.name }));
        const { slots, own } = await gramsOf(info, rec, density);
        for (const g of slots.values()) grams += g;
        if (own) exact = false;
        res.used = mergeUsed([...res.used, ...info.usedWith(slots, own)]);
      }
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
  if (!grams && meshes.length) {
    exact = false;
    const type = String(res.settings?.filament_type?.[0] || "PLA").toUpperCase();
    const all = await estimateProject(
      stlInstances(meshes),
      res.settings,
      () => res.density || DENSITY[type] || DENSITY.PLA,
      breathe,
    );
    for (const g of all.values()) grams += g;
  }
  if (grams) res[exact ? "filamentGrams" : "filamentEstimate"] = Math.max(1, Math.round(grams));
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
