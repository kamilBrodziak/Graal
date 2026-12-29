// Backups of the config folder (core/data/backups.js): what a backup holds, which ones stay, putting one back, and the
// older kind (a folder of copies per file) turned into ZIPs. The ZIPs themselves: core/zip.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  backup,
  kept,
  readName,
  stampOf,
  listBackups,
  restoreBackup,
  convertOldBackups,
} from "../extension/core/data/backups.js";
import { JsonFile } from "../extension/core/data/json-file.js";
import { ConfigStore } from "../extension/core/data/store.js";
import { crc32, makeZip, pack, zipFiles } from "../extension/core/zip.js";
import { maybeAnimated } from "../extension/core/image.js";
import { memFolder } from "./helpers/mem-folder.js";

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const bytes = (text) => new TextEncoder().encode(text);

/** Puts a file into an in-memory folder. */
async function put(root, path, value) {
  const dirs = path.split("/");
  const name = dirs.pop();
  let d = root;
  for (const x of dirs) d = await d.getDirectoryHandle(x, { create: true });
  d.files.set(name, typeof value === "string" ? value : JSON.stringify(value));
}
const zips = (root) => [...(root.dirs.get("backups")?.files.keys() || [])].sort();
/** A backup's files: path -> its JSON. */
async function inside(root, name) {
  const files = await zipFiles(root.dirs.get("backups").files.get(name), { check: true });
  return Object.fromEntries([...files].map(([p, b]) => [p, JSON.parse(new TextDecoder().decode(b))]));
}

test("a ZIP made reads back the same; a damaged one is refused", async () => {
  assert.equal(crc32(bytes("123456789")), 0xcbf43926);
  const files = new Map([
    ["bgg.json", await pack(bytes('{"name":"Zażółć"}'))],
    ["models/a.json", await pack(bytes("x".repeat(5000)))],
    ["models/ż.json", await pack(bytes(""))],
  ]);
  const zip = makeZip(files);
  assert.ok(zip.length < 1000, "compressed");
  const back = await zipFiles(zip, { check: true });
  assert.deepEqual([...back.keys()], ["bgg.json", "models/a.json", "models/ż.json"]);
  assert.equal(new TextDecoder().decode(back.get("bgg.json")), '{"name":"Zażółć"}');
  assert.equal(back.get("models/a.json").length, 5000);
  zip[14] ^= 1; // the first file's own header: the directory's checksum is the one that counts
  await zipFiles(zip, { check: true });
  zip[zip.length - 22 - 46 - bytes("models/ż.json").length + 16] ^= 1; // near the end: the last file's checksum there
  await assert.rejects(zipFiles(zip, { check: true }));
});

test("a backup holds every JSON file but the log, practice pages, thumbnails, trash and earlier backups", async () => {
  const root = memFolder();
  assert.equal(await backup(root), "", "nothing to back up yet");
  for (const p of [
    "bgg.json",
    "models/a.json",
    "templates/sections/model.json",
    "logs/l.json",
    "training/t.json",
    "trash/x.json",
  ])
    await put(root, p, { p });
  await put(root, "thumbs/a.webp", "picture");
  await put(root, "photo.jpg", "picture");
  await put(root, "backups/before-section-templates/models/a.json", {});
  const name = await backup(root, { now: Date.parse("2026-11-30T10:00:00Z") });
  assert.equal(name, "2026-11-30T10-00-00.zip");
  assert.deepEqual(Object.keys(await inside(root, name)).sort(), [
    "bgg.json",
    "models/a.json",
    "templates/sections/model.json",
  ]);
});

test("a save backs up what was there before it, at most every 10 minutes; Back up now doesn't wait", async () => {
  const root = memFolder();
  const f = new JsonFile(root, "bgg.json", { backups: true });
  await f.save({ v: 1 });
  assert.deepEqual(zips(root), [], "nothing was there before the first save");
  await f.save({ v: 2 });
  await f.save({ v: 3 });
  assert.equal(zips(root).length, 1);
  assert.deepEqual(await inside(root, zips(root)[0]), { "bgg.json": { v: 1 } });
  const now = Date.now();
  assert.equal(await backup(root, { now: now + 5 * MIN }), "", "too soon");
  assert.match(await backup(root, { now: now + 6 * MIN, kind: "manual", every: 0 }), /-manual\.zip$/);
  assert.match(await backup(root, { now: now + 17 * MIN }), /\.zip$/);
  // another page's: this one hasn't seen it, the folder says when it was
  const other = { ...root };
  assert.equal(await backup(other, { now: now + 18 * MIN }), "");
});

test("a backup that fails doesn't stop the save", async () => {
  const root = memFolder();
  const f = new JsonFile(root, "bgg.json", { backups: true });
  await f.save({ v: 1 });
  const get = root.getDirectoryHandle;
  root.getDirectoryHandle = async (name, o) => {
    if (name === "backups") throw new Error("disk full");
    return get(name, o);
  };
  const warn = console.warn;
  console.warn = () => {};
  await f.save({ v: 2 }).finally(() => (console.warn = warn));
  assert.deepEqual(JSON.parse(root.files.get("bgg.json")), { v: 2 });
});

/** Backups made one after another the way Graal does (each time pruned), at these times. -> the times left */
function lived(times) {
  let list = [];
  for (const at of times) {
    list.push(readName(`${stampOf(new Date(at))}.zip`));
    const stay = kept(list);
    list = list.filter((b) => stay.has(b.name));
  }
  return list.map((b) => b.at);
}
const noon = new Date(2025, 0, 1, 12).getTime(); // (this computer's time, whatever its zone)

test("which backups stay: a busy day takes no older ones' places", () => {
  const before = Array.from({ length: 9 }, (_, i) => noon + i * DAY);
  const busy = Array.from({ length: 40 }, (_, i) => noon + 9 * DAY + i * 10 * MIN);
  const left = lived([...before, ...busy]);
  for (const at of before) assert.ok(left.includes(at), "each day before it still has its backup");
  assert.ok(left.includes(busy[0]), "the busy day's first: what was there before its changes");
  assert.deepEqual(left.slice(-5), busy.slice(-5), "and the newest 5");
  assert.equal(left.length, 9 + 1 + 5);
});

test("which backups stay: counted in days used, so a break or rare use loses nothing", () => {
  const monthly = Array.from({ length: 11 }, (_, i) => new Date(2023, i * 2, 10, 12).getTime());
  assert.deepEqual(lived(monthly), monthly, "every other month: all of them, nearly two years back");
  const daily = Array.from({ length: 800 }, (_, i) => new Date(2023, 0, 1 + i, 12).getTime());
  const left = lived(daily);
  assert.ok(left.length <= 37, `at most 37 (${left.length})`);
  assert.ok(daily.at(-1) - left[0] > 330 * DAY, "every day for two years: still about a year back");
  assert.deepEqual(left.slice(-10), daily.slice(-10));
});

test("which backups stay: yours and the ones made before restoring aren't pushed out by the automatic ones", () => {
  const list = [
    readName(`${stampOf(new Date(noon + MIN))}-manual.zip`),
    readName(`${stampOf(new Date(noon + 2 * MIN))}-before-restore.zip`),
    ...Array.from({ length: 30 }, (_, i) => readName(`${stampOf(new Date(noon + (i + 1) * 10 * MIN))}.zip`)),
  ];
  const stay = kept(list);
  assert.ok(stay.has(list[0].name) && stay.has(list[1].name));
  assert.equal(readName("notes.zip"), null);
  assert.equal(readName("2026-11-30T10-00-00.json"), null);
});

test("restoring: every file as it was, what was added since goes, and it can be undone", async () => {
  const root = memFolder();
  await put(root, "bgg.json", { v: "old" });
  await put(root, "models/a.json", { id: "a", v: "old" });
  await put(root, "models/deleted.json", { id: "deleted" });
  const name = await backup(root, { now: Date.now() - DAY });
  await put(root, "bgg.json", { v: "new" });
  await put(root, "models/new.json", { id: "new" });
  await put(root, "logs/l.json", { kept: true });
  root.dirs.get("models").files.delete("deleted.json");
  const store = new ConfigStore(root);
  const done = await store.restoreBackup(name);
  assert.equal(done.restored, 3);
  assert.equal(done.removed, 1);
  assert.equal(
    JSON.parse(
      await (await (await root.getFileHandle("bgg.json")).getFile())
        .arrayBuffer()
        .then((b) => new TextDecoder().decode(b)),
    ).v,
    "old",
  );
  assert.deepEqual([...root.dirs.get("models").files.keys()].sort(), ["a.json", "deleted.json"]);
  assert.ok(root.dirs.get("logs").files.has("l.json"));
  // undone: the backup made just before
  assert.equal((await store.backups())[0].name, done.before);
  await store.restoreBackup(done.before);
  assert.deepEqual([...root.dirs.get("models").files.keys()].sort(), ["a.json", "new.json"]);
});

test("restoring a damaged backup changes nothing", async () => {
  const root = memFolder();
  await put(root, "bgg.json", { v: "old" });
  const name = await backup(root);
  const zip = root.dirs.get("backups").files.get(name);
  zip[30 + "bgg.json".length + 3] ^= 0xff;
  await put(root, "bgg.json", { v: "new" });
  await assert.rejects(restoreBackup(root, name));
  assert.equal(JSON.parse(root.files.get("bgg.json")).v, "new");
  assert.equal(zips(root).length, 1);
});

/** Copies of the older kind: bgg.json changed on three days, a model on one, a deleted model, orders never. */
async function oldFolder() {
  const root = memFolder();
  await put(root, "bgg.json", { v: "now" });
  await put(root, "orders.json", { v: "now" });
  await put(root, "models/a.json", { v: "now" });
  await put(root, "backups/bgg.json/2026-12-01T10-00-00.json", { v: 1 });
  await put(root, "backups/bgg.json/2026-12-03T10-00-00.json", { v: 2 });
  await put(root, "backups/bgg.json/2026-12-05T10-00-00.json", { v: 3 });
  await put(root, "backups/models__a.json/2026-12-03T10-00-05.json", { v: "a before the 3rd" });
  await put(root, "backups/models__gone.json/2026-12-03T10-00-07.json", { v: "gone" });
  await put(root, "backups/before-section-templates/models/a.json", { v: "copy" });
  return root;
}

test("the older backups become ZIPs: every file as it was at each time, the old copies removed after", async () => {
  const root = await oldFolder();
  const done = await convertOldBackups(root);
  assert.equal(done.backups, 3);
  assert.equal(done.copies, 5);
  const names = zips(root);
  assert.deepEqual(names, [
    "2026-12-01T10-00-00-converted.zip",
    "2026-12-03T10-00-00-converted.zip",
    "2026-12-05T10-00-00-converted.zip",
  ]);
  const gone = { "models/gone.json": { v: "gone" } };
  const a = { "models/a.json": { v: "a before the 3rd" } };
  assert.deepEqual(await inside(root, names[0]), { "bgg.json": { v: 1 }, ...a, ...gone, "orders.json": { v: "now" } });
  assert.deepEqual(await inside(root, names[1]), { "bgg.json": { v: 2 }, ...a, ...gone, "orders.json": { v: "now" } });
  assert.deepEqual(await inside(root, names[2]), {
    "bgg.json": { v: 3 },
    "models/a.json": { v: "now" },
    "orders.json": { v: "now" },
  });
  assert.deepEqual([...root.dirs.get("backups").dirs.keys()], ["before-section-templates"], "other folders stay");
  assert.equal(await convertOldBackups(root), null, "once");
  assert.equal((await listBackups(root)).length, 3);
});

test("converting that fails half-way leaves the old copies and no ZIPs; the next time does it", async () => {
  const root = await oldFolder();
  const dir = root.dirs.get("backups");
  const get = dir.getFileHandle;
  dir.getFileHandle = async (name, o) => {
    if (name.startsWith("2026-12-05")) throw new Error("disk full");
    return get(name, o);
  };
  await assert.rejects(convertOldBackups(root), /disk full/);
  assert.deepEqual(zips(root), []);
  assert.equal(dir.dirs.get("bgg.json").files.size, 3);
  dir.getFileHandle = get;
  assert.equal((await convertOldBackups(root)).backups, 3);
});

test("converting stopped while removing the old copies goes on removing, and makes no ZIPs from what's left", async () => {
  const root = await oldFolder();
  const dir = root.dirs.get("backups");
  const remove = dir.removeEntry;
  dir.removeEntry = async (name) => {
    if (name === "models__a.json") throw new Error("closed");
    return remove(name);
  };
  await assert.rejects(convertOldBackups(root), /closed/);
  dir.removeEntry = remove;
  const made = zips(root).filter((n) => n.endsWith(".zip"));
  const first = await inside(root, made[0]);
  assert.equal(await convertOldBackups(root), null);
  assert.deepEqual(zips(root), made);
  assert.deepEqual(await inside(root, made[0]), first);
  assert.deepEqual([...dir.dirs.keys()], ["before-section-templates"]);
});

test("the file every profile shares backs up alone, not the profiles beside it", async () => {
  const graal = memFolder();
  await put(graal, "profiles/Jan/bgg.json", { v: 1 });
  await put(graal, "rates.json", { r: 1 });
  await put(graal, "backups/rates.json/2026-12-03T10-00-00.json", { r: 0 });
  const profile = graal.dirs.get("profiles").dirs.get("Jan");
  const store = new ConfigStore(profile, { shared: graal });
  await store.convertBackups();
  assert.deepEqual(await inside(graal, "2026-12-03T10-00-00-converted.zip"), { "rates.json": { r: 0 } });
  const r = await store.rates();
  r.r = 2;
  await store.saveRates(r);
  assert.deepEqual(await inside(graal, zips(graal).at(-1)), { "rates.json": { r: 1 } });
});

test("a picture that moves isn't made into a still one", () => {
  assert.equal(maybeAnimated(bytes("GIF89a…")), true);
  const webp = (flags) => Uint8Array.from([...bytes("RIFF0000WEBPVP8X0000"), flags, 0, 0, 0]);
  assert.equal(maybeAnimated(webp(2)), true);
  assert.equal(maybeAnimated(webp(16)), false);
  assert.equal(maybeAnimated(bytes(".PNG....IHDR....acTL....IDAT")), true);
  assert.equal(maybeAnimated(bytes(".PNG....IHDR....IDAT....acTL")), false);
  assert.equal(maybeAnimated(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), false);
});
