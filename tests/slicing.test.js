// Slicing with the slicers installed (features/slicing/slicers.js): which one, what it's told, what it said read.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  busyShare,
  infoGrams,
  launcher,
  mostAtOnce,
  oldOrca,
  overEdge,
  oneBed,
  pickSlicer,
  prusaIni,
  readReady,
  readRuns,
} from "../extension/features/slicing/slicers.js";

test("the slicer: the one that saved the file, else yours, else any that can", () => {
  const all = ["bambu", "orca", "prusa"];
  assert.equal(pickSlicer("orca", all, "bambu"), "orca");
  assert.equal(pickSlicer("orca", ["bambu", "prusa"], "prusa"), "prusa");
  assert.equal(pickSlicer("bambu", ["prusa", "orca"], ""), "orca");
  assert.equal(pickSlicer("bambu", ["prusa"], "orca"), "prusa");
  // PrusaSlicer's own project keeps its settings only there
  assert.equal(pickSlicer("prusa", ["bambu", "orca"], "bambu"), "");
  assert.equal(pickSlicer("", [], ""), "");
});

const info = (...f) =>
  `<config><plate>${f.map(([id, g]) => `<filament id="${id}" type="PETG" used_m="9" used_g="${g}"/>`).join("")}</plate></config>`;
const opts = { slicer: "bambu", savedBy: "bambu", noOutput: "no reason" };

test("all the plates sliced: grams by filament, over the plates", () => {
  assert.deepEqual(infoGrams(info([1, 10.5], [2, 1], [1, 2])), { 1: 12.5, 2: 1 });
  assert.deepEqual(readRuns([{ plate: 0, exit: 0, info: info([1, 10.5], [2, 1]) }], opts), {
    grams: { 1: 10.5, 2: 1 },
  });
});

test("a plate that can't be sliced: the others' grams, which one and why", () => {
  const runs = [
    { plate: 0, exit: -52, error: "Over the boundary" },
    { plate: 1, exit: 0, info: info([1, 10]) },
    { plate: 2, exit: -52, error: "Over the boundary", log: "at C:\\Users\\Jan Kowalski\\x\nend" },
    { plate: 3, exit: 0, info: info([1, 5], [3, 1]) },
  ];
  assert.deepEqual(readRuns(runs, opts), {
    grams: { 1: 15, 3: 1 },
    missing: [2],
    errors: [{ plate: 2, text: "Over the boundary" }],
    log: "at ~\\x\nend",
  });
});

test("all the plates at once refused, each on its own fine (an empty plate): exact, no error", () => {
  const runs = [
    { plate: 0, exit: -50, error: "One of the plates is empty" },
    { plate: 1, exit: 0, info: info([1, 10]) },
  ];
  assert.deepEqual(readRuns(runs, opts), { grams: { 1: 10 } });
});

test("nothing sliced: only why, or that it didn't say", () => {
  assert.deepEqual(readRuns([{ plate: 0, exit: 1 }], opts), { errors: [{ plate: 0, text: "no reason" }] });
});

test("PrusaSlicer: its own project by filament, another's only in total", () => {
  const runs = [{ plate: 0, exit: 0, used: "10.5, 2.25" }];
  assert.deepEqual(readRuns(runs, { ...opts, slicer: "prusa", savedBy: "prusa" }), { grams: { 1: 10.5, 2: 2.25 } });
  assert.deepEqual(readRuns(runs, { ...opts, slicer: "prusa" }), { total: 12.75 });
});

test("a Bambu Studio project's settings for PrusaSlicer", () => {
  const ini = prusaIni(
    {
      layer_height: "0.24",
      wall_loops: "2",
      sparse_infill_density: "15%",
      sparse_infill_pattern: "zig-zag",
      line_width: "0",
      filament_density: ["1.27", "1.24"],
      enable_support: "0",
    },
    900,
  );
  for (const l of [
    "layer_height = 0.24",
    "perimeters = 2",
    "fill_density = 15%",
    "fill_pattern = rectilinear",
    "filament_density = 1.27",
    "support_material = 0",
    "brim_width = 0",
    "bed_shape = 0x0,900x0,900x900,0x900",
  ])
    assert.ok(ini.split("\n").includes(l), l);
  assert.ok(!ini.includes("extrusion_width"));
  assert.ok(oneBed(8, 256) > 3 * 256 * 1.2);
});

test("the script's file: what it's told can't end a text or be run", () => {
  const bat = launcher("echo %SAY_a%", {
    job: "s1&x",
    hint: 'D:\\50% & "x"',
    words: { a: "it's (so) & <that>\n%PATH%" },
  });
  assert.ok(bat.includes('set "JOB=s1x"\r\n'), bat);
  assert.ok(bat.includes('set "HINT=D:\\50%% &  x "\r\n'), bat);
  assert.ok(bat.includes(`set "SAY_a=it's so  that %%PATH%%"\r\n`), bat);
  assert.ok(bat.startsWith("@echo off\r\n") && bat.endsWith("echo %SAY_a%"));
  assert.ok(!/[^\r]\n/.test(bat));
  // kept in the Graal folder: the same text for every run, the run's id left to the script (its own runs of itself have it)
  const kept = launcher("x", { words: {} });
  assert.ok(kept.includes('if not "%~1"=="slice" set "JOB="\r\n') && kept.includes('set "HINT="\r\n'), kept);
});

test("the script stays plain: no PowerShell, nothing hidden, unpacked, downloaded or put in the registry", () => {
  const bat = readFileSync(new URL("../extension/features/slicing/slice.bat", import.meta.url), "utf8");
  const code = bat.replace(/^rem .*$/gm, "");
  for (const no of [
    /powershell/i,
    /wscript|cscript|mshta|rundll32/i,
    /certutil|bitsadmin|curl/i,
    /https?:/i,
    /reg (add|delete)/i,
  ])
    assert.ok(!no.test(code), String(no));
  // no byte the console's code page could read otherwise
  assert.ok([...bat].every((c) => c.charCodeAt(0) < 128));
});

test("what the script found", () => {
  assert.equal(readReady(null), null);
  assert.equal(readReady("GRAAL_ROOT=D:\\Graal\r\nbambu=\r\n"), null);
  assert.deepEqual(readReady("GRAAL_ROOT=D:\\a=b\r\nbambu=\r\norca=2.5.5\r\nready\r\n"), {
    root: "D:\\a=b",
    slicers: { bambu: "", orca: "2.5.5" },
  });
});

test("room for another slicer", () => {
  assert.deepEqual([2, 8, 16, 24, 64].map(mostAtOnce), [1, 1, 2, 4, 4]);
  const cpu = (idle, total) => ({ processors: [{ usage: { idle, total } }, { usage: { idle, total } }] });
  assert.equal(busyShare(cpu(10, 100), cpu(30, 200)), 0.8);
  assert.equal(busyShare(cpu(10, 100), cpu(10, 100)), 0);
});

test("OrcaSlicers too old for today's Bambu Studio projects", () => {
  assert.deepEqual(["2.3.1", "2.5.5", "1.9.0", "", undefined].map(oldOrca), [true, false, true, false, false]);
});

test("what sticks out over its plate's edge", () => {
  const box = (plate, x, y, name) => ({
    plate,
    settings: { name },
    parts: [{ mesh: { xyz: [0, 0, 0, 100, 50, 10] }, matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, 0] }],
  });
  const all = [
    box(1, 0, 0, "in"),
    box(2, 307.2 + 10, -0.5, "over"),
    box(3, 160, -307.2, "far"),
    box(4, 400, -300, "in"),
  ];
  assert.deepEqual(overEdge(all, [256, 256], 4), [
    { plate: 2, name: "over", by: 0.5 },
    { plate: 3, name: "far", by: 4 },
  ]);
});
