// Photo editing and converting: the edit's geometry and colours, the files saved (the copies, a replaced original), what
// a model keeps about its photos, and what an update of a listing makes of them.
import test from "node:test";
import assert from "node:assert/strict";
import { memFolder } from "./helpers/mem-folder.js";
import {
  noEdit,
  isEdited,
  cropFor,
  dragCrop,
  outputSize,
  coverScale,
  colourTables,
} from "../extension/core/photo-edit.js";
import {
  savePhoto,
  removeCopy,
  typeFor,
  modelPhotosOf,
  offerPhotosOf,
  allPhotosOf,
  renamePhoto,
  setRecord,
  copyShared,
  needsWebp,
} from "../extension/features/models/photo-edits.js";
import { withEdits, EDITED_DIR } from "../extension/features/models/files.js";
import { diffFiles, siteDiff, carryPhoto } from "../extension/features/models/published.js";
import { withDefaults } from "../extension/app/settings.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);
const FRAME = { w: 4000, h: 3000 };

test("a crop of a shape is as large as it fits, in the middle", () => {
  assert.deepEqual(cropFor("4:3", FRAME), { x: 0, y: 0, w: 1, h: 1 });
  const c = cropFor("1:1", FRAME);
  near(c.w * FRAME.w, 3000);
  near(c.x, 0.125);
  const p = cropFor("3:4", FRAME);
  near((p.w * FRAME.w) / (p.h * FRAME.h), 3 / 4);
});

test("dragging a crop: it stays inside the picture and keeps its shape", () => {
  const moved = dragCrop({ x: 0.5, y: 0.5, w: 0.4, h: 0.4 }, "move", 1, -1, "free", FRAME);
  near(moved.x, 0.6);
  near(moved.y, 0);
  const free = dragCrop({ x: 0, y: 0, w: 1, h: 1 }, "e", -0.5, 0, "free", FRAME);
  assert.deepEqual(free, { x: 0, y: 0, w: 0.5, h: 1 });
  for (const by of ["nw", "ne", "sw", "se"])
    for (const d of [-0.9, -0.2, 0.2, 0.9]) {
      const c = dragCrop(cropFor("1:1", FRAME), by, d, d / 2, "1:1", FRAME);
      near((c.w * FRAME.w) / (c.h * FRAME.h), 1);
      assert.ok(c.x > -1e-9 && c.y > -1e-9 && c.x + c.w < 1 + 1e-9 && c.y + c.h < 1 + 1e-9, `${by} ${d}`);
    }
});

test("the finished size: at most the largest side, never enlarged, turned", () => {
  const size = (w, h, e) => {
    const s = outputSize(w, h, { ...noEdit(), ...e }, 2400);
    return [s.w, s.h];
  };
  assert.deepEqual(size(4000, 3000, {}), [2400, 1800]);
  assert.deepEqual(size(800, 600, {}), [800, 600]);
  assert.deepEqual(size(4000, 3000, { turn: 90 }), [1800, 2400]);
  assert.deepEqual(size(800, 600, { crop: { x: 0, y: 0, w: 0.5, h: 0.5 } }), [400, 300]);
  assert.equal(coverScale(4, 3, 0), 1);
  assert.ok(size(800, 600, { angle: 5 })[0] < 800); // (straightened: enlarged to fill, so fewer real pixels)
});

test("colours: nothing to do is null; brighter is brighter, warmer has more red than blue", () => {
  assert.equal(colourTables(noEdit()), null);
  assert.ok(colourTables({ ...noEdit(), brightness: 30 })[0][100] > 100);
  const [r, , b] = colourTables({ ...noEdit(), warmth: 50 });
  assert.ok(r[128] > 128 && b[128] < 128);
  assert.equal(isEdited(noEdit()), false);
  assert.equal(isEdited({ ...noEdit(), turn: 90 }), true);
});

/* ---------- files ---------- */

/** What the photos of a folder are written as, here: text with a type. */
const blob = (text, type) => Object.assign(new String(text), { size: text.length, type });
async function folder(names) {
  const dir = memFolder();
  for (const n of names) {
    const w = await (await dir.getFileHandle(n, { create: true })).createWritable();
    await w.write(`old ${n}`);
    await w.close();
  }
  return dir;
}
const namesIn = (d) => [...d.files.keys()].sort();

test("a copy: the original stays, the copy is used under the photo's name; saved again it replaces the copy", async () => {
  const dir = await folder(["a.jpg", "b.jpg"]);
  const edit = { ...noEdit(), turn: 90 };
  const one = await savePhoto(dir, { name: "a.jpg", blob: blob("new", "image/jpeg"), edit, mode: "copy" });
  assert.deepEqual(one, { name: "a.jpg", record: { file: "a.jpg", edit } });
  const two = await savePhoto(dir, {
    name: "a.jpg",
    blob: blob("newer", "image/webp"),
    edit,
    mode: "webp",
    record: one.record,
  });
  assert.equal(two.record.file, "a.webp");
  assert.deepEqual(namesIn(dir), ["a.jpg", "b.jpg"]);
  assert.deepEqual(namesIn(dir.dirs.get(EDITED_DIR)), ["a.webp"]);

  const list = [
    { name: "a.jpg", handle: await dir.getFileHandle("a.jpg") },
    { name: "b.jpg", handle: await dir.getFileHandle("b.jpg") },
  ];
  const shown = await withEdits(dir, list, { "a.jpg": two.record });
  assert.equal(shown[0].name, "a.jpg");
  assert.equal(await (await shown[0].handle.getFile()).text(), "newer");
  assert.equal(await (await shown[0].original.getFile()).text(), "old a.jpg");
  assert.equal(shown[1].edit, undefined);

  await removeCopy(dir, two.record);
  assert.equal(dir.dirs.has(EDITED_DIR), false);
  assert.equal((await withEdits(dir, list, { "a.jpg": two.record }))[0].handle, list[0].handle); // the copy's gone
});

test("a copy another model uses isn't written over", async () => {
  const dir = await folder(["a.jpg"]);
  const edit = noEdit();
  const one = await savePhoto(dir, { name: "a.jpg", blob: blob("x", "image/webp"), edit, mode: "webp" });
  const two = await savePhoto(dir, {
    name: "a.jpg",
    blob: blob("yy", "image/webp"),
    edit,
    mode: "webp",
    record: one.record,
    shared: true,
  });
  assert.equal(two.record.file, "a-2.webp");
  assert.deepEqual(namesIn(dir.dirs.get(EDITED_DIR)), ["a-2.webp", "a.webp"]);
});

test("replacing: the same name as WebP, the original gone; never over another photo; a failed write keeps the original", async () => {
  const dir = await folder(["a.jpg", "b.png", "b.webp"]);
  const go = (name, b) => savePhoto(dir, { name, blob: b, edit: noEdit(), mode: "replace" });
  assert.deepEqual(await go("a.jpg", blob("n", "image/webp")), { name: "a.webp", record: null });
  assert.equal((await go("b.png", blob("n", "image/webp"))).name, "b-2.webp");
  assert.deepEqual(namesIn(dir), ["a.webp", "b-2.webp", "b.webp"]);
  assert.equal(dir.files.get("b.webp"), "old b.webp");

  const short = await folder(["c.jpg"]);
  const cut = Object.assign(new String("abc"), { size: 99, type: "image/webp" });
  await assert.rejects(savePhoto(short, { name: "c.jpg", blob: cut, edit: noEdit(), mode: "replace" }));
  assert.ok(short.files.has("c.jpg"));
});

test("the format kept: the original's only with copies in its format", () => {
  assert.equal(typeFor("copy", "image/png"), "image/png");
  assert.equal(typeFor("webp", "image/jpeg"), "image/webp");
  assert.equal(typeFor("replace", "image/jpeg"), "image/webp");
  assert.deepEqual(withDefaults({ photoEdits: { sell: "webp" } }).photoEdits, { models: "copy", sell: "webp" });
});

/* ---------- what a model keeps ---------- */

test("a replaced photo keeps its place, being left out, the cover and its copy", () => {
  const f = {
    folder: "G",
    photosDir: "p",
    photoOrder: ["b.jpg", "a.jpg"],
    photoExcluded: ["a.jpg"],
    coverPhoto: "a.jpg",
  };
  const p = modelPhotosOf(f);
  setRecord(p, "a.jpg", { file: "a.webp", edit: noEdit() });
  assert.equal(renamePhoto(p, "a.jpg", "a.webp"), true);
  assert.deepEqual([f.photoOrder, f.photoExcluded, f.coverPhoto], [["b.jpg", "a.webp"], ["a.webp"], "a.webp"]);
  assert.deepEqual(Object.keys(f.photoEdits), ["a.webp"]);
  assert.equal(renamePhoto(p, "zz.jpg", "zz.webp"), false);
  const offer = offerPhotosOf({ folder: "G/p", edits: { "x.jpg": { file: "a.webp" } } });
  assert.equal(copyShared([offer], p, "a.webp"), true);
  assert.equal(copyShared([offer], p, "b.webp"), false);
});

test("all of a model's photos: its folder's and its extra sets', each once", () => {
  const files = {
    folder: "G",
    photosDir: "p",
    extraSets: [{ photosDir: "v1" }, { photosDir: "" }, { photosDir: "p" }],
  };
  assert.deepEqual(
    allPhotosOf(files).map((x) => x.folder),
    ["G/p", "G/v1"],
  );
  assert.equal(needsWebp({ name: "a.jpg", handle: { name: "a.jpg" } }), true);
  assert.equal(needsWebp({ name: "a.jpg", handle: { name: "a.webp" } }), false);
  assert.equal(needsWebp({ name: "a.gif", handle: { name: "a.gif" } }), false);
});

/* ---------- updates ---------- */

test("a photo in another format is the same photo: only converted, nothing to upload; edited, changed", () => {
  const had = [{ name: "a.jpg", size: 9, hash: "h1" }];
  const model = { published: { printables: { files: { photos: [...had] } }, forum: {} } };
  assert.deepEqual(diffFiles([{ name: "a.webp", size: 5, hash: "h2" }], had).changed, ["a.webp"]);
  carryPhoto(model, { hash: "h1" }, { name: "a.webp", size: 5, hash: "h2" });
  const now = model.published.printables.files.photos;
  assert.deepEqual(diffFiles([{ name: "a.webp", size: 5, hash: "h2" }], now).unchanged, ["a.webp"]);

  const site = [{ name: "a.jpg" }, { name: "b.jpg" }];
  const local = [
    { name: "a.webp", time: "2026-12-20T00:00:00Z" },
    { name: "b.jpg", time: "2026-12-20T00:00:00Z" },
  ];
  const opts = { photos: true, since: "2026-12-01T00:00:00Z" };
  assert.deepEqual(siteDiff(local, site, { ...opts, edited: [] }).added, []);
  assert.deepEqual(siteDiff(local, site, { ...opts, edited: ["b.jpg"] }).changed, ["b.jpg"]);
});
