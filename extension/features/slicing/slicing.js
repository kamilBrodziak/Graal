// Slice: the exact grams of your models' 3MFs from the slicer installed on this computer (Bambu Studio, OrcaSlicer,
// PrusaSlicer). An extension can't start a program, but it can save a small script and open it: that script (slice.bat)
// only finds the slicers and starts them on the copies Graal puts in its own folder's `slicing/`; what to slice, how many
// at once and reading what came back is done here. Each model's figures are written as its files are done
// (`files.sliced[<3mf>]`: { sig, at, slicer, grams | total, missing, errors, log }). `sl` is the progress, for the
// buttons and the list of errors.
import { toRaw } from "../../core/vendor/reactivity.js";
import { toast } from "../../core/ui/dom.js";
import { load } from "../../core/ui/component/component.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { permissionOf } from "../../core/data/store.js";
import { newId } from "../../core/id.js";
import { state, modelDir, modelTemplate, saveModel } from "../../app/state.js";
import { featuresOf } from "../../app/features.js";
import { rs } from "../../app/reactive-state.js";
import { persist } from "../settings/settings-data.js";
import { analyze, filesSignature, readAs, sigOf, unslicedIn } from "../models/files.js";
import { applyAnalysis } from "../models/analysis.js";
import { followSupports } from "../models/supports.js";
import { read3mf } from "../models/threemf.js";
import { openZip } from "../models/zip.js";
import { mp, savedQuietly } from "../models/model-data.js";
import { densityOf } from "../filaments/filaments.js";
import { canSlice, sl } from "./progress.js";
import { readText, sign, write } from "./exchange.js";
import { dropScript, openScript, scriptText, startScript, takeScript, tidyScripts } from "./script.js";
import {
  SLICERS,
  busyShare,
  mostAtOnce,
  oldOrca,
  oneBed,
  overEdge,
  pickSlicer,
  prusaIni,
  readReady,
  readRuns,
} from "./slicers.js";

const labels = await moduleLabels(import.meta.url);

export { canSlice, sl, sign, readText, startScript };

const DIR = "slicing";
/**
 * How long the script may take to say it's there (it may look for the folder), ms; to say nothing after that, and to slice
 * one: in seconds counted while the computer is awake.
 */
const START = 4 * 60_000;
const SILENT = 30;
const LONG = 25 * 60;
/** Free memory another slicer needs to start beside the others, bytes; how busy the processor may be then. */
const ROOM = 3.5 * 2 ** 30;
const BUSY = 0.8;

/** The model as it's held now: the page's own when it's open there (it saves itself), else the loaded one. */
export const pageHas = (id) => mp.model?.id === id && location.hash.startsWith("#/model/");
export const held = (id) => (pageHas(id) ? mp.model : state.models.find((m) => m.id === id));

/** The 3MFs of a model to slice: { name, file, handle }. */
async function toSlice(model, { ask = false, failed = false } = {}) {
  const files = toRaw(model).files;
  if (!files?.folder || !files.threeMf?.length) return [];
  return unslicedIn(await modelDir(toRaw(files), ask), toRaw(files), { failed });
}

/** How many 3MFs of these models changed since they were sliced; a folder that can't be read now counts none. */
export async function countToSlice(models, opts = {}) {
  if (!canSlice) return 0;
  let n = 0;
  for (const m of models) n += (await toSlice(m, opts).catch(() => [])).length;
  return n;
}

/** The files a slicer couldn't (fully) slice: [{ id, model, file, slicer, errors, log }]. */
export const failuresOf = (models) =>
  models.flatMap((m) =>
    Object.entries(m.files?.sliced || {})
      .filter(([name, r]) => r.errors && m.files.threeMf?.includes(name))
      .map(([file, r]) => ({ ...r, id: m.id, model: m.title || m.id, file, slicer: SLICERS[r.slicer] || "" })),
  );

const dropDir = () => state.rootHandle.removeEntry(DIR, { recursive: true }).catch(() => {});

/** One run at a time, over all of Graal's tabs; a closed tab lets go of it. */
const LOCK = "mg-slicing";

/**
 * What a run that was cut off left (Graal or Chrome closed): its copies – without them its script ends too – and the
 * script. Not while another tab slices.
 */
async function tidy() {
  await dropDir();
  await tidyScripts();
}
if (canSlice && chrome.downloads?.search)
  navigator.locks
    .request(LOCK, { ifAvailable: true }, (lock) => lock && state.rootHandle && tidy())
    .catch((err) => console.warn("Graal: tidying after slicing", err));

/* ---------- a run ---------- */

/** What the slicer is given of a file: { slicer, savedBy, plates, bed, ini } or { error }. */
async function prepare(file, installed) {
  const info = await read3mf(file);
  if (info.filamentGrams) return { inFile: true };
  if (!info.settings) return { error: labels.noSettings };
  const slicer = pickSlicer(info.savedBy, Object.keys(installed), state.settings.slicer);
  if (!slicer)
    return { error: format(labels.noneFor, { slicer: SLICERS[info.savedBy] || Object.values(SLICERS).join(", ") }) };
  const instances = await info.instances();
  const plates = [...new Set(instances.map((x) => x.plate))].sort((a, b) => a - b);
  if (!plates.length) return { error: labels.nothingOn };
  const job = { slicer, savedBy: info.savedBy, plates, bed: 0, ini: "", over: [] };
  if (info.savedBy !== "prusa" && info.bedSize)
    job.over = overEdge(instances, info.bedSize, Math.max(info.plates, ...plates));
  if (slicer === "prusa" && info.savedBy !== "prusa") {
    const bed = oneBed(Math.max(info.plates, ...plates), Math.max(...(info.bedSize || [256, 256])));
    job.bed = Math.ceil(bed / 2);
    job.ini = prusaIni(info.settings, bed);
  }
  return job;
}

/** Asks the script for a run: all the plates (0) or one. */
const ask = (dir, n, { slicer, bed }, plate) => sign(dir, `${n}.${slicer}.${plate}.${bed}.go`);

/** What a run left (slicers.js Run), null while it's going. */
async function runOf(dir, n, plate) {
  const exit = await readText(dir, `${n}.${plate}.exit.txt`);
  if (exit === null) return null;
  const run = { plate, exit: Number(exit) || 0, error: "", info: "", used: "", log: "" };
  const said = await readText(dir, `${n}.${plate}.result.json`);
  if (said && run.exit) run.error = said.match(/"error_string"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1] || "";
  const sliced = await dir.getFileHandle(`${n}.${plate}.sliced.3mf`).catch(() => null);
  if (sliced) run.info = (await (await openZip(await sliced.getFile())).text("Metadata/slice_info.config")) || "";
  run.used = (await readText(dir, `${n}.${plate}.grams.txt`))?.match(/= *(.+)/)?.[1].trim() || "";
  if (run.exit || !(run.info || run.used)) {
    const lines = ((await readText(dir, `${n}.${plate}.log.txt`)) || "").split(/\r?\n/).filter((l) => l.trim());
    run.log = lines.slice(-12).join("\n");
    if (run.exit && !run.error) run.error = lines.at(-1) || "";
  }
  for (const f of ["sliced.3mf", "result.json", "log.txt", "grams.txt", "exit.txt"])
    await dir.removeEntry(`${n}.${plate}.${f}`).catch(() => {});
  return run;
}

/** Whether the computer has room for another slicer beside the ones running (Chrome tells how busy it is). */
function roomWatch() {
  let before = null;
  let busy = 0;
  return async (running, since) => {
    const cpu = await chrome.system?.cpu?.getInfo().catch(() => null);
    if (cpu && before) busy = busyShare(before, cpu);
    before = cpu;
    if (!running) return true;
    if (Date.now() - since < 4000) return false;
    // Graal not loaded again since it asked for these permissions: how busy it is isn't known, so half as many
    if (!cpu || !chrome.system.memory) return running < Math.ceil(mostAtOnce(navigator.hardwareConcurrency) / 2);
    if (running >= mostAtOnce(cpu.numOfProcessors) || busy > BUSY) return false;
    return (await chrome.system.memory.getInfo()).availableCapacity > ROOM;
  };
}

/** Writes what was found into the model and reads its files again with it. */
export async function apply(id, found) {
  const model = toRaw(held(id));
  if (!model) return;
  const { folder } = model.files;
  const withFound = (f) =>
    Object.fromEntries(Object.entries({ ...f.sliced, ...found }).filter(([name]) => f.threeMf.includes(name)));
  const files = { ...toRaw(model.files), sliced: withFound(toRaw(model.files)) };
  const dir = await modelDir(files);
  const on = featuresOf(state.settings).slicing;
  const r = await analyze(dir, readAs(files, on), () => {}, densityOf(state.settings.filaments, model));
  const sig = await filesSignature(dir, files);
  // all of the change at once, no await in between: the open model's page would take a part of it for your edit
  const now = held(id);
  if (!now || now.files.folder !== folder) return;
  now.files.sliced = withFound(toRaw(now.files));
  applyAnalysis(now, r, sig, on);
  followSupports(now, toRaw(modelTemplate() || {}));
  await (pageHas(id) ? savedQuietly() : saveModel(toRaw(now), { touch: false }));
}

let asking = false;

/** What slicing does on your computer, and whether to: asked until you say not to (Settings › Materials). -> true to go on */
async function askToSlice(presets) {
  if (!state.settings.sliceAsk) return true;
  if (asking) return false;
  asking = true;
  try {
    await load(new URL("./components/sliceDialog/sliceDialog.js", import.meta.url));
    const dialog = Object.assign(document.createElement("g-slice-dialog"), {
      script: await scriptText(),
      presets,
      kept: !!state.settings.sliceKeep,
      folder: state.rootHandle.name,
    });
    const answer = await new Promise((resolve) => {
      dialog.addEventListener("answer", (e) => resolve(e.detail));
      document.body.append(dialog);
    });
    dialog.remove();
    if (answer === "always") {
      rs.settings.sliceAsk = false;
      persist();
    }
    return !!answer;
  } finally {
    asking = false;
  }
}

/** Slices the 3MFs of these models that changed since they were (from a click). failed: also ones that couldn't be. */
export const sliceModels = (models, opts = {}) => withScript(models, (run) => slice(run, models, opts));

/**
 * What the script is started for (from a click): `work` gets { dir (the folder both sides use), slicers (the ones found),
 * second() (a second passed), alive() (throws once the script's window is gone) }. -> what it returns; null when it
 * didn't start or ended early (sl.problem). presets: it reads them.
 */
export async function withScript(models, work, { presets = false } = {}) {
  const ids = models.map((m) => m.id);
  if (sl.running || !canSlice || !featuresOf(state.settings).slicing) return null;
  // the pages are new, but Chrome still runs Graal as it was loaded: without the permission to save and open the script
  if (!chrome.downloads?.open) return unable(ids, labels.reloadGraal);
  if (!(await askToSlice(presets)) || sl.running) return null;
  return navigator.locks.request(LOCK, { ifAvailable: true }, (lock) =>
    lock ? session(models, work, presets) : unable(ids, labels.otherTab),
  );
}

/** Why it didn't start. */
function unable(ids, problem) {
  Object.assign(sl, { ids, problem });
  return null;
}

async function session(models, work, presets) {
  Object.assign(sl, {
    running: true,
    doing: presets ? "presets" : "",
    done: 0,
    all: 0,
    now: 0,
    slow: !chrome.system?.cpu,
    stop: false,
    waiting: "",
    problem: "",
    ids: models.map((m) => m.id),
  });
  const job = newId("s");
  let dir = null;
  let result = null;
  const tick = new Worker(new URL("./tick.js", import.meta.url));
  const second = () => new Promise((r) => tick.addEventListener("message", r, { once: true }));
  try {
    // the permission first: Chrome asks only right after a click
    if (state.modelsRoot && models.some((m) => m.files?.folder && !m.files.folderRef))
      await permissionOf(state.modelsRoot, true);
    // left from a run that was cut off
    await dropDir();
    // a folder of its own: a slicer still finishing from a run cut off can't answer in this one's place
    dir = await (
      await state.rootHandle.getDirectoryHandle(DIR, { create: true })
    ).getDirectoryHandle(job, { create: true });
    await takeScript(job);
    await openScript();

    const from = Date.now();
    let ready = null;
    while (!ready && !sl.stop) {
      await second();
      ready = readReady(await readText(dir, "ready.txt"));
      if (!sl.waiting && Date.now() - from > START) throw new Error(labels.notStarted);
    }
    if (!ready) return null;
    sl.waiting = "";
    await chrome.storage.local.set({ slicingFolder: ready.root });
    let silent = 0;
    let beat = "";
    const alive = async () => {
      await sign(dir, "here").catch(() => {}); // (the script may be taking the last one away)
      const now = await readText(dir, "alive.txt");
      if (now && now !== beat) [beat, silent] = [now, 0];
      if (++silent > SILENT || (await readText(dir, "closed.txt"))) throw new Error(labels.windowClosed);
    };
    result = await work({ dir, slicers: ready.slicers, second, alive });
  } catch (err) {
    console.error("Graal: slice", err);
    sl.problem = err.message;
  } finally {
    // the script ends at `end`; its files go once it has
    if (dir) await sign(dir, "end").catch(() => {});
    for (let i = 0; dir && i < 4; i++) {
      await second();
      if (await readText(dir, "closed.txt")) break;
    }
    tick.terminate();
    await dropDir();
    await dropScript();
    Object.assign(sl, { running: false, doing: "", waiting: "" });
    sl.rev++;
  }
  return result;
}

/** Slices these models' 3MFs that changed, with the script running (withScript). */
export async function slice({ dir, slicers, second, alive }, models, { failed = false } = {}) {
  Object.assign(sl, { doing: "", done: 0, all: 0 }); // (an update before it counted its own)
  let saves = Promise.resolve();
  if (!Object.keys(slicers).length)
    throw new Error(format(labels.noSlicer, { names: Object.values(SLICERS).join(", ") }));

  const work = [];
  const left = new Map(); // a model's files still being sliced
  const found = new Map(); // what's known about them so far
  for (const m of models) {
    const list = await toSlice(m, { ask: true, failed }).catch((err) => (console.error("Graal: slice", m.id, err), []));
    for (const x of list) work.push({ id: m.id, n: work.length + 1, ...x });
    if (list.length) [left.set(m.id, list.length), found.set(m.id, {})];
  }
  sl.all = work.length;

  // a file is done (rec: what to keep of it), or isn't going to be (stopped: `skipped`)
  const settle = async (it, rec, skipped = false) => {
    if (rec) found.get(it.id)[it.name] = { sig: sigOf(it.file), at: new Date().toISOString(), ...rec };
    if (!skipped) sl.done++;
    left.set(it.id, left.get(it.id) - 1);
    if (left.get(it.id) || (skipped && !Object.keys(found.get(it.id)).length)) return;
    // one after another, beside the slicing: the next file doesn't wait for it
    saves = saves
      .then(() => apply(it.id, found.get(it.id)))
      .catch((err) => console.error("Graal: slice", it.id, err))
      .then(() => sl.rev++);
  };
  const failed1 = (text) => ({ errors: [{ plate: 0, text }] });
  const queue = [...work];
  const running = new Map(); // by number: { it, job, plate, left (plates to try on their own), runs, took }
  const room = roomWatch();
  let last = 0;
  try {
    while (queue.length || running.size) {
      // stopped: what's being sliced is finished and kept, the rest waits for another time
      if (sl.stop) for (const it of queue.splice(0)) await settle(it, null, true);
      if (queue.length && (await room(running.size, last))) {
        const it = queue.shift();
        try {
          it.file = await it.handle.getFile(); // as it is now: you may have saved it since the run began
          const job = await prepare(it.file, slicers);
          if (!job.slicer) {
            await settle(it, job.error ? failed1(job.error) : null);
            continue;
          }
          await write(dir, `${it.n}.3mf`, it.file);
          if (job.ini) await write(dir, `${it.n}.ini`, job.ini);
          await ask(dir, it.n, job, 0);
          last = Date.now();
          running.set(it.n, { it, job, plate: 0, left: null, runs: [], took: 0 });
        } catch (err) {
          await settle(it, failed1(err.message));
        }
      }
      for (const [n, r] of [...running]) {
        const { it, job } = r;
        let run = await runOf(dir, n, r.plate);
        const late = !run && ++r.took > LONG;
        if (late) run = { plate: r.plate, exit: 1, error: labels.late };
        if (!run) continue;
        r.runs.push(run);
        // one plate stops the whole file: each on its own then
        if (!r.left) r.left = run.exit && !late && job.slicer !== "prusa" ? [...job.plates] : [];
        if (r.left.length) {
          r.plate = r.left.shift();
          r.took = 0;
          await ask(dir, n, job, r.plate);
          continue;
        }
        running.delete(n);
        if (!late) await dir.removeEntry(`${n}.3mf`).catch(() => {});
        const rec = readRuns(r.runs, { slicer: job.slicer, savedBy: job.savedBy, noOutput: labels.noOutput });
        for (const e of rec.errors || []) {
          const over = job.over.filter((o) => o.plate === e.plate);
          if (over.length)
            e.text = `${over.map((o) => format(labels.overEdge, { name: o.name, mm: o.by })).join(" ")} (${e.text})`;
        }
        if (rec.errors && job.slicer === "orca" && oldOrca(slicers.orca))
          rec.errors.push({ plate: 0, text: labels.oldOrca });
        await settle(it, { slicer: job.slicer, ...rec });
      }
      sl.now = running.size;
      if (!running.size) continue;
      await alive();
      await second();
    }
  } finally {
    await saves;
  }
  const bad = failuresOf(models.map((m) => held(m.id)).filter(Boolean)).length;
  if (sl.done) {
    const text = format(labels.sliced, { n: sl.done });
    toast(bad ? `${text} ${format(labels.someFailed, { n: bad })}` : text, bad ? "error" : undefined);
    state.store.log(
      "slicing",
      text,
      failuresOf(models.map((m) => held(m.id)).filter(Boolean)).map(
        (x) => `${x.model} – ${x.file}: ${x.errors[0].text}`,
      ),
    );
  }
}
