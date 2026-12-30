// @ts-check
// Filaments (features/filaments/filaments.js): SpoolmanDB's list read and searched, yours grouped, a 3MF's matched
// to yours by its colours, what a kilogram costs.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fil from "../extension/features/filaments/filaments.js";
import { mergeUsed, paintedSlots, slotGrams, usedFilaments } from "../extension/features/models/threemf.js";
import { MODEL_VARS, modelScope } from "../extension/features/models/sections/scope.js";

const raw = [
  { manufacturer: "Sunlu", material: "PETG", name: "2.0 Black", density: 1.22, color_hex: "000000", diameter: 1.75 },
  { manufacturer: "Sunlu", material: "PETG", name: "Black", density: 1.27, color_hex: "000000", diameter: 1.75 },
  { manufacturer: "Sunlu", material: "PETG", name: "Black", density: 1.27, color_hex: "000000", diameter: 2.85 },
  { manufacturer: "Sunlu", material: "PLA+", name: "Black", density: 1.24, color_hex: "000000FF" },
  { manufacturer: "Sunlu", material: "PLA", name: "Black", density: 1.24, color_hex: "111111" },
  { manufacturer: "Sunlu", material: "PLA", name: "Rainbow", color_hexes: ["ff0000", "00FF00"], density: 0 },
  { manufacturer: "Sunlu", material: "PLA", name: "Odd", color_hex: 'red;"' },
  { name: "no maker" },
];
const mine = (/** @type {any} */ x) => ({
  id: "f",
  brand: "Sunlu",
  material: "PETG",
  name: "",
  colors: [],
  density: null,
  price: null,
  ...x,
});

test("SpoolmanDB: each colour once, its colours checked", () => {
  const list = fil.productsOf(raw);
  assert.deepEqual(list.map(fil.filamentName), [
    "Sunlu PETG 2.0 Black",
    "Sunlu PETG Black",
    "Sunlu PLA+ Black",
    "Sunlu PLA Black",
    "Sunlu PLA Rainbow",
    "Sunlu PLA Odd",
  ]);
  assert.deepEqual(
    [list[2].colors, list[4].colors, list[4].density, list[5].colors],
    [["#000000"], ["#ff0000", "#00ff00"], null, []],
  );
  assert.deepEqual(fil.productsOf({ message: "not found" }), []);
  assert.equal(
    fil.swatchOf(["#ff0000", "00ff00"]),
    "background: linear-gradient(90deg, #ff0000 0% 50%, #00ff00 50% 100%)",
  );
  assert.equal(fil.swatchOf(["url(x)"]), "");
});

test("searching: every word, the material named first, the plainest name first", () => {
  const find = (/** @type {string} */ q) => fil.findProducts(fil.productsOf(raw), q).map(fil.filamentName);
  assert.deepEqual(find("black PETG sunlu"), ["Sunlu PETG Black", "Sunlu PETG 2.0 Black"]);
  assert.deepEqual(find("pla black"), ["Sunlu PLA Black", "Sunlu PLA+ Black"]);
  assert.deepEqual([find("  "), find("prusament")], [[], []]);
});

test("yours: by brand, material and colour, however the brand is written", () => {
  const list = [
    mine({ id: "1", brand: "SUNLU", name: "White" }),
    mine({ id: "2", brand: "Bambu Lab", material: "ABS", name: "Red" }),
    mine({ id: "3", name: "Black" }),
    mine({ id: "4", material: "PLA+", name: "Black" }),
    mine({ id: "5", material: "PLA", name: "Black" }),
  ];
  assert.deepEqual(
    fil.grouped(list).map((b) => [b.name, b.materials.map((m) => [m.name, m.filaments.map((f) => f.id)])]),
    [
      ["Bambu Lab", [["ABS", ["2"]]]],
      [
        "SUNLU",
        [
          ["PETG", ["3", "1"]],
          ["PLA", ["5"]],
          ["PLA+", ["4"]],
        ],
      ],
    ],
  );
});

const project = {
  filament_type: ["PETG", "ABS", "PETG"],
  filament_vendor: ["SUNLU", "Bambu Lab", "Generic"],
  filament_settings_id: ["SUNLU PETG 0.4 Final", "Bambu ABS @BBL", "Devil Design PETG Calibrated"],
  filament_colour: ["#161616", "#FFD220", "#EEEEEE"],
  filament_density: ["1.23", "1.05", "0"],
};
const slots = (/** @type {number[]} */ ...n) =>
  n.map((x) => `<object id="9"><metadata key="extruder" value="${x}"/></object>`).join("");

test("a 3MF's filaments: the ones its parts are set to or painted with, the brand from a generic one's profile", () => {
  const names = (/** @type {any[]} */ list) => list.map((u) => [u.brand, u.material, u.color, u.painted]);
  assert.deepEqual(names(usedFilaments(project, slots(3, 1, 1))), [
    ["SUNLU", "PETG", "#161616", false],
    ["Devil Design", "PETG", "#EEEEEE", false],
  ]);
  // slot 2 (ABS) is there but nothing uses it, until something is painted with it
  assert.equal(usedFilaments(project, "").length, 1);
  assert.deepEqual(names(usedFilaments(project, slots(1), new Set([2])))[1], ["Bambu Lab", "ABS", "#FFD220", true]);
  // a part's own slot, not its object's
  const own = `<object id="1"><metadata key="extruder" value="2"/><part id="1"><metadata key="extruder" value="1"/></part></object>`;
  assert.deepEqual(names(usedFilaments(project, own)), [["SUNLU", "PETG", "#161616", false]]);
  // sliced: its grams say what's used, all plates together
  const info = `<plate><filament id="1" type="PETG" used_m="1" used_g="100.5"/><filament id="3" used_g="4"/></plate><plate><filament id="1" used_g="20"/></plate>`;
  assert.deepEqual(
    usedFilaments(project, slots(1, 2), new Set(), slotGrams(info)).map((u) => [u.color, u.grams]),
    [
      ["#161616", 120.5],
      ["#EEEEEE", 4],
    ],
  );
  assert.equal(usedFilaments({ filament_type: ["PLA"], filament_settings_id: ["Generic PLA"] }, "")[0].brand, "");
  assert.deepEqual(usedFilaments({}, slots(1)), []);
});

test("painted slots: whole triangles, and ones split in parts", () => {
  const of = (/** @type {string} */ code) => [...paintedSlots(`<triangle v1="0" paint_color="${code}"/>`)].sort();
  assert.deepEqual([of("4"), of("8"), of("0C"), of("1C"), of("0")], [[1], [2], [3], [4], []]);
  // split in 2 (digit 1), its parts: slot 2, then the part's own colour
  assert.deepEqual(of("081"), [2]);
  // split in 4 (digit 3): slots 1, 2, 3 and 4
  assert.deepEqual(of("1C0C843"), [1, 2, 3, 4]);
});

test("the same filament of two 3MFs once, its grams added up", () => {
  const u = { brand: "SUNLU", material: "PETG", color: "#161616", density: null };
  const list = mergeUsed([
    { ...u, grams: 10, painted: true },
    { ...u, grams: 5, painted: false },
    { ...u, color: "#FFFFFF" },
  ]);
  assert.deepEqual(
    list.map((x) => [x.grams, x.painted]),
    [
      [15, false],
      [undefined, undefined],
    ],
  );
});

const shelf = [
  mine({ id: "sb", name: "Black", colors: ["#000000"] }),
  mine({ id: "db", brand: "Devil Design", name: "Galaxy Black", colors: ["#333333"] }),
  mine({ id: "dw", brand: "Devil Design", name: "White", colors: ["#f1f0ea"] }),
  mine({ id: "sw", name: "White", colors: ["#ffffff"] }),
  mine({ id: "dy", brand: "Devil Design", name: "Bright Yellow", colors: ["#faca30"] }),
  mine({ id: "sy", name: "Vivid Yellow", colors: ["#eac642"] }),
  mine({ id: "sm", name: "Magenta", colors: ["#c52e79"] }),
  mine({ id: "be", name: "Beige", colors: ["#f0e0d6"] }),
  mine({ id: "pl", material: "PLA", name: "Yellow", colors: ["#ffff00"] }),
];
const used = (/** @type {string} */ color, /** @type {any} */ x = {}) => ({
  brand: "SUNLU",
  material: "PETG",
  color,
  density: null,
  ...x,
});
const suggest = (/** @type {any[]} */ list, brand = "", /** @type {string[]} */ taken = []) => {
  const got = fil.suggestions(list, shelf, brand, taken);
  return list.map((u) => got.get(fil.usedKey(u))?.id || "");
};

test("each of a 3MF's filaments: yours of its material with a close colour, the preferred brand's first", () => {
  const four = [used("#000000"), used("#FFFF00"), used("#FF00FF"), used("#804040")];
  // the vivid magenta is the pink's, not the dull brown's: that gets the beige, the nearest of its hue
  assert.deepEqual(suggest(four, "Devil Design"), ["db", "dy", "sm", "be"]);
  // no preferred brand: the 3MF's own
  assert.deepEqual(suggest(four), ["sb", "sy", "sm", "be"]);
  assert.deepEqual(suggest(four, "Devil Design", ["dy"]), ["db", "sy", "sm", "be"]);
  // not a colour for a grey, another hue, or another material
  assert.deepEqual(suggest([used("#808080"), used("#0000FF"), used("#00D900"), used("#FFFF00", { material: "ABS" })]), [
    "",
    "",
    "",
    "",
  ]);
  assert.deepEqual(suggest([used("#FFFF00", { material: "PLA", brand: "" })]), ["pl"]);
  assert.deepEqual(suggest([used("")]), [""]);
});

test("a filament the 3MF's profile names wins over the preferred brand and the colour", () => {
  const named = used("#FFFFFF", { profile: "SUNLU PETG Black @Bambu Lab P1S 0.4 nozzle" });
  assert.deepEqual(suggest([named], "Devil Design"), ["sb"]);
  // the search lists all of yours, the likeliest first
  const order = fil.rankFor(used("#FFFF00"), shelf, "Devil Design").map((r) => r.f.id);
  assert.deepEqual([order.slice(0, 2), order.length, order.at(-1)], [["dy", "sy"], shelf.length, "pl"]);
});

test("a kilogram's price and density: by the grams of each, else the average without what's only painted on", () => {
  const settings = {
    filamentPerKg: 80,
    filaments: [
      mine({ id: "a", price: 60, density: 1.2 }),
      mine({ id: "b", price: 100, density: 1.3 }),
      mine({ id: "c" }),
    ],
  };
  const per = (/** @type {any[]} */ ...filaments) =>
    fil.perKgOf(settings, { filaments: filaments.map((x) => (typeof x === "string" ? { id: x } : x)) });
  assert.deepEqual([per("a"), per("a", "b"), per("a", "c"), per("c"), per("gone")], [60, 80, 70, 80, 80]);
  assert.equal(per({ id: "a", grams: 900 }, { id: "b", grams: 100 }), 64);
  // one without its grams: the average
  assert.equal(per({ id: "a", grams: 900 }, "b"), 80);
  assert.equal(per("a", { id: "b", painted: true }), 60);
  assert.equal(per({ id: "b", painted: true }), 100);
  assert.deepEqual([fil.perKgOf(settings, {}), fil.perKgOf({}, {}), fil.perKgOf(settings, null)], [80, 0, 80]);
  const density = (/** @type {string[]} */ ...ids) =>
    fil.densityOf(settings.filaments, { filaments: ids.map((id) => ({ id })) });
  assert.deepEqual([density("a", "b", "c"), density("c")], [1.25, null]);
});

test("a pick keeps which of the 3MF's it is; reading it again renews its grams", () => {
  const p = fil.pickFor(used("#161616", { grams: 12, painted: true }), "a");
  assert.deepEqual(p, { id: "a", from: "sunlu|petg|#161616", grams: 12, painted: true });
  assert.deepEqual(fil.refreshed([p, { id: "b" }], [used("#161616", { grams: 20 })]), [
    { id: "a", from: "sunlu|petg|#161616", grams: 20 },
    { id: "b" },
  ]);
  assert.deepEqual(fil.refreshed([p], []), [p]);
});

test("the model template: what a model was printed with, in a line and as a list", () => {
  const ctx = {
    filaments: [mine({ id: "a", name: "Black" }), mine({ id: "b", brand: "Devil Design", name: "White" })],
  };
  const scope = modelScope(
    { game: "Azul", filaments: [{ id: "b" }, { id: "a" }, { id: "gone" }, { id: "b" }] },
    {},
    ctx,
    {
      site: "printables",
      lang: "en",
    },
  );
  assert.equal(scope.filamentNames, "Devil Design PETG White, Sunlu PETG Black");
  assert.deepEqual(scope.filaments[1], { name: "Sunlu PETG Black", brand: "Sunlu", material: "PETG", color: "Black" });
  assert.ok(MODEL_VARS.some((v) => v.id === "filaments"));
  assert.equal(modelScope({ game: "Azul" }, {}, {}, { site: "forum", lang: "en" }).filamentNames, "");
});
