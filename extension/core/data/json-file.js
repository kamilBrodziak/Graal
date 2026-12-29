// @ts-check
// One JSON file in the config folder that never loses changes made elsewhere (another app tab, an edit by hand,
// a sync): it remembers what it last read / wrote (`base`) and the object this tab holds (`live`). A save first
// re-reads the file and, when it changed, merges three ways (merge.js: both sides' changes kept; where both changed
// a value, this tab's wins). Reading again merges the file into the held object in place instead of handing out a
// new one, so a page holding the old object never saves stale data over newer changes. Saves of one file run one
// at a time (in this tab, and across the extension's pages with navigator.locks).
import { merge3, same, assignInPlace } from "./merge.js";
import { backup } from "./backups.js";

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** @param {FileSystemDirectoryHandle} root @param {string[]} dirs */
async function dirOf(root, dirs, create) {
  let d = root;
  for (const name of dirs) d = await d.getDirectoryHandle(name, { create });
  return d;
}

/** @typedef {{ merged: boolean, conflicts: string[], warnings?: string[], unchanged?: boolean }} SaveInfo */

export class JsonFile {
  /**
   * @param {FileSystemDirectoryHandle} root the config folder
   * @param {string} path "bgg.json", "models/abc.json"…
   * @param {{
   *   onMerged?: (path: string, info: SaveInfo) => void,
   *   validate?: (value: any) => { errors: string[], warnings: string[] },
   *   backups?: boolean | import("./backups.js").BackupOptions,
   *   staysDeleted?: boolean,
   *   omit?: string[],
   * }} [opts] validate: errors stop the save; backups: back up the folder before a change (backups.js; its options);
   *   staysDeleted: a file deleted elsewhere after this tab read it isn't written again (a model moved to trash);
   *   omit: top-level keys the held object carries but this file doesn't store (bgg.json's `orders`: orders.json)
   */
  constructor(root, path, { onMerged, validate, backups = false, staysDeleted = false, omit = [] } = {}) {
    this.root = root;
    this.path = path;
    const parts = path.split("/");
    this.name = parts.pop();
    this.dirs = parts;
    this.onMerged = onMerged;
    this.validate = validate;
    this.backups = backups;
    this.staysDeleted = staysDeleted;
    this.omit = omit;
    /** what this tab last read or wrote (undefined: never read; null: the file didn't exist) */
    this.base = undefined;
    /** the object this tab holds (handed out by read(), given to save() / refresh()) */
    this.live = undefined;
    /** @type {Promise<unknown>} this tab's reads and saves of this file, one at a time */
    this.queue = Promise.resolve();
  }

  /** The file's content, or null when it doesn't exist. Doesn't touch what this tab holds. */
  async readRaw() {
    try {
      const d = await dirOf(this.root, this.dirs, false);
      const fh = await d.getFileHandle(this.name);
      return JSON.parse(await (await fh.getFile()).text());
    } catch (e) {
      if (e.name === "NotFoundError" || e.name === "TypeMismatchError") return null;
      throw e;
    }
  }

  /**
   * Runs `fn` after this tab's earlier reads and saves of the file.
   * @template T @param {() => Promise<T>} fn @returns {Promise<T>}
   */
  serial(fn) {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => {});
    return p;
  }

  /**
   * Runs `fn` alone for this file: one at a time in this tab, and – with navigator.locks, shared by all the
   * extension's pages (the app, the capture panel) – across tabs too. Don't read or save this same file inside it.
   * @template T @param {() => Promise<T>} fn @returns {Promise<T>}
   */
  exclusive(fn) {
    return this.serial(() =>
      globalThis.navigator?.locks ? navigator.locks.request(`mg-file:${this.path}`, fn) : fn(),
    );
  }

  /** `value` as this file stores it: without the `omit` keys. */
  stored(value) {
    if (!this.omit.length || !isObj(value)) return value;
    const out = { ...value };
    for (const k of this.omit) delete out[k];
    return out;
  }

  /** What's on disk goes into the held object (its own unsaved changes stay; they win where both changed). */
  absorb(disk) {
    const { value, conflicts } = merge3(this.base ?? {}, this.stored(this.live), disk);
    this.live = assignInPlace(this.live, value, this.omit);
    this.base = clone(disk);
    return conflicts;
  }

  /**
   * @returns {Promise<any>}
   * The file's content, or null when it doesn't exist. Read again, it's the same object as before with what
   * changed on disk merged in (so everyone holding it sees the change).
   */
  read() {
    return this.serial(async () => {
      const disk = await this.readRaw();
      if (disk !== null && isObj(this.live)) {
        this.absorb(disk);
        return this.live;
      }
      this.base = clone(disk);
      this.live = disk ?? undefined;
      return disk;
    });
  }

  /**
   * Merges what's on disk now into `value` (in place) and makes it the object this tab holds: for picking up a
   * change another page made (the capture panel) without throwing away edits not saved yet. -> `value`
   */
  refresh(value) {
    return this.serial(async () => {
      const disk = await this.readRaw();
      // what this tab last read describes the object it held, not another one: then both sides' keys are kept
      if (value !== this.live) this.base = undefined;
      this.live = value;
      if (disk !== null) this.absorb(disk);
      return this.live;
    });
  }

  /** Checks, backs up the folder as it is on disk, writes (without the `omit` keys). */
  async write(value) {
    value = this.stored(value);
    const check = this.validate?.(value);
    if (check?.errors?.length) {
      const e = new Error(
        `${this.path} not saved – it would contain invalid data: ${check.errors.slice(0, 3).join("; ")}`,
      );
      e.name = "InvalidData";
      throw e;
    }
    // a backup that fails (a full disk, no permission) never blocks the save itself
    if (this.backups)
      await backup(this.root, this.backups === true ? {} : this.backups).catch((e) =>
        console.warn(`Graal: no backup before saving ${this.path}`, e),
      );
    const d = await dirOf(this.root, this.dirs, true);
    const w = await (await d.getFileHandle(this.name, { create: true })).createWritable();
    await w.write(JSON.stringify(value, null, 2));
    await w.close();
    return check?.warnings || [];
  }

  /**
   * Saves `value`; an object is updated in place when changes made elsewhere were merged in. A file that exists
   * though this tab never saw it (created by another tab meanwhile) is merged too, not overwritten.
   * @returns {Promise<SaveInfo>}
   */
  save(value) {
    return this.exclusive(async () => {
      /** @type {SaveInfo} */
      let info = { merged: false, conflicts: [] };
      const disk = await this.readRaw();
      if (disk === null && this.staysDeleted && this.base != null) {
        const e = new Error(`${this.path} was deleted elsewhere (moved to trash in another tab?): not saved again.`);
        e.name = "DeletedElsewhere";
        throw e;
      }
      if (disk !== null && (this.base == null || !same(disk, this.base))) {
        const { value: merged, conflicts } = merge3(this.base ?? {}, this.stored(value), disk);
        value = assignInPlace(value, merged, this.omit);
        info = { merged: true, conflicts };
        if (conflicts.length)
          console.warn(`Graal: ${this.path} changed elsewhere; this tab's values kept at`, conflicts);
        this.onMerged?.(this.path, info);
      }
      // nothing new for the file (a save with no edit, or only others' changes merged in): no write, no backup
      if (disk !== null && same(this.stored(value), disk)) {
        this.base = clone(disk);
        this.live = value;
        return { ...info, warnings: this.validate?.(value)?.warnings || [], unchanged: true };
      }
      // a copy as it is now: a change made while it's written isn't in the file, so the next save has to see it as one
      const written = clone(this.stored(value));
      const warnings = await this.write(written);
      this.base = written;
      this.live = value;
      return { ...info, warnings };
    });
  }

  /**
   * Changes the file as it is on disk right now (read, `fn(value)`, write, all under the lock): for appending
   * (the activity log) or applying a change from another page without its in-memory copy. The object this tab
   * holds gets the change too. -> the new value
   */
  update(fn, initial = () => ({})) {
    return this.exclusive(async () => {
      const disk = await this.readRaw();
      const value = disk ?? initial();
      const out = (await fn(value)) ?? value;
      await this.write(out);
      if (isObj(this.live)) this.absorb(clone(this.stored(out)));
      else {
        this.base = clone(this.stored(out));
        this.live = out;
      }
      return out;
    });
  }
}
