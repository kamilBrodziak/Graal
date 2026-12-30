// Slicing turned off and on (Settings › Features): a model's filament is the estimate, then what the slicer said again
// (extension/features/models/analysis.js switchFigures).
import test from "node:test";
import assert from "node:assert/strict";
import { reactive, toRaw } from "../extension/core/vendor/reactivity.js";
import { applyAnalysis, needsSwitch, switchFigures } from "../extension/features/models/analysis.js";

const USED = { brand: "A", material: "PETG", color: "#000000" };
const read = (o) => ({ stlNames: [], used: [{ ...USED, grams: o.g }], inFile: [], warnings: [], density: 1.25, ...o });
const estimate = (g) => read({ g, filamentEstimate: g });
const exact = (g) => read({ g, filamentGrams: g });
const SIG = { "a.3mf": "1|1", "b.stl": "5|5" };
const model = () => ({
  stats: {},
  filaments: [{ id: "f1", from: "a|petg|#000000" }],
  files: { threeMf: ["a.3mf"], sliced: { "a.3mf": { sig: "1|1", grams: { 1: 660 } } } },
});
const shown = (m) => [m.stats.filament, !!m.stats.filamentEstimated, m.files.auto.filament, m.filaments[0].grams];

test("estimated, then sliced: off and on swap the two, nothing is read, what was sliced stays", () => {
  const m = model();
  const { sliced } = m.files;
  m.files.sliced = {};
  applyAnalysis(m, estimate(640), SIG, true);
  m.files.sliced = sliced;
  applyAnalysis(m, exact(660), SIG, true);
  assert.deepEqual(shown(m), ["660", false, "660", 660]);
  assert.ok(!needsSwitch(m, true) && needsSwitch(m, false));
  assert.equal(switchFigures(m, false), "changed");
  assert.deepEqual(shown(m), ["640", true, "640", 640]);
  assert.equal(m.files.sliced["a.3mf"].grams[1], 660);
  assert.equal(switchFigures(m, false), "");
  const off = structuredClone(m);
  assert.equal(switchFigures(m, true), "changed");
  assert.deepEqual(shown(m), ["660", false, "660", 660]);
  // read again while off: the sliced ones are still there
  applyAnalysis(off, estimate(641), SIG, false);
  assert.equal(switchFigures(off, true), "changed");
  assert.deepEqual(shown(off), ["660", false, "660", 660]);
});

test("sliced before there was a switch: read once for the estimate, then back without", () => {
  const m = model();
  applyAnalysis(m, exact(660), SIG, true);
  delete m.files.analysis.sliced;
  assert.equal(switchFigures(m, false), "read");
  assert.equal(m.stats.filament, "660");
  applyAnalysis(m, estimate(640), SIG, false);
  assert.deepEqual(shown(m), ["640", true, "640", 640]);
  assert.equal(switchFigures(m, true), "changed");
  assert.equal(m.stats.filament, "660");
});

test("the 3MF changed while it was off: what was sliced doesn't count; another file changing doesn't matter", () => {
  const m = model();
  applyAnalysis(m, exact(660), SIG, true);
  applyAnalysis(m, estimate(640), SIG, false);
  const other = structuredClone(m);
  applyAnalysis(m, estimate(700), { ...SIG, "a.3mf": "2|2" }, false);
  assert.equal(switchFigures(m, true), "");
  assert.deepEqual(shown(m), ["700", true, "700", 700]);
  applyAnalysis(other, estimate(640), { ...SIG, "b.stl": "6|6" }, false);
  assert.equal(switchFigures(other, true), "changed");
  assert.equal(other.stats.filament, "660");
});

test("a weight you typed stays; an estimate follows the filament picked since", () => {
  const m = model();
  applyAnalysis(m, exact(660), SIG, true);
  applyAnalysis(m, estimate(640), SIG, false);
  switchFigures(m, true);
  m.stats.filament = "655";
  assert.equal(switchFigures(m, false, 2.5), "changed");
  assert.equal(m.stats.filament, "655");
  assert.equal(m.files.auto.filament, "1280");
});

test("nothing sliced, or only errors: nothing to change", () => {
  const m = model();
  m.files.sliced = { "a.3mf": { sig: "1|1", errors: [{ plate: 0, text: "x" }] } };
  applyAnalysis(m, estimate(640), SIG, true);
  assert.ok(!needsSwitch(m, false) && !needsSwitch(m, true));
  assert.ok(!needsSwitch({ files: {} }, true));
});

test("the open model (reactive): plain data goes into it", () => {
  const m = reactive(model());
  applyAnalysis(m, exact(660), SIG, true);
  applyAnalysis(m, estimate(640), SIG, false);
  applyAnalysis(m, estimate(640), SIG, false);
  assert.doesNotThrow(() => structuredClone(toRaw(m)));
  switchFigures(m, true);
  assert.doesNotThrow(() => structuredClone(toRaw(m)));
  switchFigures(m, false);
  assert.doesNotThrow(() => structuredClone(toRaw(m)));
});
