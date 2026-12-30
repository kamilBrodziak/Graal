// Updating 3MFs with the slicers' presets (extension/features/presets): presets as whole settings, what's different in a
// project, the project with the changes in, the ZIP with one file changed.
import test from "node:test";
import assert from "node:assert/strict";
import { iniPresets, jsonPresets, over, pickable } from "../extension/features/presets/library.js";
import {
  changesOf,
  iniChanges,
  iniWith,
  isFor,
  madeForEachOther,
  printerClash,
  readIni,
  same,
  untold,
  usedIni,
  usedPresets,
  withChanges,
} from "../extension/features/presets/project.js";
import { openZip, replaceIn } from "../extension/features/models/zip.js";
import { makeZip, pack } from "../extension/core/zip.js";

const [STD, HIGH, E3D] = ["Direct Drive Standard", "Direct Drive High Flow", "Direct Drive E3D High Flow"];

/** Presets by kind and name; the ones in `own` are the user's. */
const library = (files, own = []) =>
  jsonPresets(async (kind, name) => {
    const json = files[`${kind}/${name}`];
    return json ? { text: JSON.stringify({ name, ...json }), own: own.includes(name) } : null;
  });

const FILES = {
  "process/common": { layer_height: "0.2", wall_loops: "2", print_extruder_variant: [STD] },
  "process/0.20 Standard": {
    inherits: "common",
    outer_wall_speed: ["200", "350"],
    top_flow: ["1", "1"],
    print_extruder_variant: [STD, HIGH],
  },
  "process/Mine": {
    inherits: "0.20 Standard",
    layer_height: "0.24",
    outer_wall_speed: ["120", "nil"],
    top_flow: ["0.98", "nil"],
    print_extruder_variant: [STD, HIGH],
  },
  "printer/P1": {
    printer_extruder_variant: [STD, HIGH],
    printable_area: ["0x0", "256x0", "256x256", "0x256"],
    nozzle_diameter: ["0.4"],
    retraction: ["0.8", "0.8"],
  },
  "printer/Big": {
    printer_extruder_variant: [STD, HIGH, E3D],
    printable_area: ["0x0", "350x0", "350x320", "0x320"],
    nozzle_diameter: ["0.4"],
  },
  "filament/PETG": { filament_id: "G1", flow: ["0.95", "0.95"], bed: ["60"], filament_extruder_variant: [STD, HIGH] },
  "filament/My PETG": {
    inherits: "PETG",
    flow: ["0.98", "nil"],
    bed: ["50"],
    hop: ["0.4", "nil"],
    filament_extruder_variant: [STD, HIGH],
  },
};
const get = library(FILES, ["Mine", "My PETG"]);

const project = (more = {}) => ({
  layer_height: "0.24",
  wall_loops: "2",
  outer_wall_speed: ["120", "350"],
  top_flow: ["0.98", "1"],
  retraction: ["0.8", "0.8"],
  flow: ["0.98", "0.95", "0.95", "0.95"],
  bed: ["50", "60"],
  hop: ["0.4", "nil", "nil", "nil"],
  filament_colour: ["#000000", "#FFFFFF"],
  filament_ids: ["G1", "G1"],
  filament_self_index: ["1", "1", "2", "2"],
  filament_extruder_variant: [STD, HIGH, STD, HIGH],
  printer_extruder_variant: [STD, HIGH],
  print_extruder_variant: [STD, HIGH],
  printable_area: ["0x0", "256x0", "256x256", "0x256"],
  nozzle_diameter: ["0.4"],
  printer_settings_id: "P1",
  print_settings_id: "Mine",
  filament_settings_id: ["My PETG", "PETG"],
  inherits_group: ["0.20 Standard", "PETG", "", ""],
  different_settings_to_system: ["layer_height;outer_wall_speed;top_flow", "bed;flow", "", ""],
  ...more,
});
const chosenFor = async (names) => ({
  printer: await get("printer", names.printer),
  process: await get("process", names.process),
  filaments: await Promise.all(names.filaments.map((n) => get("filament", n))),
});

test("a preset over the ones it's made from; nil: as there", async () => {
  const mine = await get("process", "Mine");
  assert.equal(mine.values.layer_height, "0.24");
  assert.equal(mine.values.wall_loops, "2");
  assert.deepEqual(mine.values.outer_wall_speed, ["120", "350"]);
  assert.equal(mine.system, "0.20 Standard");
  assert.equal(mine.base.layer_height, "0.2");
  assert.ok(mine.whole);
  const own = await get("process", "0.20 Standard");
  assert.equal(own.system, "");
  assert.equal(await get("process", "gone"), null);
});

test("a preset for fewer nozzles than the one it's made from: the others stay", () => {
  const base = { print_extruder_variant: [STD, HIGH, E3D], speed: ["50", "60", "70"] };
  const out = over(base, { print_extruder_variant: [STD, HIGH], speed: ["10", "nil"] }, "process");
  assert.deepEqual(out.speed, ["10", "60", "70"]);
  assert.deepEqual(out.print_extruder_variant, [STD, HIGH, E3D]);
});

test("a loop in the presets ends", async () => {
  const loop = library({ "process/a": { inherits: "b", x: "1" }, "process/b": { inherits: "a" } });
  assert.equal((await loop("process", "a")).values.x, "1");
});

test("values that say the same", () => {
  assert.ok(same("60", "60.0") && same("100%", "100") && same("0.5,0.5", "0.5x0.5") && same(["0", "0"], ["0"]));
  assert.ok(!same("0.2", "0.24") && !same(["1", "2"], ["1"]) && !same("grid", "gyroid"));
});

test("a project as its presets are: nothing changes, and its list of differences stays", async () => {
  const p = project();
  const used = usedPresets(p);
  const chosen = await chosenFor(used);
  assert.deepEqual(changesOf(p, chosen), []);
  const again = withChanges(p, chosen, used, []);
  assert.deepEqual(again.inherits_group, p.inherits_group);
  assert.deepEqual(again.different_settings_to_system.slice(0, 1), p.different_settings_to_system.slice(0, 1));
});

test("what's different, and the project with it in; colours and what isn't a preset's stay", async () => {
  const p = project({
    layer_height: "0.16",
    outer_wall_speed: ["100", "350"],
    flow: ["0.9", "0.95", "0.95", "0.95"],
    bed: ["50", "70"],
    own_thing: "7",
  });
  const used = usedPresets(p);
  const chosen = await chosenFor(used);
  const changes = changesOf(p, chosen);
  assert.deepEqual(
    changes.map((c) => [c.id, c.from, c.to]),
    [
      ["process/layer_height", "0.16", "0.24"],
      ["process/outer_wall_speed", "100, 350", "120, 350"],
      ["filament/0/flow", "0.9, 0.95", "0.98, 0.95"],
      ["filament/1/bed", "70", "60"],
    ],
  );
  const now = withChanges(p, chosen, used, changes);
  assert.deepEqual(changesOf(now, chosen), []);
  assert.deepEqual(now.flow, ["0.98", "0.95", "0.95", "0.95"]);
  assert.deepEqual([now.filament_colour, now.own_thing], [p.filament_colour, "7"]);
  assert.equal(p.layer_height, "0.16", "the project given isn't touched");
  // one left as it is stays different, and is said to be
  const kept = withChanges(p, chosen, used, changes.slice(1));
  assert.equal(kept.layer_height, "0.16");
  assert.match(kept.different_settings_to_system[0], /layer_height/);
});

test("another preset in one's place", async () => {
  const p = project();
  const names = { ...usedPresets(p), filaments: ["PETG", "PETG"], process: "0.20 Standard" };
  const chosen = await chosenFor(names);
  const now = withChanges(p, chosen, names, changesOf(p, chosen));
  assert.deepEqual(now.filament_settings_id, ["PETG", "PETG"]);
  assert.equal(now.print_settings_id, "0.20 Standard");
  assert.equal(now.layer_height, "0.2");
  assert.deepEqual([now.inherits_group[0], now.different_settings_to_system[0]], ["", ""]);
});

test("a preset that isn't there leaves the file's as they are", async () => {
  const p = project({ print_settings_id: "gone", layer_height: "0.1" });
  const chosen = await chosenFor(usedPresets(p));
  assert.equal(chosen.process, null);
  assert.deepEqual(changesOf(p, chosen), []);
});

test("settings the slicer has added since the file was saved", async () => {
  const p = project();
  delete p.wall_loops;
  delete p.bed;
  const chosen = await chosenFor(usedPresets(p));
  assert.deepEqual(changesOf(p, chosen), []);
  const changes = changesOf(p, chosen, new Set(["wall_loops", "bed"]));
  assert.ok(changes.every((c) => c.added) && changes.length === 3, JSON.stringify(changes));
  const now = withChanges(p, chosen, usedPresets(p), changes);
  assert.equal(now.wall_loops, "2");
  assert.deepEqual(now.bed, ["50", "60"]);
});

test("a printer with another bed can't take its place", async () => {
  assert.equal(printerClash(project(), await get("printer", "Big")), "bed");
  assert.equal(printerClash(project(), await get("printer", "P1")), "");
  assert.equal(printerClash(project({ nozzle_diameter: ["0.6"] }), await get("printer", "P1")), "nozzle");
});

test("what a preset is for", () => {
  assert.ok(isFor(["P2 0.4"], ["Mine", "P2 0.4"]) && isFor([], ["P1"]) && isFor(undefined, ["P1"]));
  assert.ok(!isFor(["P2 0.4"], ["Mine", "P1"]) && !isFor(["P2 0.4"], ["Mine", ""]));
});

test("a printer and print settings made for each other", () => {
  const preset = (values, system = "") => ({ values, base: null, system, whole: true });
  const p = { printer_settings_id: "Mine P1", inherits_group: ["", "", "P1"], print_compatible_printers: ["P1", "X1"] };
  const fast = preset({ compatible_printers: ["P2"] });
  assert.ok(madeForEachOther(p, "Mine P1", { printer: null, process: null }), "the file's own");
  assert.ok(!madeForEachOther(p, "P2", { printer: preset({}), process: null }), "another printer alone");
  assert.ok(!madeForEachOther(p, "Mine P1", { printer: null, process: fast }), "other print settings alone");
  assert.ok(madeForEachOther(p, "P2", { printer: preset({}), process: fast }));
  assert.ok(madeForEachOther(p, "My P2", { printer: preset({}, "P2"), process: fast }), "a printer of yours");
  assert.ok(madeForEachOther(p, "P9", { printer: preset({}), process: preset({}) }), "not known");
});

test("OrcaSlicer's own presets can't be read: only what yours changes, the rest is said", async () => {
  const orca = library(
    { "process/Mine": { inherits: "0.20 Standard", layer_height: "0.24", outer_wall_speed: ["120", "nil"] } },
    ["Mine"],
  );
  const chosen = { printer: null, process: await orca("process", "Mine"), filaments: [null, null] };
  assert.equal(chosen.process.whole, false);
  const p = project({ layer_height: "0.16", outer_wall_speed: ["100", "350"] });
  assert.deepEqual(
    changesOf(p, chosen).map((c) => c.key),
    ["layer_height"],
  );
  assert.deepEqual(untold(p, chosen), ["top_flow"]);
});

test("presets others are made from aren't offered", () => {
  assert.deepEqual(["fdm_process_common", "SUNLU PETG @base", "*common*", "0.20mm Standard @BBL X1C"].map(pickable), [
    false,
    false,
    false,
    true,
  ]);
});

const PRUSA = `; generated by PrusaSlicer
; layer_height = 0.2
; fill_density = 15%
; temperature = 215,240
; filament_type = PLA;PETG
; filament_settings_id = "My PLA";PETG
; print_settings_id = Mine
; printer_settings_id = MK4
`;

test("PrusaSlicer: its presets, and a project with them in", async () => {
  const bundle =
    "[print:*common*]\nlayer_height = 0.3\nfill_density = 10%\n\n[print:0.20mm]\ninherits = *common*\nlayer_height = 0.2\n\n[filament:PETG]\ntemperature = 235\n";
  const lib = iniPresets(
    [{ kind: "print", name: "Mine", text: "inherits = 0.20mm\nlayer_height = 0.25\nfill_density = 15%\n" }],
    [bundle],
  );
  assert.deepEqual(lib.names("process"), { own: ["Mine"], system: ["0.20mm"] });
  assert.equal((await lib.preset("process", "0.20mm")).values.fill_density, "10%");
  const p = readIni(PRUSA);
  const used = usedIni(p);
  assert.deepEqual(used, { printer: "MK4", process: "Mine", filaments: ["My PLA", "PETG"] });
  const chosen = {
    printer: null,
    process: await lib.preset("process", "Mine"),
    filaments: [null, await lib.preset("filament", "PETG")],
  };
  const changes = iniChanges(p, chosen);
  assert.deepEqual(
    changes.map((c) => [c.id, c.from, c.to]),
    [
      ["process/layer_height", "0.2", "0.25"],
      ["filament/1/temperature", "240", "235"],
    ],
  );
  const text = iniWith(PRUSA, chosen, used, changes);
  assert.equal(text, PRUSA.replace("layer_height = 0.2", "layer_height = 0.25").replace("215,240", "215,235"));
});

test("a ZIP with one file changed: the others are the same bytes", async () => {
  const bytes = (s) => new TextEncoder().encode(s);
  const files = { "a.txt": "first", "b/ż.txt": "second ".repeat(50), "c.txt": "third" };
  const zip = new Blob([
    makeZip(new Map(await Promise.all(Object.entries(files).map(async ([k, v]) => [k, await pack(bytes(v))])))),
  ]);
  for (const name of Object.keys(files)) {
    const made = await openZip(await replaceIn(zip, name, bytes("changed, and longer than it was")));
    assert.deepEqual(made.names().sort(), Object.keys(files).sort());
    for (const [k, v] of Object.entries(files))
      assert.equal(await made.text(k), k === name ? "changed, and longer than it was" : v);
  }
  await assert.rejects(replaceIn(zip, "none", bytes("x")));
});
