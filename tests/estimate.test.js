// The filament estimate (features/models/estimate.js): what a project prints read from its 3MF, and its grams from the
// parts and the print settings. How close it is to a slicer was measured on real projects (features/models/README.md).
import test from "node:test";
import assert from "node:assert/strict";
import { DENSITY, estimateProject, stlInstances } from "../extension/features/models/estimate.js";
import { combine, meshOf, paintShares } from "../extension/features/models/project-mesh.js";
import { prusaSettings } from "../extension/features/models/threemf.js";

const now = async () => {};

/** A box as a .model file has it; paint: what its top's two triangles are painted with. */
function box(x, y, z, paint = "") {
  const v = [
    [0, 0, 0],
    [x, 0, 0],
    [x, y, 0],
    [0, y, 0],
    [0, 0, z],
    [x, 0, z],
    [x, y, z],
    [0, y, z],
  ];
  const f = [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 0, 4],
    [3, 4, 7],
  ];
  const vs = v.map((p) => `<vertex x="${p[0]}" y="${p[1]}" z="${p[2]}"/>`).join("");
  const ts = f
    .map((t, i) => {
      const own = paint && (i === 2 || i === 3) ? ` paint_color="${paint}"` : "";
      return `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"${own}/>`;
    })
    .join("");
  return meshOf(`<mesh><vertices>${vs}</vertices><triangles>${ts}</triangles></mesh>`);
}
const grams = async (mesh, settings = null, count = 1) =>
  [...(await estimateProject(stlInstances([{ mesh, count }]), settings, () => DENSITY.PLA, now)).values()].reduce(
    (a, g) => a + g,
    0,
  );

test("a block: between its shell and solid; more infill, walls or copies weigh more", async () => {
  const block = box(60, 60, 40);
  const solid = (60 * 60 * 40 * DENSITY.PLA) / 1000;
  const g = await grams(block);
  assert.ok(g > 0.2 * solid && g < 0.5 * solid, `${g} of ${solid} g`);
  assert.ok((await grams(block, { sparse_infill_density: "50%" })) > 1.4 * g);
  assert.ok((await grams(block, { wall_loops: "6" })) > 1.1 * g);
  const twice = await grams(block, null, 2);
  assert.ok(twice > 1.9 * g && twice < 2.01 * g, `${twice} g`);
  // all of it is filament at 100 %
  const full = await grams(block, { sparse_infill_density: "100%" });
  assert.ok(Math.abs(full / solid - 1) < 0.03, `${full} of ${solid} g`);
});

test("a painted top: its colour gets its layers and the changes of filament", async () => {
  // "8": slot 2, the whole triangle
  assert.deepEqual([...paintShares("8")], [[2, 1]]);
  const all = await estimateProject(
    stlInstances([{ mesh: box(60, 60, 10, "8"), count: 1 }]),
    null,
    () => DENSITY.PLA,
    now,
  );
  assert.deepEqual([...all.keys()].sort(), [1, 2]);
  assert.ok(all.get(2) > 1 && all.get(2) < all.get(1), JSON.stringify([...all]));
});

test("a part's place on the plate: its own, then its object's", () => {
  const move = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
  assert.deepEqual(combine(move(1, 2, 3), move(10, 20, 30)).slice(9), [11, 22, 33]);
});

test("PrusaSlicer's settings by the names the rest reads", () => {
  const s = prusaSettings(
    "; layer_height = 0.2\n; perimeters = 3\n; fill_density = 15%\n; filament_type = PETG;PLA\n; nozzle_diameter = 0.4,0.4\n; other = 1\n",
  );
  assert.deepEqual(s, {
    layer_height: "0.2",
    wall_loops: "3",
    sparse_infill_density: "15%",
    filament_type: ["PETG", "PLA"],
    nozzle_diameter: ["0.4", "0.4"],
  });
  assert.equal(prusaSettings(""), null);
});
