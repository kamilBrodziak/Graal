// @ts-check
// Read what we need from Bambu Studio / Orca 3MF project files and from STL files.
import { openZip } from "./zip.js";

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
    thumbnail: null,
  };

  const plateNums = new Set();
  for (const n of names) {
    const m = n.match(/^Metadata\/plate_(\d+)\.(png|json)$/) || n.match(/^Metadata\/plate_(\d+)\.gcode$/);
    if (m) plateNums.add(Number(m[1]));
  }
  out.plates = plateNums.size;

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

  const thumbName = ["Metadata/plate_1.png", "Metadata/thumbnail.png", "Metadata/plate_1_small.png"].find((n) =>
    zip.has(n),
  );
  if (thumbName) out.thumbnail = new Blob([await zip.read(thumbName)], { type: "image/png" });
  return out;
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
 * An STL's (binary or ASCII) bounding box [x, y, z], volume (mm³, from the signed tetrahedra; a closed mesh) and
 * surface area (mm²).
 */
export async function stlGeometry(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let volume = 0;
  let area = 0;
  const tri = (a, b, c) => {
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
  return { size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], volume: Math.abs(volume), area };
}

/** g/cm³ of common filaments (Bambu's / typical datasheets). */
export const DENSITY = { PLA: 1.24, PETG: 1.27, ABS: 1.04, ASA: 1.07, TPU: 1.21, PC: 1.2, PA: 1.14 };

const num = (v, d) => {
  const x = parseFloat(String(first(v) ?? "").replace("%", ""));
  return Number.isFinite(x) && x > 0 ? x : d;
};

/**
 * Filament weight estimated from the meshes, when the 3MF isn't sliced: shells (walls, top / bottom) as surface
 * × their thickness, the rest at the infill density, × the filament's density. Print settings from the 3MF
 * (project_settings) or common defaults. Within roughly ±20 %; the panel marks it "≈".
 * @param {{ volume: number, area: number }} geo mm³, mm² (all parts, copies included)
 * @param {any} [ps] the 3MF's project settings
 * @returns {number} grams
 */
export function estimateGrams(geo, ps = null) {
  if (!geo || !(geo.volume > 0)) return 0;
  const lineWidth = /%/.test(String(first(ps?.line_width) ?? "")) ? 0.42 : num(ps?.line_width, 0.42);
  const walls = num(ps?.wall_loops, 2) * lineWidth;
  const layer = num(ps?.layer_height, 0.2);
  const topBottom = ((num(ps?.top_shell_layers, 5) + num(ps?.bottom_shell_layers, 3)) / 2) * layer;
  const shell = Math.min(geo.volume, geo.area * ((walls + topBottom) / 2));
  const infill = num(ps?.sparse_infill_density, 15) / 100;
  const type = String(first(ps?.filament_type) || "PLA").toUpperCase();
  const density = DENSITY[type] ?? DENSITY.PLA;
  return Math.round(((shell + infill * (geo.volume - shell)) / 1000) * density);
}

/** Bounding box [x, y, z] of an STL (binary or ASCII). */
export async function stlSize(blob) {
  return (await stlGeometry(blob))?.size ?? null;
}
