// @ts-check
// Looking at a model folder on disk: which subfolders hold photos / models, and what the files tell us.
import { listEntries, resolvePath } from "../../core/data/store.js";
import { read3mf, stlGeometry, estimateGrams } from "./threemf.js";
import { minBed, diagonalSquare, partCount, parsePart } from "../../core/text.js";

export const IMAGE_RE = /\.(jpe?g|png|webp|gif)$/i;
export const MODEL_RE = /\.(stl|step|stp|obj)$/i;
export const SELL_RE = /(^|[^a-z])sell([^a-z]|$)/i;

/** Classify subfolders and root files of a model folder. */
export async function scanFolder(folder) {
  const { dirs, files } = await listEntries(folder);
  const out = { dirs: [], threeMf: [], other: [] };
  for (const d of dirs) {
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

export async function photoFiles(dir, photosDir) {
  return photosDir ? filesIn(dir, photosDir, IMAGE_RE) : [];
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
    onProgress(`Measuring ${f.name} (${++i}/${stls.length})`);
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
      res.warnings.push(`Couldn't read ${f.name}: ${e.message}`);
    }
  }
  res.parts = partCount(res.stlNames);

  const tmfs = await threeMfFiles(dir, files.threeMf);
  if ((files.threeMf || []).length && !tmfs.length)
    res.warnings.push("The selected 3MF file wasn't found in the folder.");
  for (const [idx, f] of tmfs.entries()) {
    onProgress(`Reading ${f.name}`);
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
        if (missing.length) res.warnings.push(`${f.name}: STL files not in the 3MF: ${missing.join(", ")}`);
        if (extra.length) res.warnings.push(`${f.name}: 3MF objects without a matching STL: ${extra.join(", ")}`);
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
      res.warnings.push(`Couldn't read ${f.name}: ${e.message}`);
    }
  }
  if (!res.filamentGrams && geo.volume > 0) res.filamentEstimate = estimateGrams(geo, res.settings) || null;
  delete res.settings;
  const fps = Object.values(res.footprints);
  res.bed = minBed(fps);
  if (res.bed && res.printerBed && res.bed[0] > Math.max(...res.printerBed)) {
    res.warnings.push(
      `The biggest part is ${res.bed[0]} mm long, more than the ${res.printerBed.join(" × ")} mm printer bed in the 3MF, so it's printed rotated. ` +
        "The minimum bed below assumes it lies straight – enter the real size by hand, or slice that plate once and re-read so the 3MF holds plate data.",
    );
  }
  res.diagonal = fps.length ? diagonalSquare(fps) : null;
  if (res.bed) {
    const big = Object.entries(res.footprints).sort((a, b) => Math.max(...b[1]) - Math.max(...a[1]))[0];
    res.biggest = big ? big[0] : "";
  }
  onProgress("");
  return res;
}

/** Downscaled JPEG for tiles / thumbnails. */
export async function thumbnailOf(blob, width = 480) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, width / bmp.width);
  const c = new OffscreenCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.convertToBlob({ type: "image/jpeg", quality: 0.82 });
}
