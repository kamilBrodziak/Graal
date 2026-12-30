// Updating your models' 3MFs with your slicers' presets as they are now. Chrome doesn't let an extension open the folder
// slicers keep them in, so slicing's script copies the preset files into the Graal folder for a moment (withScript);
// they're read into memory, and what's different in each 3MF is worked out here (library.js, project.js) and shown first
// (<g-preset-dialog>). Then: a copy of each 3MF in its folder's graal-backup/ (Settings › Materials), the settings
// inside it written, read again and checked, and the ones that changed sliced. What the last update did stays in
// presets.json, with the way back. `pr` is what the components share.
import { reactive } from "../../core/vendor/reactivity.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { listEntries, permissionOf } from "../../core/data/store.js";
import { toast } from "../../core/ui/dom.js";
import { state, modelDir } from "../../app/state.js";
import { rs } from "../../app/reactive-state.js";
import { persist } from "../settings/settings-data.js";
import { read3mf } from "../models/threemf.js";
import { openZip, replaceIn } from "../models/zip.js";
import { BACKUP_DIR, sigOf, slicedOf, threeMfFiles } from "../models/files.js";
import { apply, held, readText, sign, sl, slice, withScript } from "../slicing/slicing.js";
import { FOLDER, KINDS, iniPresets, jsonPresets, pickable } from "./library.js";
import {
  changesOf,
  iniChanges,
  iniWith,
  isFor,
  madeForEachOther,
  printerClash,
  readIni,
  untold,
  usedIni,
  usedPresets,
  withChanges,
} from "./project.js";

const labels = await moduleLabels(import.meta.url);

/** Where a project's settings are in its 3MF. */
const JSON_PART = "Metadata/project_settings.config";
const INI_PART = "Metadata/Slic3r_PE.config";
/** The slicers' preset folders, as the script copies them. */
const FROM = { bambu: "BambuStudio", orca: "OrcaSlicer" };

/**
 * read: when the presets were (""); names: what there is to pick, by family and kind [{ name, own, as (a printer: the
 * slicer's own one it's made from), for (print settings, filaments: what
 * they're made for, by its place in the family's lists) }]; used: the presets your 3MFs name [{ id, family, kind, name, count, found, printers (a filament: of the 3MFs with it) }]; rows: the
 * 3MFs something changes in (Row below), null: no preview open; same: how many are as their presets already; last: the
 * last update { at, sliced, rows }; showLast: its summary is open; busy: working out the changes
 */
export const pr = reactive({
  read: "",
  names: {},
  used: [],
  rows: null,
  same: 0,
  last: null,
  showLast: false,
  busy: false,
});

let kept = null; // presets.json as read

const file = () => state.store.file("presets.json");

/** What presets.json says, once. */
export async function loadKept() {
  if (kept) return;
  kept = (await file().read()) || {};
  Object.assign(pr, { read: kept.read || "", names: kept.names || {}, used: kept.used || [], last: kept.last || null });
}

async function keep() {
  kept = JSON.parse(JSON.stringify({ read: pr.read, names: pr.names, used: pr.used, last: pr.last }));
  await file().save(kept);
}

/* ---------- the presets ---------- */

/** By family: { names(kind) -> { own, system }, preset(kind, name) }; empty until they're read. */
const libraries = new Map();

/** The files under a folder: [{ path: [folders], name, file }]. */
async function filesUnder(dir, path = []) {
  const { dirs, files } = await listEntries(dir);
  const inner = await Promise.all(dirs.map((d) => filesUnder(d.handle, [...path, d.name])));
  const own = await Promise.all(files.map(async (f) => ({ path, name: f.name, file: await f.handle.getFile() })));
  return [...own, ...inner.flat()];
}

const folderIn = (dir, name) => dir.getDirectoryHandle(name).catch(() => null);

/** Bambu Studio's or OrcaSlicer's: <user | system>/<account or maker>/<machine | process | filament>/…/<name>.json */
async function readJsonLibrary(dir) {
  const own = new Map();
  const system = new Map();
  for (const f of await filesUnder(dir)) {
    const [whose, , folder] = f.path;
    const kind = KINDS.find((k) => FOLDER[k] === folder);
    if (!kind || !f.name.endsWith(".json")) continue;
    const id = `${kind}/${f.name.slice(0, -5)}`;
    const to = whose === "user" ? own : system;
    // the same preset in two accounts: the one changed last
    if ((to.get(id)?.at || 0) < f.file.lastModified) to.set(id, { at: f.file.lastModified, text: await f.file.text() });
  }
  if (!own.size && !system.size) return null;
  const named = (map, kind) =>
    [...map.keys()].filter((k) => k.startsWith(`${kind}/`)).map((k) => k.slice(kind.length + 1));
  return {
    names: (kind) => ({ own: named(own, kind), system: named(system, kind).filter(pickable) }),
    preset: jsonPresets(async (kind, name) => {
      const f = own.get(`${kind}/${name}`) || system.get(`${kind}/${name}`);
      return f ? { text: f.text, own: own.has(`${kind}/${name}`) } : null;
    }),
  };
}

async function readPrusaLibrary(dir) {
  const yours = [];
  const bundles = [];
  for (const f of await filesUnder(dir)) {
    const text = await f.file.text();
    if (f.path[0] === "vendor") bundles.push(text);
    else yours.push({ kind: f.path[0], name: f.name.replace(/\.ini$/i, ""), text });
  }
  return yours.length || bundles.length ? iniPresets(yours, bundles) : null;
}

/** Whose presets a 3MF saved by this slicer gets: the slicer you prefer, else its own, else the other one's. */
function familyOf(savedBy) {
  if (savedBy === "prusa") return "prusa";
  const order = [state.settings.slicer, savedBy, "bambu", "orca"];
  return order.find((f) => f in FROM && libraries.has(f)) || savedBy || "bambu";
}

/** What there is to pick, yours first (pr.names): kept, so Settings has it without reading the presets again. */
async function allNames() {
  const out = {};
  const list = (v) => (v ? [].concat(v) : []);
  for (const [family, lib] of libraries) {
    const lists = new Map(); // (thousands of filaments, a few hundred lists)
    out[family] = {};
    for (const kind of KINDS) {
      const names = lib.names(kind);
      const all = [
        ...names.own.sort((a, b) => a.localeCompare(b)).map((name) => ({ name, own: true })),
        ...names.system.sort((a, b) => a.localeCompare(b)).map((name) => ({ name, own: false })),
      ];
      for (const x of all) {
        const preset = await lib.preset(kind, x.name);
        if (kind === "printer") x.as = preset?.system || "";
        else {
          const printers = list(preset?.values.compatible_printers);
          const key = printers.join("|");
          if (!lists.has(key)) lists.set(key, { at: lists.size, printers });
          x.for = lists.get(key).at;
        }
      }
      out[family][kind] = all;
    }
    out[family].lists = [...lists.values()].map((x) => x.printers);
  }
  return out;
}

/** Whether a preset to pick is for one of these printers (names, theirs or the slicer's own ones they're made from). */
export const offeredFor = (family, x, printers) => isFor(pr.names[family]?.lists?.[x.for], printers);

/** The printer picked for all your 3MFs, and the slicer's own one it's made from; []: none picked. */
export function pickedPrinter(family) {
  const name = rs.settings.presetAll?.[`${family}/printer`];
  return name ? [name, pr.names[family]?.printer.find((p) => p.name === name)?.as].filter(Boolean) : [];
}

/* ---------- your 3MFs ---------- */

/** The 3MFs last looked at: [{ id, title, name, handle, dir, sig, savedBy, family, version, text, p, used }] (not reactive: they're big). */
let projects = [];

async function readProjects(models) {
  const out = [];
  for (const m of models) {
    if (!m.files?.folder || !m.files.threeMf?.length) continue;
    const dir = await modelDir(m.files, true).catch(() => null);
    for (const f of dir ? await threeMfFiles(dir, m.files.threeMf) : []) {
      const it = { id: m.id, title: m.title || m.id, name: f.name, handle: f.handle, dir };
      const read = await readProject(f.handle).catch((err) => (console.error("Graal: presets", f.name, err), null));
      if (read) out.push({ ...it, ...read });
    }
  }
  return out;
}

/** A 3MF's project settings; null when it has none (not a slicer's project). */
async function readProject(handle) {
  const blob = await handle.getFile();
  const { savedBy } = await read3mf(blob);
  const zip = await openZip(blob);
  const prusa = savedBy === "prusa";
  const text = await zip.text(prusa ? INI_PART : JSON_PART);
  if (!text) return null;
  const p = prusa ? readIni(text) : JSON.parse(text);
  return {
    sig: sigOf(blob),
    savedBy,
    version: prusa ? "" : String(p.version || ""),
    text,
    p,
    used: prusa ? usedIni(p) : usedPresets(p),
  };
}

/**
 * The settings Bambu Studio writes now: the ones in the 3MF of its newest version among yours that has the most (another
 * tool's may leave some out).
 */
function newestSettings(list) {
  const of = list.filter((x) => x.savedBy === "bambu").map((x) => ({ version: x.version, keys: Object.keys(x.p) }));
  const [first] = of.sort(
    (a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }) || b.keys.length - a.keys.length,
  );
  return new Set(first?.keys);
}

export const presetId = (family, kind, name) => `${family}/${kind}/${name}`;

async function countUsed() {
  const used = new Map();
  for (const { family, used: u, p } of projects) {
    const printers = [u.printer, [].concat(p.inherits_group || []).at(-1)].filter(Boolean);
    const names = [["printer", u.printer], ["process", u.process], ...new Set(u.filaments)].map((x) =>
      Array.isArray(x) ? x : ["filament", x],
    );
    for (const [kind, name] of names) {
      if (!name) continue;
      const id = presetId(family, kind, name);
      if (!used.has(id))
        used.set(id, { id, family, kind, name, count: 0, found: !!(await libraries.get(family)?.preset(kind, name)) });
      const it = used.get(id);
      it.count++;
      if (kind === "filament") it.printers = [...new Set([...(it.printers || []), ...printers])];
    }
  }
  const at = (x) => KINDS.indexOf(x.kind);
  pr.used = [...used.values()].sort((a, b) => at(a) - at(b) || b.count - a.count || a.name.localeCompare(b.name));
}

/* ---------- what changes ---------- */

/** The presets for a project, the names it will have, and why it keeps its own printer or print settings (clash). */
async function chosenFor(x) {
  const lib = libraries.get(x.family);
  const { presetAll, presetMap } = state.settings;
  const names = {
    printer: presetAll?.[`${x.family}/printer`] || x.used.printer,
    process: presetAll?.[`${x.family}/process`] || x.used.process,
    filaments: x.used.filaments.map((n) => presetMap?.[presetId(x.family, "filament", n)] || n),
  };
  const of = async (kind, name) => (name && lib && (await lib.preset(kind, name))) || null;
  const chosen = {
    printer: await of("printer", names.printer),
    process: await of("process", names.process),
    filaments: await Promise.all(names.filaments.map((n) => of("filament", n))),
  };
  if (x.family === "prusa") return { names, chosen, clash: "" };
  const keep = async (kind) => {
    names[kind] = x.used[kind];
    chosen[kind] = await of(kind, names[kind]);
  };
  const other = (kind) => chosen[kind] && names[kind] !== x.used[kind];
  let clash = other("printer") ? printerClash(x.p, chosen.printer) : "";
  if (clash) await keep("printer");
  if ((other("printer") || other("process")) && !madeForEachOther(x.p, names.printer, chosen)) {
    clash ||= "process";
    await keep("printer");
    await keep("process");
  }
  return { names, chosen, clash };
}

/**
 * Works out the changes with the presets read and picked. A row: { key, id, title, name, on (to be updated), changes:
 * [{ id, kind, slot, key, from, to, added, on }], renamed: [{ kind, from, to }], clash, left }.
 */
export async function preview() {
  pr.busy = true;
  try {
    const newest = newestSettings(projects);
    const before = new Map((pr.rows || []).map((r) => [r.key, r]));
    const rows = [];
    let same = 0;
    for (const x of projects) {
      const { names, chosen, clash } = await chosenFor(x);
      const prusa = x.family === "prusa";
      const add = x.savedBy === "bambu" && x.family === "bambu" ? newest : new Set();
      const changes = prusa ? iniChanges(x.p, chosen) : changesOf(x.p, chosen, add);
      Object.assign(x, { chosen, names, changes });
      const renamed = [
        { kind: "printer", from: x.used.printer, to: names.printer, got: chosen.printer },
        { kind: "process", from: x.used.process, to: names.process, got: chosen.process },
        ...x.used.filaments.map((from, i) => ({
          kind: "filament",
          from,
          to: names.filaments[i],
          got: chosen.filaments[i],
        })),
      ].filter((n) => n.got && n.from !== n.to);
      x.renamed = renamed.map(({ kind, from, to }) => ({ kind, from, to }));
      if (!changes.some((c) => !c.added) && !renamed.length && !clash) {
        same++;
        continue;
      }
      const key = `${x.id}|${x.name}`;
      const was = before.get(key);
      const off = new Set((was?.changes || []).filter((c) => !c.on).map((c) => c.id));
      rows.push({
        key,
        id: x.id,
        title: x.title,
        name: x.name,
        on: was?.on ?? true,
        changes: changes.map(({ value, ...c }) => ({ ...c, on: !off.has(c.id) })),
        renamed: x.renamed,
        clash,
        left: prusa ? 0 : untold(x.p, chosen).length,
      });
    }
    Object.assign(pr, { rows, same });
  } finally {
    pr.busy = false;
  }
}

/** Reads the presets and these models' 3MFs (from a click: the script). -> whether it did */
export async function readPresets(models) {
  const list = [...models];
  const ok = await withScript(
    list,
    async ({ dir, second, alive }) => {
      await sign(dir, "presets.go");
      while (!(await readText(dir, "presets.txt"))) {
        if (sl.stop) return false;
        await alive();
        await second();
      }
      const from = await folderIn(dir, "presets");
      libraries.clear();
      for (const [family, name] of Object.entries(FROM)) {
        const d = from && (await folderIn(from, name));
        const lib = d && (await readJsonLibrary(d));
        if (lib) libraries.set(family, lib);
      }
      const prusa = from && (await folderIn(from, "PrusaSlicer"));
      const lib = prusa && (await readPrusaLibrary(prusa));
      if (lib) libraries.set("prusa", lib);
      if (!libraries.size) throw new Error(labels.none);
      return true;
    },
    { presets: true },
  );
  if (!ok) return false;
  projects = (await readProjects(list)).map((x) => ({ ...x, family: familyOf(x.savedBy) }));
  await countUsed();
  pr.names = await allNames();
  pr.read = new Date().toISOString();
  await keep();
  return true;
}

/** The same for all your models (Settings). */
export const readAllPresets = () => readPresets(state.models);

/** From a click on the Models page: reads everything, then shows what would change. */
export async function openPreview(models) {
  if (!(await readPresets(models))) return;
  pr.rows = null;
  await preview();
}

export function closePreview() {
  pr.rows = null;
}

async function setIn(setting, id, name) {
  const map = { ...rs.settings[setting] };
  if (name) map[id] = name;
  else delete map[id];
  rs.settings[setting] = map;
  persist();
  if (pr.rows) await preview();
}

/** The printer or print settings for all your 3MFs ("": each one's own). */
export const setForAll = (family, kind, name) => setIn("presetAll", `${family}/${kind}`, name);

/** Another filament in this one's place ("": itself). */
export const setFilament = (id, name) => setIn("presetMap", id, name);

/* ---------- the update ---------- */

/** What a slicer said a 3MF takes, in grams; null: not sliced as it is now. */
const gramsIn = (rec) => (rec?.grams ? Object.values(rec.grams).reduce((a, b) => a + b, 0) : (rec?.total ?? null));

async function writeTo(handle, content) {
  const w = await handle.createWritable(); // (written beside it and put in its place when closed: never half a file)
  await w.write(content);
  await w.close();
}

/** Writes one 3MF; throws when it can't be, with the file as it was. */
async function updateOne(x, off, backup) {
  const blob = await x.handle.getFile();
  if (sigOf(blob) !== x.sig) throw new Error(labels.changedSince);
  const changes = x.changes.filter((c) => !off.has(c.id));
  const prusa = x.family === "prusa";
  const text = prusa
    ? iniWith(x.text, x.chosen, x.names, changes)
    : JSON.stringify(withChanges(x.p, x.chosen, x.names, changes), null, 4);
  const part = prusa ? INI_PART : JSON_PART;
  const made = await replaceIn(blob, part, new TextEncoder().encode(text));
  // checked before it takes the file's place
  const zip = await openZip(made);
  const names = (await openZip(blob)).names();
  if ((await zip.text(part)) !== text || zip.names().length !== names.length) throw new Error(labels.notWritten);
  if (backup) {
    const to = await x.dir.getDirectoryHandle(BACKUP_DIR, { create: true });
    const copy = await to.getFileHandle(x.name, { create: true });
    await writeTo(copy, blob);
    if ((await copy.getFile()).size !== blob.size) throw new Error(labels.noBackup);
  }
  await writeTo(x.handle, made);
  return sigOf(await x.handle.getFile());
}

/** Updates the 3MFs ticked in the preview. alive: the script's, when slicing follows. */
async function updateAll(rows, alive = async () => {}) {
  const backup = state.settings.presetBackup !== false;
  Object.assign(sl, { doing: "update", all: rows.length, done: 0 });
  const done = [];
  for (const r of rows) {
    if (sl.stop) break;
    await alive();
    const x = projects.find((p) => `${p.id}|${p.name}` === r.key);
    const off = new Set(r.changes.filter((c) => !c.on).map((c) => c.id));
    const files = held(x.id)?.files;
    const row = {
      key: r.key,
      id: r.id,
      title: r.title,
      name: r.name,
      changes: r.changes.filter((c) => c.on).map(({ on, id, ...c }) => c),
      renamed: r.renamed,
      was: null,
      before: null,
      sig: "",
      backup: false,
      error: "",
    };
    try {
      row.was = JSON.parse(JSON.stringify(slicedOf(files, x.name, await x.handle.getFile()) || null));
      row.before = gramsIn(row.was);
      row.sig = await updateOne(x, off, backup);
      row.backup = backup;
    } catch (err) {
      console.error("Graal: updating", x.name, err);
      row.error = err.message;
    }
    done.push(row);
    sl.done++;
  }
  // (a plain copy: `keep` compares it with the file's)
  pr.last = { at: new Date().toISOString(), rows: done };
  await keep();
  const ok = done.filter((r) => !r.error);
  if (done.length)
    state.store.log(
      "presets",
      format(labels.updated, { n: ok.length }),
      done.map((r) => `${r.title} – ${r.name}: ${r.error || format(labels.settings, { n: r.changes.length })}`),
    );
  return ok;
}

/** Whether anything ticked changes in a row's 3MF: one that only keeps its own printer, or has all unticked, isn't written. */
export const changesIn = (r) => r.renamed.length > 0 || r.changes.some((c) => c.on && !c.added);

/** The preview's button: updates the 3MFs ticked, and slices them when asked. */
export async function runUpdate(slicing) {
  const rows = (pr.rows || []).filter((r) => r.on && changesIn(r));
  const models = [...new Set(rows.map((r) => r.id))].map((id) => state.models.find((m) => m.id === id)).filter(Boolean);
  if (!rows.length) return;
  if (state.modelsRoot) await permissionOf(state.modelsRoot, true);
  let ran = false;
  if (slicing) {
    await withScript(models, async (run) => {
      ran = true;
      pr.rows = null;
      const ok = await updateAll(rows, run.alive);
      if (!sl.stop && ok.length) await slice(run, models);
    });
    // cancelled before it started: the preview stays
    if (!ran) return;
  } else {
    pr.rows = null;
    Object.assign(sl, { running: true, stop: false, problem: "", ids: models.map((m) => m.id) });
    try {
      await updateAll(rows);
    } finally {
      Object.assign(sl, { running: false, doing: "" });
    }
  }
  // the ones not sliced: their figures are read again
  for (const m of models)
    if (!slicing || sl.problem || sl.stop) await apply(m.id, {}).catch((err) => console.error("Graal: presets", err));
  sl.rev++;
  pr.showLast = true;
}

/** A row of the last update with its grams now ("after"), and what its slicer said. */
export function outcome(row) {
  const rec = held(row.id)?.files?.sliced?.[row.name];
  const now = rec && rec.sig === row.sig ? rec : null;
  return { after: gramsIn(now), errors: (now?.errors || []).map((e) => e.text) };
}

/** The copies were removed (backups.js): the last update can't be taken back any more. */
export async function forgetBackups() {
  await loadKept();
  if (!pr.last?.rows.some((r) => r.backup)) return;
  for (const r of pr.last.rows) r.backup = false;
  await keep();
}

/** Puts a 3MF back as it was before the last update. changed: it was changed since, and goes back all the same. -> "changed" when it was */
export async function restore(row, { changed = false } = {}) {
  const model = held(row.id);
  if (state.modelsRoot) await permissionOf(state.modelsRoot, true);
  const dir = await modelDir(model.files, true);
  const handle = await dir.getFileHandle(row.name);
  if (!changed && sigOf(await handle.getFile()) !== row.sig) return "changed";
  const backups = await dir.getDirectoryHandle(BACKUP_DIR);
  const copy = await (await backups.getFileHandle(row.name)).getFile();
  await writeTo(handle, copy);
  const now = await handle.getFile();
  if (now.size !== copy.size) throw new Error(labels.notWritten);
  await backups.removeEntry(row.name);
  if (!(await listEntries(backups)).files.length) await dir.removeEntry(BACKUP_DIR).catch(() => {});
  // the grams it had then are its grams again
  await apply(row.id, row.was ? { [row.name]: { ...row.was, sig: sigOf(now) } } : {});
  row.backup = false;
  row.restored = true;
  await keep();
  state.store.log("presets", format(labels.restored, { name: `${row.title} – ${row.name}` }));
  toast(format(labels.restored, { name: row.name }));
  sl.rev++;
  return "";
}
