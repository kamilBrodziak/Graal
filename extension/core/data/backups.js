// @ts-check
// Backups of a config folder: backups/<time>.zip, each with every JSON file of the folder as it was then (not the log,
// practice pages, thumbnails, trash). One is made before a save changes something, at most every 10 minutes – so the
// first one of a day holds what was there before that day's changes. Which ones stay is counted in days, weeks and
// months that have a backup, not in calendar time: a backup never goes only because it's old (`kept`).
// Settings › Backups lists them and restores one. A name may say how it came about: <time>-<kind>.zip (KINDS).
import { pack, makeZip, zipFiles } from "../zip.js";

export const BACKUP_EVERY_MS = 10 * 60 * 1000;
/** The newest ones, then the first one of each of the last … days / weeks / months that have any. */
export const KEEP = { newest: 5, days: 10, weeks: 10, months: 12 };
/** For the file every profile shares (NBP rates: they can be fetched again). */
export const SHARED_KEEP = { newest: 2, days: 3, weeks: 0, months: 0 };
/** Made on purpose (Back up now, before a restore): the newest ones of each stay whatever is made after them. */
const PINNED = { manual: 5, "before-restore": 5 };

const DIR = "backups";
const NAME = /^(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d)(?:-(manual|before-restore|converted))?\.zip$/;
/** Folders of the config folder that aren't in a backup. */
const LEFT_OUT = new Set([DIR, "logs", "training", "thumbs", "trash"]);

/** @typedef {"" | "manual" | "before-restore" | "converted"} Kind */
/** @typedef {{ name: string, at: number, kind: Kind }} Backup */
/** @typedef {typeof KEEP} Keep */
/** @typedef {{ kind?: Kind, only?: string[], keep?: Keep, now?: number, every?: number }} BackupOptions */

/** 2026-11-30T12:34:56.789Z -> 2026-11-30T12-34-56 (sorts by time, valid file name) */
export const stampOf = (date = new Date()) => date.toISOString().slice(0, 19).replaceAll(":", "-");
/** @param {string} stamp */
const timeOf = (stamp) => Date.parse(stamp.replace(/T(\d\d)-(\d\d)-(\d\d)$/, "T$1:$2:$3") + "Z");

/** A backup's file name read, or null when it isn't one. @param {string} name @returns {Backup | null} */
export function readName(name) {
  const m = NAME.exec(name);
  const at = m ? timeOf(m[1]) : NaN;
  return m && Number.isFinite(at) ? { name, at, kind: /** @type {Kind} */ (m[2] || "") } : null;
}

const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");
const dayOf = (/** @type {Date} */ d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** The Monday of its week. @param {Date} d */
const weekOf = (d) => dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));

/**
 * The backups that stay (their names), by the days, weeks and months (this computer's time) that have one.
 * @param {Backup[]} backups @param {Keep} [keep] @returns {Set<string>}
 */
export function kept(backups, keep = KEEP) {
  const list = [...backups].sort((a, b) => a.at - b.at);
  const out = new Set(list.slice(-keep.newest).map((b) => b.name));
  /** @type {[number, (d: Date) => string][]} */
  const spans = [
    [keep.days, dayOf],
    [keep.weeks, weekOf],
    [keep.months, (d) => dayOf(d).slice(0, 7)],
  ];
  for (const [n, spanOf] of spans) {
    /** @type {Map<string, string>} span -> its first backup */
    const first = new Map();
    for (const b of list) {
      const span = spanOf(new Date(b.at));
      if (!first.has(span)) first.set(span, b.name);
    }
    if (n) for (const name of [...first.values()].slice(-n)) out.add(name);
  }
  for (const [kind, n] of Object.entries(PINNED))
    for (const b of list.filter((x) => x.kind === kind).slice(-n)) out.add(b.name);
  return out;
}

/* ---------- the folder's files ---------- */

/** One at a time across the extension's pages. Nothing in it may wait for a file's own lock (a save holds that one).
 * @template T @param {() => Promise<T>} fn @returns {Promise<T>} */
const locked = (fn) => (globalThis.navigator?.locks ? navigator.locks.request("mg-backups", fn) : fn());

const bytesOf = async (/** @type {any} */ handle) => new Uint8Array(await (await handle.getFile()).arrayBuffer());

/** @param {FileSystemDirectoryHandle} dir @param {string} name @param {any} data */
async function writeFile(dir, name, data) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(data);
  await w.close();
}

/** The folder a path's file is in, and the file's name. @param {FileSystemDirectoryHandle} root @param {string} path */
async function placeOf(root, path) {
  const dirs = path.split("/");
  const name = /** @type {string} */ (dirs.pop());
  let dir = root;
  for (const d of dirs) dir = await dir.getDirectoryHandle(d, { create: true });
  return { dir, name };
}

/** A path a backup holds: a JSON file outside the folders left out. @param {string} path */
const backedUp = (path) => path.endsWith(".json") && !LEFT_OUT.has(path.split("/")[0]);

/**
 * The folder's files a backup holds: path -> handle.
 * @param {FileSystemDirectoryHandle} root @param {string[]} [only] these files only
 */
async function filesOf(root, only) {
  /** @type {Map<string, any>} */
  const out = new Map();
  if (only) {
    for (const path of only) {
      const h = await root.getFileHandle(path).catch(() => null);
      if (h) out.set(path, h);
    }
    return out;
  }
  const walk = async (/** @type {any} */ dir, /** @type {string} */ at) => {
    for await (const [name, h] of dir.entries()) {
      const path = at + name;
      if (h.kind === "directory") {
        if (!LEFT_OUT.has(path)) await walk(h, `${path}/`);
      } else if (backedUp(path)) out.set(path, h);
    }
  };
  await walk(root, "");
  return out;
}

/** The backups in backups/, oldest first. @param {any} dir @returns {Promise<Backup[]>} */
async function namesIn(dir) {
  const out = [];
  for await (const [name, h] of dir.entries()) {
    const b = h.kind === "file" && readName(name);
    if (b) out.push(b);
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Removes the ones that don't stay. @param {FileSystemDirectoryHandle} dir @param {Keep} [keep] */
async function prune(dir, keep) {
  const all = await namesIn(dir);
  const stay = kept(all, keep);
  for (const b of all) if (!stay.has(b.name)) await dir.removeEntry(b.name);
}

/* ---------- making one ---------- */

/** @type {WeakMap<object, number>} folder -> when this page last saw a new backup of it */
const lastAt = new WeakMap();

/**
 * Backs up the folder as it is on disk, unless it was less than `every` ago. -> the backup's name, or "" when none was
 * made (too soon, no files yet).
 * @param {FileSystemDirectoryHandle} root @param {BackupOptions} [opts] only: just these files of the folder
 */
export async function backup(root, { kind = "", only, keep, now = Date.now(), every = BACKUP_EVERY_MS } = {}) {
  if (now - (lastAt.get(root) ?? -Infinity) < every) return "";
  return locked(async () => {
    const files = await filesOf(root, only);
    if (!files.size) return "";
    const dir = await root.getDirectoryHandle(DIR, { create: true });
    // another page may have made one: the newest file's time counts too
    const newest = (await namesIn(dir)).at(-1);
    if (newest && now - newest.at < every) {
      lastAt.set(root, newest.at);
      return "";
    }
    const packed = new Map();
    for (const [path, h] of files) packed.set(path, await pack(await bytesOf(h)));
    const name = `${stampOf(new Date(now))}${kind && `-${kind}`}.zip`;
    await writeFile(dir, name, makeZip(packed, new Date(now)));
    lastAt.set(root, now);
    await prune(dir, keep);
    return name;
  });
}

/** The folder's backups, newest first, with their size. @param {FileSystemDirectoryHandle} root */
export async function listBackups(root) {
  const dir = await root.getDirectoryHandle(DIR).catch(() => null);
  if (!dir) return [];
  const out = [];
  for (const b of await namesIn(dir))
    out.push({ ...b, size: (await (await dir.getFileHandle(b.name)).getFile()).size });
  return out.reverse();
}

/* ---------- putting one back ---------- */

/**
 * The folder's files as they were in a backup: checked first (a damaged one changes nothing), what's there now backed
 * up, then each file written; a file that isn't in the backup (added since) goes – it's in the one just made.
 * @param {FileSystemDirectoryHandle} root @param {string} name -> { restored, removed, before (the backup just made) }
 */
export async function restoreBackup(root, name) {
  const dir = await root.getDirectoryHandle(DIR);
  const files = await zipFiles(await bytesOf(await dir.getFileHandle(name)), { check: true });
  for (const path of files.keys()) if (!backedUp(path)) files.delete(path);
  if (!files.size) throw new Error(`${name}: no files in it`);
  const before = await backup(root, { kind: "before-restore", every: 0 });
  const now = await filesOf(root);
  const alone = (/** @type {string} */ path, /** @type {() => Promise<void>} */ fn) =>
    globalThis.navigator?.locks ? navigator.locks.request(`mg-file:${path}`, fn) : fn();
  for (const [path, bytes] of files)
    await alone(path, async () => {
      const at = await placeOf(root, path);
      await writeFile(at.dir, at.name, bytes);
    });
  const added = [...now.keys()].filter((path) => !files.has(path));
  for (const path of added)
    await alone(path, async () => {
      const at = await placeOf(root, path);
      await at.dir.removeEntry(at.name);
    });
  return { restored: files.size, removed: added.length, before };
}

/* ---------- backups from before they were ZIPs: backups/<file>/<time>.json ---------- */

const OLD_FILE = /^(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d)\.json$/;
/** Written once the ZIPs are checked, until the old copies are gone: an interrupted clean-up only goes on removing. */
const REMOVING = "converted.json";

/**
 * The old copies (a folder per file, `/` in its path written `__`; each named by when the file was about to change)
 * become ZIPs, once: for the times that would stay (`kept`), every file as it was then – its first copy made at that
 * time or later, else the file as it is now. The old copies go only after every ZIP was read back and checked; when
 * something fails they stay, for the next time. -> { backups, copies, was, size } (bytes), or null with none to convert
 * @param {FileSystemDirectoryHandle} root @param {{ only?: string[], keep?: Keep }} [opts]
 */
export async function convertOldBackups(root, { only, keep } = {}) {
  const dir = await root.getDirectoryHandle(DIR).catch(() => null);
  if (!dir) return null;
  return locked(async () => {
    await finishRemoving(dir);
    const old = await oldCopies(dir);
    if (!old.size) return null;
    const live = await filesOf(root, only);
    const names = [];
    let size = 0;
    try {
      /** @type {Map<any, import("../zip.js").Packed>} a copy goes into every ZIP it was current for: packed once */
      const packed = new Map();
      for (const stamp of timesToKeep(old, keep)) {
        const files = new Map();
        for (const path of new Set([...old.keys(), ...live.keys()])) {
          const from = old.get(path)?.find((c) => c.stamp >= stamp)?.handle || live.get(path);
          if (!from) continue; // deleted since, and not changed after this time
          if (!packed.has(from)) packed.set(from, await pack(await bytesOf(from)));
          files.set(path, packed.get(from));
        }
        const name = `${stamp}-converted.zip`;
        names.push(name);
        await writeFile(dir, name, makeZip(files, new Date(timeOf(stamp))));
        const written = await bytesOf(await dir.getFileHandle(name));
        if ((await zipFiles(written, { check: true })).size !== files.size) throw new Error(`${name}: not complete`);
        size += written.length;
      }
    } catch (e) {
      for (const name of names) await dir.removeEntry(name).catch(() => {});
      throw e;
    }
    const copies = [...old.values()].flat();
    let was = 0;
    for (const c of copies) was += (await c.handle.getFile()).size;
    await writeFile(dir, REMOVING, JSON.stringify([...old.keys()].map(folderOf)));
    await finishRemoving(dir);
    await prune(dir, keep);
    return { backups: names.length, copies: copies.length, was, size };
  });
}

/** "models/abc.json" -> "models__abc.json" @param {string} path */
const folderOf = (path) => path.replaceAll("/", "__");

/** The old copies: a file's path -> its copies, oldest first. @param {any} dir */
async function oldCopies(dir) {
  /** @type {Map<string, { stamp: string, handle: any }[]>} */
  const out = new Map();
  for await (const [folder, h] of dir.entries()) {
    if (h.kind !== "directory" || !folder.endsWith(".json")) continue;
    const copies = [];
    for await (const [name, handle] of h.entries()) {
      const m = OLD_FILE.exec(name);
      if (m && handle.kind === "file") copies.push({ stamp: m[1], handle });
    }
    copies.sort((a, b) => (a.stamp < b.stamp ? -1 : 1));
    if (copies.length) out.set(folder.replaceAll("__", "/"), copies);
  }
  return out;
}

/** The times to make a ZIP for: copies made within 10 minutes are one change. @param {Awaited<ReturnType<typeof oldCopies>>} old @param {Keep} [keep] */
function timesToKeep(old, keep) {
  /** @type {Backup[]} */
  const times = [];
  for (const stamp of [...new Set([...old.values()].flat().map((c) => c.stamp))].sort()) {
    const at = timeOf(stamp);
    if (!times.length || at - times[times.length - 1].at >= BACKUP_EVERY_MS) times.push({ name: stamp, at, kind: "" });
  }
  const stay = kept(times, keep);
  return times.filter((t) => stay.has(t.name)).map((t) => t.name);
}

/** Removes the old copies whose ZIPs are made (REMOVING lists their folders), then that list. @param {any} dir */
async function finishRemoving(dir) {
  const list = await dir.getFileHandle(REMOVING).catch(() => null);
  if (!list) return;
  for (const folder of JSON.parse(await (await list.getFile()).text())) {
    const h = await dir.getDirectoryHandle(folder).catch(() => null);
    if (!h) continue;
    let others = false;
    const copies = [];
    for await (const [name] of h.entries()) {
      if (OLD_FILE.test(name)) copies.push(name);
      else others = true;
    }
    for (const name of copies) await h.removeEntry(name);
    // (a file of yours put in there stays, with its folder)
    if (!others) await dir.removeEntry(folder, { recursive: true });
  }
  await dir.removeEntry(REMOVING);
}
