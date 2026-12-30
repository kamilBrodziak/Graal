// @ts-check
// Read what we need from Bambu Studio / Orca / PrusaSlicer 3MF project files and from STL files.
import { readSupports } from "./supports.js";
import { openZip } from "./zip.js";
import { usedKey } from "../filaments/filaments.js";
import { paintShares, readInstances } from "./project-mesh.js";

const PATTERNS = {
  gyroid: "gyroid",
  grid: "grid",
  rectilinear: "rectilinear",
  honeycomb: "honeycomb",
  "3dhoneycomb": "3D honeycomb",
  cubic: "cubic",
  adaptivecubic: "adaptive cubic",
  line: "line",
  triangles: "triangles",
  lightning: "lightning",
  zigzag: "zig-zag",
  crosshatch: "cross hatch",
  concentric: "concentric",
  alignedrectilinear: "aligned rectilinear",
};

function first(v) {
  return Array.isArray(v) ? v[0] : v;
}

export function settingsSummary(ps) {
  if (!ps) return "";
  const bits = [];
  const infill = first(ps.sparse_infill_density);
  const pat = first(ps.sparse_infill_pattern);
  if (infill)
    bits.push(`${infill} ${PATTERNS[String(pat || "").toLowerCase()] || pat || ""} infill`.replace(/\s+/g, " ").trim());
  if (ps.wall_loops) bits.push(`${first(ps.wall_loops)} walls`);
  if (ps.top_shell_layers || ps.bottom_shell_layers)
    bits.push(`${first(ps.top_shell_layers) ?? "?"} top / ${first(ps.bottom_shell_layers) ?? "?"} bottom layers`);
  const lw = first(ps.line_width) || first(ps.outer_wall_line_width);
  if (lw) bits.push(`${String(lw).replace(/%$/, "%")} mm line width`.replace("% mm", "%"));
  if (ps.layer_height) bits.push(`${first(ps.layer_height)} mm layer height`);
  return bits.join(", ");
}

/** The slicers a project can be from (features/slicing/slicers.js). */
const SAVED_BY = [
  // OrcaSlicer goes by Bambu Studio's name: newer ones add their own, older ones wrote their version there without
  // the zeros Bambu Studio's has (2.3.1; 02.05.00.66)
  ["orca", /name="OrcaSlicer"|name="Application">\s*(?:OrcaSlicer|BambuStudio-[1-9])/],
  ["bambu", /name="Application">\s*BambuStudio/],
  ["prusa", /name="Application">\s*PrusaSlicer|slic3rpe/],
];

/** PrusaSlicer's names for the settings read here -> Bambu Studio's, and what its lists are split by. */
const PRUSA = {
  layer_height: "layer_height",
  support_material: "enable_support",
  support_material_auto: "support_auto",
  perimeters: "wall_loops",
  fill_density: "sparse_infill_density",
  fill_pattern: "sparse_infill_pattern",
  top_solid_layers: "top_shell_layers",
  bottom_solid_layers: "bottom_shell_layers",
  top_solid_min_thickness: "top_shell_thickness",
  bottom_solid_min_thickness: "bottom_shell_thickness",
  extrusion_width: "line_width",
  external_perimeter_extrusion_width: "outer_wall_line_width",
  perimeter_extrusion_width: "inner_wall_line_width",
  printer_model: "printer_model",
  bed_shape: ["printable_area", ","],
  nozzle_diameter: ["nozzle_diameter", ","],
  filament_density: ["filament_density", ","],
  extrusion_multiplier: ["filament_flow_ratio", ","],
  filament_type: ["filament_type", ";"],
  filament_vendor: ["filament_vendor", ";"],
  filament_settings_id: ["filament_settings_id", ";"],
  filament_colour: ["filament_colour", ";"],
};

/** PrusaSlicer's settings (Slic3r_PE.config: "; key = value" lines) by Bambu Studio's names. @param {string} text */
export function prusaSettings(text) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [, key, value] of text.matchAll(/^; ([a-z_]+) = (.*?)\r?$/gm)) {
    const to = PRUSA[key];
    if (Array.isArray(to)) out[to[0]] = value.split(to[1]).map((x) => x.trim().replace(/^"(.*)"$/, "$1"));
    // (0: as wide as it sees fit)
    else if (to && !(key.endsWith("_width") && !Number.parseFloat(value))) out[to] = value;
  }
  return Object.keys(out).length ? out : null;
}

/** Parse a 3MF. Never throws for missing parts; returns what it could read. */
export async function read3mf(blob) {
  const zip = await openZip(blob);
  const names = zip.names();
  const out = {
    plates: 0,
    objects: [],
    footprints: {},
    settings: null,
    settingsText: "",
    printer: "",
    filaments: [],
    /** the filaments of its slots (usedFilaments) @type {import("../filaments/filaments.js").Used[]} */
    used: [],
    thumbnail: null,
    /** the slicer that saved it ("" not known), and its version's text */
    savedBy: "",
    /** its filaments with these grams by slot (none: the ones its parts are set to or painted with) @type {(grams?: Map<number, number>, estimated?: boolean) => import("../filaments/filaments.js").Used[]} */
    usedWith: () => [],
    /** what of it prints with supports (null: it doesn't say) @type {import("./supports.js").Supports | null} */
    supports: null,
    /** what it prints, for an estimate @type {() => Promise<import("./project-mesh.js").Instance[]>} */
    instances: () => readInstances(zip),
  };

  const root = (await zip.text("3D/3dmodel.model")) || "";
  const head = root.slice(0, 4000);
  out.savedBy = SAVED_BY.find(([, re]) => /** @type {RegExp} */ (re).test(head))?.[0]?.toString() || "";

  const plateNums = new Set();
  for (const n of names) {
    const m = n.match(/^Metadata\/plate_(\d+)\.(png|json)$/) || n.match(/^Metadata\/plate_(\d+)\.gcode$/);
    if (m) plateNums.add(Number(m[1]));
  }
  // (a project another tool wrote has no pictures of its plates)
  const listed = (await zip.text("Metadata/model_settings.config"))?.match(/<plate>/g)?.length || 0;
  out.plates = plateNums.size || listed;

  const psText = await zip.text("Metadata/project_settings.config");
  if (psText) {
    try {
      const ps = JSON.parse(psText);
      out.settings = ps;
      out.settingsText = settingsSummary(ps);
      out.printer = ps.printer_model || "";
      const pts = (ps.printable_area || []).map((p) => String(p).split("x").map(Number));
      if (pts.length) out.bedSize = [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
      out.filaments = Array.isArray(ps.filament_type) ? [...new Set(ps.filament_type)] : [];
    } catch {
      /* not JSON (older format) */
    }
  }

  if (!out.settings) {
    const ps = prusaSettings((await zip.text("Metadata/Slic3r_PE.config")) || "");
    if (ps) {
      out.settings = ps;
      out.savedBy ||= "prusa";
      out.settingsText = settingsSummary(ps);
      out.printer = ps.printer_model || "";
      const pts = (ps.printable_area || []).map((/** @type {string} */ p) => p.split("x").map(Number));
      if (pts.length > 2) out.bedSize = [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
      out.filaments = [...new Set(ps.filament_type || [])];
      out.plates ||= 1;
    }
  }

  const ms = await zip.text("Metadata/model_settings.config");
  if (ms) {
    const objRe = /<object id="(\d+)">([\s\S]*?)<\/object>/g;
    let m;
    while ((m = objRe.exec(ms))) {
      const nm = m[2].match(/<metadata key="name" value="([^"]*)"/);
      if (nm) out.objects.push(decodeXml(nm[1]));
    }
  }

  for (const n of names) {
    if (!/^Metadata\/plate_\d+\.json$/.test(n)) continue;
    try {
      const pj = JSON.parse(await zip.text(n));
      for (const o of pj.bbox_objects || []) {
        if (!o.name || o.name === "wipe_tower") continue;
        const [x0, y0, x1, y1] = o.bbox;
        out.footprints[o.name] = [x1 - x0, y1 - y0];
      }
    } catch {
      /* ignore */
    }
  }

  // slice info (only present in sliced 3MFs): filament weight
  const si = await zip.text("Metadata/slice_info.config");
  if (si) {
    let g = 0;
    for (const m of si.matchAll(/used_g="([\d.]+)"/g)) g += Number(m[1]);
    if (g) out.filamentGrams = Math.round(g);
  }

  if (out.settings) {
    // colours painted on the parts are in the meshes; one slot: nothing to paint with
    const painted = new Set();
    if ((out.settings.filament_type || []).length > 1)
      for (const n of names.filter((x) => /\.model$/i.test(x)))
        for (const s of paintedSlots((await zip.text(n)) || "")) painted.add(s);
    out.usedWith = (grams = new Map(), estimated = false) =>
      usedFilaments(out.settings, ms || "", painted, grams).map((u) => (estimated ? { ...u, estimated } : u));
    out.used = out.usedWith(slotGrams(si || ""));
  }

  out.supports = await readSupports(zip, out.settings);

  const thumbName = ["Metadata/plate_1.png", "Metadata/thumbnail.png", "Metadata/plate_1_small.png"].find((n) =>
    zip.has(n),
  );
  if (thumbName) out.thumbnail = new Blob([await zip.read(thumbName)], { type: "image/png" });
  return out;
}

/** The slots painted on a mesh (project-mesh.js paintShares). @param {string} model a .model file's text @returns {Set<number>} */
export function paintedSlots(model) {
  const codes = new Set([...model.matchAll(/(?:paint_color|mmu_segmentation)="([0-9A-Fa-f]+)"/g)].map((m) => m[1]));
  return new Set([...codes].flatMap((code) => [...paintShares(code).keys()]).filter((slot) => slot > 0));
}

/** The grams each slot took, all plates together, of a sliced project: with supports, the wipe tower and flushing. @param {string} info slice_info.config @returns {Map<number, number>} */
export function slotGrams(info) {
  const out = new Map();
  for (const [tag] of info.matchAll(/<filament\b[^>]*>/g)) {
    const id = Number(tag.match(/\bid="(\d+)"/)?.[1]);
    const g = Number(tag.match(/\bused_g="([\d.]+)"/)?.[1]);
    if (id && g) out.set(id, (out.get(id) || 0) + g);
  }
  return out;
}

/** The slots its parts are set to: a part's own, else its object's (1 without any). @param {string} modelSettings @returns {Set<number>} */
function partSlots(modelSettings) {
  const slotIn = (/** @type {string} */ s) => Number(s.match(/key="extruder" value="(\d+)"/)?.[1]) || 0;
  const out = new Set();
  for (const [, object] of modelSettings.matchAll(/<object\b[^>]*>([\s\S]*?)<\/object>/g)) {
    const [own, ...parts] = object.split(/<part\b/);
    const base = slotIn(own) || 1;
    for (const p of parts.length ? parts : [""]) out.add(slotIn(p) || base);
  }
  return out.size ? out : new Set([1]);
}

/**
 * The filaments a project prints with, each once (it keeps slots nothing uses too): a sliced one's by their grams, else
 * the ones a part is set to or painted with. The brand: its profile's vendor, or for a "Generic"
 * one what your own profile's name starts with ("Devil Design PETG Calibrated").
 * @param {any} ps project_settings @param {string} modelSettings model_settings.config
 * @param {Set<number>} [painted] @param {Map<number, number>} [grams]
 * @returns {import("../filaments/filaments.js").Used[]}
 */
export function usedFilaments(ps, modelSettings, painted = new Set(), grams = new Map()) {
  const list = (/** @type {any} */ v) => (Array.isArray(v) ? v : []);
  const parts = partSlots(modelSettings);
  const found = list(ps.filament_type).flatMap((type, i) => {
    const material = String(type || "").trim();
    const slot = i + 1;
    if (!material || !(grams.size ? grams.has(slot) : parts.has(slot) || painted.has(slot))) return [];
    const vendor = String(list(ps.filament_vendor)[i] || "").trim();
    const profile = String(list(ps.filament_settings_id)[i] || "");
    const at = profile.toLowerCase().indexOf(material.toLowerCase());
    const named = at > 0 ? profile.slice(0, at).trim() : "";
    const brand = vendor && !/^generic$/i.test(vendor) ? vendor : /^generic$/i.test(named) ? "" : named;
    const density = parseFloat(list(ps.filament_density)[i]);
    return [
      {
        brand,
        material,
        color: String(list(ps.filament_colour)[i] || ""),
        density: density > 0 ? density : null,
        profile,
        grams: grams.get(slot) || null,
        painted: !parts.has(slot) && painted.has(slot),
      },
    ];
  });
  return mergeUsed(found);
}

/** The same filament once: its grams added up. @param {import("../filaments/filaments.js").Used[]} list */
export function mergeUsed(list) {
  /** @type {Map<string, import("../filaments/filaments.js").Used>} */
  const out = new Map();
  for (const u of list) {
    const had = out.get(usedKey(u));
    if (!had) out.set(usedKey(u), { ...u });
    else {
      had.painted = had.painted && u.painted;
      if (u.estimated) had.estimated = true;
      had.grams = (had.grams || 0) + (u.grams || 0) || null;
    }
  }
  return [...out.values()];
}

function decodeXml(s) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * An STL's (binary or ASCII) bounding box [x, y, z], volume (mm³, from the signed tetrahedra; a closed mesh), surface
 * area (mm²) and mesh.
 */
export async function stlGeometry(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let volume = 0;
  let area = 0;
  /** @type {number[]} */
  const xyz = [];
  const tri = (a, b, c) => {
    xyz.push(...a, ...b, ...c);
    for (const v of [a, b, c])
      for (let k = 0; k < 3; k++) {
        if (v[k] < min[k]) min[k] = v[k];
        if (v[k] > max[k]) max[k] = v[k];
      }
    volume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
  };
  const n = buf.length >= 84 ? dv.getUint32(80, true) : 0;
  if (buf.length >= 84 && 84 + n * 50 === buf.length) {
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12;
      const v = (k) => [
        dv.getFloat32(o + k * 12, true),
        dv.getFloat32(o + k * 12 + 4, true),
        dv.getFloat32(o + k * 12 + 8, true),
      ];
      tri(v(0), v(1), v(2));
    }
  } else {
    const txt = new TextDecoder().decode(buf);
    const vs = [...txt.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
      Number(m[3]),
    ]);
    for (let i = 0; i + 2 < vs.length; i += 3) tri(vs[i], vs[i + 1], vs[i + 2]);
  }
  if (min[0] === Infinity) return null;
  return {
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    volume: Math.abs(volume),
    area,
    mesh: {
      xyz: Float64Array.from(xyz),
      tri: Int32Array.from({ length: xyz.length / 3 }, (_, i) => i),
      paint: new Map(),
    },
  };
}

/** Bounding box [x, y, z] of an STL (binary or ASCII). */
export async function stlSize(blob) {
  return (await stlGeometry(blob))?.size ?? null;
}
