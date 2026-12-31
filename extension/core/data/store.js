// @ts-check
// Persistence: folder handles (config folder, models folder, `dir:<ref>` = a model's own folder outside
// the models folder) + publish jobs in IndexedDB, everything else as files in the config folder.
//
// A config folder is a profile's folder (profiles.js: the Graal folder holds one per profile, and the files every
// profile shares, SHARED_FILES). Config folder layout:
//   settings.json
//   bgg.json                   BoardGameGeek collection (games, expansions, statuses, details, what you paid)
//   orders.json                { "<order id>": order } your orders (shop, shipping, items); in memory bgg's `orders`
//   games.json                 { "<game>": { expansions: ["..."] } }
//   templates/sections/month.json, year.json, want.json  the posts' templates, once changed (features/posts/)
//   templates/sections/model.json  the model template (its sections, inputs and titles: features/models/sections/)
//   templates/model/v1.json …  the model template's versions before section templates (kept, read by nothing but
//                              the move to section templates and the importer)
//   templates/sell/v1.json …   the sell offer template's versions
//   portals.json               your sale portals (added, taught, changed): merged over the built-in ones
//   delivery.json              your carriers, their sizes and prices (changed, added, removed): merged the same way
//   sell.json                  your sell offers: { offers: { <id>: offer } } (features/sell/offers.js), the games you
//                              keep: { keep: { <game id>: the day they're suggested again } } (consider-data.js)
//   presets.json               the presets your 3MFs name, the last update with them (features/presets)
//   earnings.json              what you earned: sales without an offer, tips (features/earnings/book.js)
//   models/<id>.json
//   thumbs/<id>.webp           covers, small (.jpg: saved before Graal used WebP)
//   trash/<id>.json            deleted models (never hard-deleted)
//   shops.json                 order-capture site profiles
//   forums.json                the forums the rich editor works on (features/forum-editor/profiles.js)
//   rules/orders.json          your additions to the order reader's rules
//   backups/<time>.zip         the config files as they were then (backups.js)
//   logs/activity-YYYY-MM.json what Graal did (log())
//
// Every JSON file goes through JsonFile (json-file.js): a save never overwrites changes made elsewhere.

import { JsonFile } from "./json-file.js";
import { backup, listBackups, restoreBackup, convertOldBackups, SHARED_KEEP } from "./backups.js";

/** Files kept in the Graal folder itself, shared by every profile (profiles.js): NBP rates are the same for all. */
export const SHARED_FILES = ["rates.json"];
const DB_NAME = "mygrail";
const KV = "kv";

/** @type {Promise<IDBDatabase> | null} one connection per page, opened on first use */
let dbOpen = null;
function openDb() {
  dbOpen ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(KV);
    req.onsuccess = () => {
      const db = req.result;
      // a newer version opened elsewhere, or the browser closed it: open again next time
      db.onversionchange = () => (db.close(), (dbOpen = null));
      db.onclose = () => (dbOpen = null);
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    dbOpen = null;
    throw e;
  });
  return dbOpen;
}

export async function kvGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const r = db.transaction(KV).objectStore(KV).get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function kvSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KV, "readwrite");
    if (value === undefined) tx.objectStore(KV).delete(key);
    else tx.objectStore(KV).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** "granted" | "prompt" | "denied" | "missing" */
export async function permissionOf(handle, ask = false, mode = "readwrite") {
  if (!handle) return "missing";
  const opts = { mode };
  let p = await handle.queryPermission(opts);
  if (p !== "granted" && ask) p = await handle.requestPermission(opts);
  return p;
}

/* ---------- config folder ---------- */

async function dir(parent, name, create = true) {
  return parent.getDirectoryHandle(name, { create });
}

async function writeFile(d, name, data) {
  const fh = await d.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(data);
  await w.close();
}

const json = (o) => JSON.stringify(o, null, 2);

export class ConfigStore {
  /**
   * @param {FileSystemDirectoryHandle} root the config folder (a profile's folder)
   * @param {{ shared?: FileSystemDirectoryHandle, onMerged?: (path: string, info: import("./json-file.js").SaveInfo) => void, validators?: Record<string, (v: any) => { errors: string[], warnings: string[] }> }} [opts] onMerged: called when a
   *   save merged in changes made elsewhere (the app shows it and redraws); shared: the Graal folder, where
   *   SHARED_FILES are (without it they're in the config folder)
   */
  constructor(root, { shared, onMerged, validators = {} } = {}) {
    this.root = root;
    this.shared = shared || root;
    this.onMerged = onMerged;
    /** path -> a check run before each save of that file (errors stop the save), e.g. bgg.json's */
    this.validators = validators;
    /** @type {Map<string, JsonFile>} */
    this.files = new Map();
    /** model ids moved to trash by this page: never saved again, never given to a new model */
    this.trashed = new Set();
  }

  /** The config folder's JSON file at `path` (one object per path, so it keeps what it last read). */
  file(path) {
    if (!this.files.has(path))
      this.files.set(
        path,
        new JsonFile(SHARED_FILES.includes(path) ? this.shared : this.root, path, {
          onMerged: this.onMerged,
          // bgg.json's check needs the orders too: bgg() / saveBgg() / updateBgg() run it on both files together
          validate: path === "bgg.json" ? undefined : this.validators[path],
          // the folder is backed up before a change (not for the log itself)
          backups: this.backupOptions(path),
          // a model moved to trash (in any tab) isn't brought back by a save still waiting in another
          staysDeleted: path.startsWith("models/"),
          // bgg.json doesn't store the orders: orders.json does
          omit: path === "bgg.json" ? ["orders"] : [],
        }),
      );
    return this.files.get(path);
  }

  /** How a file's save backs up: its whole folder; a shared file only itself (the Graal folder holds every profile). */
  backupOptions(path) {
    if (path.startsWith("logs/") || path.startsWith("training/")) return false;
    return this.shared !== this.root && SHARED_FILES.includes(path) ? { only: SHARED_FILES, keep: SHARED_KEEP } : true;
  }

  /** The profile's backups, newest first (backups.js). */
  backups() {
    return listBackups(this.root);
  }
  /** A backup now, whenever the last one was. -> its name, or "" with nothing to back up */
  backupNow() {
    return backup(this.root, { kind: "manual", every: 0 });
  }
  /**
   * The config files as they were in a backup; what's there now is backed up first. The pages holding the data have to
   * open again after it. @param {string} name
   */
  restoreBackup(name) {
    return this.bggLock(() => restoreBackup(this.root, name));
  }
  /** Backups from before they were ZIPs become ZIPs (once). -> the profile's: what was done, or null */
  async convertBackups() {
    if (this.shared !== this.root) await convertOldBackups(this.shared, { only: SHARED_FILES, keep: SHARED_KEEP });
    return convertOldBackups(this.root);
  }

  async settings() {
    return (await this.file("settings.json").read()) || {};
  }
  saveSettings(s) {
    return this.file("settings.json").save(s);
  }

  /* ---------- bgg.json + orders.json: your collection and your orders ---------- */
  // One object in memory – the collection with `orders` – kept in two files: orders change with every captured
  // order, the collection with every price you type, and neither rewrites the other. Every read and write of
  // either goes through these four, one at a time across the extension's pages (the `mg-bgg` lock).

  /** @template T @param {() => Promise<T>} fn @returns {Promise<T>} */
  bggLock(fn) {
    return globalThis.navigator?.locks ? navigator.locks.request("mg-bgg", fn) : fn();
  }

  /** Before orders.json existed they were in bgg.json: moved once (logged), on first use. */
  async upgradeOrders() {
    if (this.ordersUpgraded) return;
    await this.bggLock(async () => {
      const raw = await this.file("bgg.json").readRaw();
      if (raw?.orders && typeof raw.orders === "object") {
        const n = Object.keys(raw.orders).length;
        await this.file("orders.json").update((o) => ({ ...raw.orders, ...o }));
        await this.file("bgg.json").update((d) => void delete d.orders);
        await this.log("migration", `Orders moved from bgg.json to their own file, orders.json (${n})`);
      }
    });
    this.ordersUpgraded = true;
  }

  checkBgg(db) {
    const check = this.validators["bgg.json"]?.(db);
    if (check?.errors?.length) {
      const e = new Error(`bgg.json not saved – it would contain invalid data: ${check.errors.slice(0, 3).join("; ")}`);
      e.name = "InvalidData";
      throw e;
    }
    return check?.warnings || [];
  }

  /**
   * BoardGameGeek collection (features/games/bgg.js) with `orders`, or null before the first refresh / import.
   * Read again, it's the same object with what changed on disk merged in.
   */
  async bgg() {
    await this.upgradeOrders();
    return this.bggLock(async () => {
      const db = await this.file("bgg.json").read();
      const file = this.file("orders.json");
      // the orders object pages already hold stays the one they hold
      const orders = db?.orders && file.live !== db.orders ? await file.refresh(db.orders) : await file.read();
      if (!db && !orders) return null;
      const out = db || {};
      // no orders.json yet: the empty orders handed out become the file's held object (a later change reaches it)
      out.orders = orders || (await file.refresh(out.orders || {}));
      return out;
    });
  }

  /** Merges both files as they are on disk into `db` (in place; its unsaved edits kept). -> `db` */
  async refreshBgg(db) {
    await this.upgradeOrders();
    return this.bggLock(async () => {
      await this.file("bgg.json").refresh(db);
      db.orders = await this.file("orders.json").refresh(db.orders || {});
      return db;
    });
  }

  /**
   * Saves the collection and its orders (checked together first: errors stop the save). `db` is updated in place
   * when changes made elsewhere were merged in. -> { merged, conflicts, warnings }
   */
  async saveBgg(db) {
    await this.upgradeOrders();
    return this.bggLock(async () => {
      const warnings = this.checkBgg(db);
      db.orders ||= {};
      const o = await this.file("orders.json").save(db.orders);
      const b = await this.file("bgg.json").save(db);
      return {
        merged: o.merged || b.merged,
        conflicts: [...b.conflicts, ...o.conflicts.map((c) => `orders.${c}`)],
        warnings,
      };
    });
  }

  /**
   * Changes both files as they are on disk now (`fn(db)` on the collection with its orders), checked, written,
   * under the lock: for a page without the app's copy (the capture panel) and for queued purchases. The object
   * this page holds gets the change too. -> the new collection with orders
   * @param {(db: any) => any} fn
   */
  async updateBgg(fn) {
    await this.upgradeOrders();
    return this.bggLock(async () => {
      /** @type {any} */
      let out;
      await this.file("orders.json").update(async (orders) => {
        await this.file("bgg.json").update(async (d) => {
          d.orders = orders;
          await fn(d);
          this.checkBgg(d);
          out = { ...d };
          orders = d.orders;
          return d; // written without `orders` (bgg.json's omit)
        });
        return orders;
      });
      return out;
    });
  }

  rates() {
    return this.file("rates.json").read();
  }
  saveRates(r) {
    return this.file("rates.json").save(r);
  }

  /** Site profiles of the order-capture panel ({ [host]: profile }, features/orders/profiles.js). */
  async shops() {
    return (await this.file("shops.json").read()) || {};
  }
  saveShops(p) {
    return this.file("shops.json").save(p);
  }

  /** The forums the rich editor works on ({ [host]: profile }, features/forum-editor/profiles.js). */
  async forums() {
    return (await this.file("forums.json").read()) || {};
  }
  saveForums(p) {
    return this.file("forums.json").save(p);
  }

  /** Your additions to the order reader's rules (features/orders/rules/README.md), or null. */
  orderRules() {
    return this.file("rules/orders.json").read();
  }

  /**
   * Adds an entry to the activity log (logs/activity-YYYY-MM.json, keyed by id so tabs never lose each other's):
   * what Graal did on its own or for you – purchases applied, merges, migrations, rechecks, backups. attention:
   * the entry wants you to look (a merge that kept your side over another's, a recheck with differences): the Log
   * page lists it under "Needs a look" (and the sidebar counts it) until you mark it seen.
   * @param {string} kind e.g. "purchase", "merge", "migration", "recheck" @param {string} text one line @param {any} [details]
   * @param {{ attention?: boolean }} [opts]
   */
  async log(kind, text, details = undefined, { attention = false } = {}) {
    const at = new Date().toISOString();
    const id = `${at}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await this.file(`logs/activity-${at.slice(0, 7)}.json`).update((f) => {
        f.entries = f.entries || {};
        f.entries[id] = {
          at,
          kind,
          text,
          ...(details !== undefined ? { details } : {}),
          ...(attention ? { attention } : {}),
        };
      });
    } catch (e) {
      console.warn("Graal: couldn't write the activity log", e);
    }
  }

  /** The activity log's entries ({ id, at, kind, text, details?, attention?, seen? }), newest first (this month and `months` - 1 before it). */
  async activity(months = 3) {
    const out = [];
    const d = new Date();
    for (let i = 0; i < months; i++) {
      const ym = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
      const f = await this.file(`logs/activity-${ym}.json`).readRaw();
      if (f?.entries) out.push(...Object.entries(f.entries).map(([id, e]) => ({ ...e, id })));
    }
    return out.sort((a, b) => (a.at < b.at ? 1 : -1));
  }

  /** An entry that wanted a look has been seen (the Log page's "Seen"). @param {{ id: string, at: string }} entry */
  async seeLog(entry) {
    await this.file(`logs/activity-${entry.at.slice(0, 7)}.json`).update((f) => {
      if (f.entries?.[entry.id]) f.entries[entry.id].seen = true;
    });
  }

  async plans() {
    return (await this.file("plans.json").read()) || { items: [] };
  }
  savePlans(p) {
    return this.file("plans.json").save(p);
  }

  async games() {
    return (await this.file("games.json").read()) || {};
  }
  saveGames(g) {
    return this.file("games.json").save(g);
  }

  /**
   * Every version of a template, oldest first. `kind`: "model" (the description template) or "sell" (sell offers).
   * Model templates from before templates/model/ (templates/vN.json) are read until moveOldTemplates() moves them.
   */
  async templates(kind = "model") {
    const read = async (path) => {
      const out = [];
      /** @type {any} the folder (lib.dom has no entries() on it) */
      let d = this.root;
      for (const seg of path.split("/")) d = await dir(d, seg);
      for await (const [name, h] of d.entries()) {
        if (h.kind === "file" && /^v\d+\.json$/.test(name)) out.push(await this.file(`${path}/${name}`).read());
      }
      return out.sort((a, b) => a.version - b.version);
    };
    const own = await read(`templates/${kind}`);
    return own.length || kind !== "model" ? own : read("templates");
  }
  saveTemplate(t, kind = "model") {
    return this.file(`templates/${kind}/v${t.version}.json`).save(t);
  }
  /** A section template (templates/sections/<kind>.json: "model"), or null before there is one. */
  sectionTemplate(kind = "model") {
    return this.file(`templates/sections/${kind}.json`).read();
  }
  saveSectionTemplate(t, kind = "model") {
    return this.file(`templates/sections/${kind}.json`).save(t);
  }
  /**
   * A copy of folders of the config folder (their files, as they are) in backups/<name>/ – before a change to many
   * files at once; a name ending in .json is one file. A copy already there isn't overwritten. -> how many files were
   * copied @param {string} name @param {string[]} folders e.g. ["models", "templates/model", "sell.json"]
   */
  async copyToBackups(name, folders) {
    let n = 0;
    for (const path of folders) {
      if (/\.json$/.test(path)) {
        const text = await this.file(path)
          .read()
          .then((v) => (v == null ? null : JSON.stringify(v, null, 2)));
        const to = await dir(await dir(this.root, "backups"), name);
        const there = await to.getFileHandle(path).then(
          () => true,
          () => false,
        );
        if (text === null || there) continue;
        await writeFile(to, path, text);
        n++;
        continue;
      }
      /** @type {any} the folder (lib.dom has no entries() on it) */
      let from = this.root;
      for (const seg of path.split("/")) from = await dir(from, seg);
      let to = await dir(await dir(this.root, "backups"), name);
      for (const seg of path.split("/")) to = await dir(to, seg);
      for await (const [file, h] of from.entries()) {
        if (h.kind !== "file") continue;
        const there = await to.getFileHandle(file).then(
          () => true,
          () => false,
        );
        if (there) continue;
        await writeFile(to, file, await (await /** @type {FileSystemFileHandle} */ (h).getFile()).text());
        n++;
      }
    }
    return n;
  }
  /** Moves model templates kept as templates/vN.json into templates/model/. -> the names moved. */
  async moveOldTemplates() {
    const root = await dir(this.root, "templates");
    const model = await dir(root, "model");
    const moved = [];
    for await (const [name, h] of root.entries()) {
      if (h.kind !== "file" || !/^v\d+\.json$/.test(name)) continue;
      const there = await model.getFileHandle(name).then(
        () => true,
        () => false,
      );
      if (!there) await writeFile(model, name, await (await /** @type {FileSystemFileHandle} */ (h).getFile()).text());
      moved.push(name);
    }
    for (const name of moved) {
      await root.removeEntry(name);
      this.files.delete(`templates/${name}`);
    }
    return moved;
  }

  /** Every model; files are read 8 at a time (a broken one is skipped with a warning). */
  async models() {
    const d = await dir(this.root, "models");
    const names = [];
    for await (const [name, h] of d.entries()) if (h.kind === "file" && name.endsWith(".json")) names.push(name);
    const out = [];
    for (let i = 0; i < names.length; i += 8) {
      const read = await Promise.all(
        names.slice(i, i + 8).map((name) =>
          this.file(`models/${name}`)
            .read()
            .catch((e) => console.warn("Skipping broken model file", name, e)),
        ),
      );
      out.push(...read.filter(Boolean));
    }
    return out;
  }
  /** A model has this id: its file exists (any tab may have created it) or this page moved it to trash. */
  async idTaken(id) {
    if (this.trashed.has(id)) return true;
    try {
      await (await dir(this.root, "models")).getFileHandle(`${id}.json`);
      return true;
    } catch {
      return false;
    }
  }
  model(id) {
    return this.file(`models/${id}.json`).read();
  }
  saveModel(m) {
    if (this.trashed.has(m.id)) return Promise.reject(new Error(`"${m.title || m.id}" was moved to trash: not saved.`));
    return this.file(`models/${m.id}.json`).save(m);
  }
  /** The tip codes of the models in trash/ (their links may still be out there). @returns {Promise<string[]>} */
  async trashedTipCodes() {
    const out = [];
    for await (const [name, h] of (await dir(this.root, "trash")).entries()) {
      if (h.kind !== "file" || !name.endsWith(".json")) continue;
      try {
        const { tipCode } = JSON.parse(await (await /** @type {FileSystemFileHandle} */ (h).getFile()).text());
        if (tipCode) out.push(tipCode);
      } catch {
        // a broken file in the trash has no code to keep
      }
    }
    return out;
  }
  /** Moves the model JSON to trash/ (recoverable by moving it back). */
  async trashModel(id) {
    const m = await this.model(id);
    if (!m) return;
    await writeFile(await dir(this.root, "trash"), `${id}-${Date.now()}.json`, json(m));
    await (await dir(this.root, "models")).removeEntry(`${id}.json`);
    this.trashed.add(id);
    this.files.delete(`models/${id}.json`);
  }

  async saveThumb(id, blob) {
    const d = await dir(this.root, "thumbs");
    await writeFile(d, `${id}.webp`, blob);
    await d.removeEntry(`${id}.jpg`).catch(() => {}); // the one from before WebP, if any
  }
  async thumb(id) {
    const d = await dir(this.root, "thumbs");
    for (const name of [`${id}.webp`, `${id}.jpg`]) {
      const fh = await d.getFileHandle(name).catch(() => null);
      if (fh) return fh.getFile();
    }
    return null;
  }
}

/* ---------- models folder (e.g. D:\3dPrints) ---------- */

export async function resolvePath(root, path) {
  let d = root;
  for (const seg of String(path || "")
    .split(/[\\/]/)
    .filter(Boolean))
    d = await d.getDirectoryHandle(seg);
  return d;
}

export async function listEntries(d) {
  const dirs = [];
  const files = [];
  for await (const [name, h] of d.entries()) (h.kind === "directory" ? dirs : files).push({ name, handle: h });
  const nat = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  return { dirs: dirs.sort(nat), files: files.sort(nat) };
}

/* ---------- publish jobs (read by the panel injected into the sites) ---------- */
// A job's files are kept one per key (`jobfile:<site>:<n>`) and the job itself (`job:<site>`) holds placeholders
// ({ jobFile: key, name, size }): IndexedDB copies each file from disk into its own storage, one at a time, so
// preparing a job never holds a model's files in memory. Files read back are disk-backed too.

const JOB_GROUPS = ["stl", "threeMf", "photos"];

/** The job's `files` with `fn` applied to each file, one at a time (groups, then the extra sets). */
async function mapJobFiles(files, fn) {
  if (!files) return files;
  const out = { ...files };
  for (const g of JOB_GROUPS) {
    out[g] = [];
    for (const f of files[g] || []) out[g].push(await fn(f));
  }
  out.extra = [];
  for (const x of files.extra || []) {
    const set = { ...x, files: [] };
    for (const f of x.files || []) set.files.push(await fn(f));
    out.extra.push(set);
  }
  return out;
}

const jobFileKeys = (job) => {
  const keys = [];
  const f = job?.files || {};
  for (const x of [...JOB_GROUPS.flatMap((g) => f[g] || []), ...(f.extra || []).flatMap((s) => s.files || [])])
    if (x?.jobFile) keys.push(x.jobFile);
  return keys;
};

/** Stores the job for a site (replacing the previous one and its files). */
export async function saveJob(site, job) {
  const old = await kvGet(`job:${site}`);
  let n = 0;
  const put = async (/** @type {File} */ f) => {
    const key = `jobfile:${site}:${n++}`;
    try {
      await kvSet(key, f);
    } catch {
      // a file Chrome won't store straight from disk: a copy in memory, this one file only
      await kvSet(key, new File([await f.arrayBuffer()], f.name, { type: f.type, lastModified: f.lastModified }));
    }
    return { jobFile: key, name: f.name, size: f.size, lastModified: f.lastModified, type: f.type };
  };
  const files = await mapJobFiles(job.files, put);
  await kvSet(`job:${site}`, { ...job, files, allFiles: undefined });
  const used = new Set(jobFileKeys({ files }));
  for (const key of jobFileKeys(old)) if (!used.has(key)) await kvSet(key, undefined);
}

/** The site's job with its files (or undefined). */
export async function loadJob(site) {
  const job = await kvGet(`job:${site}`);
  if (!job) return job;
  job.files = await mapJobFiles(job.files, async (p) => (p?.jobFile ? (await kvGet(p.jobFile)) || null : p));
  for (const g of JOB_GROUPS) if (job.files?.[g]) job.files[g] = job.files[g].filter(Boolean);
  return job;
}

/** Forgets the site's job and its files. */
export async function clearJob(site) {
  const job = await kvGet(`job:${site}`);
  for (const key of jobFileKeys(job)) await kvSet(key, undefined);
  await kvSet(`job:${site}`, undefined);
}
