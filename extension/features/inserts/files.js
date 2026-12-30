// An insert's own folder in the inserts folder (Settings › Folders): `<game>/<title>/`, its photos in photos/, its model
// files (3MF, STL…) beside them. Photos are downloaded from the site or the shop (they need no login). Model files:
// MakerWorld's 3MF downloads with your MakerWorld login in this browser; Printables only lets its own page download
// (a check only its page passes), so files you downloaded there are added from disk – a ZIP is unpacked. Analyze reads
// them like a model's (features/models/files.js): the filament of a sliced 3MF, else an estimate from the meshes.
import { fetchTimeout } from "../../core/net.js";
import { permissionOf, resolvePath, listEntries } from "../../core/data/store.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { analyze, IMAGE_RE, MODEL_RE } from "../models/files.js";
import { readZip } from "../../core/zip.js";
import { smallerPhoto } from "../../core/image.js";
import { folderFor, fileNameOf } from "./insert.js";

const labels = await moduleLabels(import.meta.url);

/** The files Analyze and the list read: models and sliced projects. */
const FILE_RE = /\.(3mf|stl|step|stp|obj|gcode)$/i;
const MW_API = "https://makerworld.com/api/v1";

/**
 * The insert's folder (made when `create`). Throws "NoFolder" without an inserts folder, "NeedsPermission" when
 * Chrome wants a click to allow access (call again from a click with ask).
 * @param {FileSystemDirectoryHandle | null} root @param {any} ins
 */
export async function insertDir(root, ins, { create = false, ask = false } = {}) {
  if (!root) throw Object.assign(new Error(labels.noFolder), { name: "NoFolder" });
  if ((await permissionOf(root, ask)) !== "granted")
    throw Object.assign(new Error(format(labels.needsOk, { folder: root.name })), { name: "NeedsPermission" });
  if (!ins.folder) ins.folder = folderFor(ins);
  if (!create) return resolvePath(root, ins.folder).catch(() => null);
  let d = root;
  for (const seg of ins.folder.split("/").filter(Boolean)) d = await d.getDirectoryHandle(seg, { create: true });
  return d;
}

/** @param {FileSystemDirectoryHandle} dir @param {string} name @param {Blob} blob */
async function write(dir, name, blob) {
  const h = await dir.getFileHandle(name, { create: true });
  const w = await h.createWritable();
  await w.write(blob);
  await w.close();
}

/**
 * Downloads the photos not saved yet into photos/ (named in their order: 01-…), kept as smaller WebP files where that
 * saves space (core/image.js). -> how many were saved; the ones that failed are left for next time. `report(text)` says how far it got.
 * @param {FileSystemDirectoryHandle} dir @param {any} ins @param {(text: string) => void} [report]
 */
export async function savePhotos(dir, ins, report = () => {}) {
  const photos = await dir.getDirectoryHandle("photos", { create: true });
  ins.saved ||= { images: [], files: [] };
  const done = new Set((ins.saved.images || []).map((s) => s.url));
  let n = 0;
  for (const [i, url] of (ins.images || []).entries()) {
    if (done.has(url)) continue;
    report(format(labels.photo, { n: i + 1, total: ins.images.length }));
    try {
      const res = await fetchTimeout(url, { credentials: "omit" });
      if (!res.ok) continue;
      const original = await res.blob();
      const blob = await smallerPhoto(original);
      let name = fileNameOf(url, i + 1, "photo.jpg");
      if (blob !== original) name = `${name.replace(IMAGE_RE, "")}.webp`;
      else if (!IMAGE_RE.test(name)) name += `.${(blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg")}`;
      await write(photos, name, blob);
      ins.saved.images.push({ url, file: `photos/${name}` });
      n++;
    } catch (e) {
      console.error("Graal: an insert's photo", url, e);
    }
  }
  report("");
  return n;
}

/**
 * MakerWorld: the picked print profile's 3MF, with your MakerWorld login in this browser. Throws "NeedsLogin" when
 * MakerWorld wants you logged in (or refuses: its download limits).
 * @param {FileSystemDirectoryHandle} dir @param {any} ins @param {(text: string) => void} [report]
 */
export async function downloadMakerworld(dir, ins, report = () => {}) {
  const profile = ins.profileId || ins.profiles?.[0]?.id;
  if (!profile) throw new Error(labels.noProfile);
  report(labels.asking);
  const res = await fetchTimeout(
    `${MW_API}/design-service/instance/${encodeURIComponent(profile)}/f3mf?type=download`,
    {
      credentials: "include",
    },
  );
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.url) throw Object.assign(new Error(j.error || labels.needsLogin), { name: "NeedsLogin" });
  report(labels.downloading);
  const file = await fetchTimeout(j.url, { credentials: "omit" }, 5 * 60 * 1000);
  if (!file.ok) throw new Error(format(labels.httpError, { status: file.status }));
  const p = (ins.profiles || []).find((x) => x.id === profile);
  const got = fileNameOf(j.name ? `https://x/${encodeURIComponent(j.name)}` : j.url, 0, `${ins.siteId}-${profile}.3mf`);
  const name = /\.3mf$/i.test(got) ? got : `${got}.3mf`;
  await write(dir, name, await file.blob());
  ins.saved ||= { images: [], files: [] };
  ins.saved.files = [...new Set([...(ins.saved.files || []), name])];
  ins.savedProfile = p?.id || profile;
  report("");
  return name;
}

/**
 * Files you downloaded yourself, copied into the insert's folder; a ZIP is unpacked (its model files and photos).
 * -> the names added
 * @param {FileSystemDirectoryHandle} dir @param {any} ins @param {File[]} files
 */
export async function addFiles(dir, ins, files) {
  const added = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      const entries = await readZip(new Uint8Array(await f.arrayBuffer()));
      for (const [path, bytes] of entries) {
        const name = path.split("/").pop() || "";
        if (FILE_RE.test(name)) {
          await write(dir, name, new Blob([bytes]));
          added.push(name);
        }
      }
      continue;
    }
    if (IMAGE_RE.test(f.name)) {
      const photo = await smallerPhoto(f);
      const name = photo === f ? f.name : `${f.name.replace(IMAGE_RE, "")}.webp`;
      await write(await dir.getDirectoryHandle("photos", { create: true }), name, photo);
      continue;
    }
    await write(dir, f.name, f);
    added.push(f.name);
  }
  ins.saved ||= { images: [], files: [] };
  ins.saved.files = [...new Set([...(ins.saved.files || []), ...added])];
  return added;
}

/** The model files in the insert's folder now (names). @param {FileSystemDirectoryHandle | null} dir */
export async function filesIn(dir) {
  if (!dir) return [];
  const { files } = await listEntries(dir);
  return files.map((f) => f.name).filter((n) => FILE_RE.test(n));
}

/**
 * Reads the insert's files like a model's: a sliced 3MF's filament, else an estimate from the STLs.
 * -> { grams, estimated, plates, parts, warnings }
 * @param {FileSystemDirectoryHandle} dir @param {(text: string) => void} [report]
 * @param {number | null} [density] of the filament it's printed with
 */
export async function analyzeFiles(dir, report = () => {}, density = null) {
  const names = await filesIn(dir);
  // "/": the insert's folder itself holds its STLs (models/files.js reads them from a subfolder path)
  const res = await analyze(
    dir,
    { stlDir: names.some((n) => MODEL_RE.test(n)) ? "/" : "", threeMf: names.filter((n) => /\.3mf$/i.test(n)) },
    report,
    density,
  );
  const grams = res.filamentGrams || res.filamentEstimate || null;
  return {
    grams: grams ? Math.round(grams) : null,
    estimated: !res.filamentGrams && !!res.filamentEstimate,
    plates: res.plates || null,
    parts: res.parts || null,
    warnings: res.warnings || [],
  };
}
