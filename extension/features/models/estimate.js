// @ts-check
// A model's filament weight worked out from its meshes, when no slicer said it: a small slicer's idea of each part. Layer by
// layer on a grid: solid within the walls and under tops / over bottoms, infill in the rest; then the colours painted
// on it, and what changing filament takes (flushing, the prime tower). Supports aren't in it. Against Bambu Studio on 40
// projects it's 1.5 % off on average, 4 % at most.
import { paintShares } from "./project-mesh.js";

/** g/cm³ of common filaments (Bambu's / typical datasheets). */
export const DENSITY = { PLA: 1.24, PETG: 1.27, ABS: 1.04, ASA: 1.07, TPU: 1.21, PC: 1.2, PA: 1.14 };

const first = (/** @type {any} */ v) => (Array.isArray(v) ? v[0] : v);
const num = (/** @type {any} */ v, /** @type {number} */ d) => {
  const x = parseFloat(String(first(v) ?? "").replace("%", ""));
  return Number.isFinite(x) && x >= 0 ? x : d;
};

/** Infill patterns that take more filament than their density says (measured on sliced projects). @type {Record<string, number>} */
const LAID = { gyroid: 1.28 };

/**
 * The print settings the estimate needs, mm. @param {any} ps project_settings (Bambu Studio's names) or null
 * @param {Record<string, any>} [own] the object's own
 */
export function printSettings(ps, own = {}) {
  const get = (/** @type {string} */ k) => own[k] ?? ps?.[k];
  const nozzle = num(ps?.nozzle_diameter, 0.4) || 0.4;
  const width = (/** @type {string} */ k) => {
    const v = String(first(get(k)) ?? "");
    const n = parseFloat(v);
    return n > 0 ? (v.includes("%") ? (n / 100) * nozzle : n) : 0;
  };
  const line = width("line_width") || nozzle * 1.05;
  const outer = width("outer_wall_line_width") || line;
  const inner = width("inner_wall_line_width") || line;
  const loops = Math.round(num(get("wall_loops"), 2));
  const layer = num(get("layer_height"), 0.2) || 0.2;
  const solid = (/** @type {string} */ side, /** @type {number} */ d) =>
    Math.max(num(get(`${side}_shell_layers`), d), Math.ceil(num(get(`${side}_shell_thickness`), 0) / layer - 0.01)) *
    layer;
  return {
    layer,
    wall: loops ? outer + (loops - 1) * inner : 0,
    top: num(get("top_shell_layers"), 5) ? solid("top", 5) : 0,
    bottom: num(get("bottom_shell_layers"), 3) ? solid("bottom", 3) : 0,
    infill: Math.min(
      1,
      (num(get("sparse_infill_density"), 15) / 100) * (LAID[String(first(get("sparse_infill_pattern")))] || 1),
    ),
    /** an infill area smaller than this is printed solid, mm² */
    small: num(get("minimum_sparse_infill_area"), 15),
    colorTop: num(get("top_color_penetration_layers"), 5) * layer,
    colorBottom: num(get("bottom_color_penetration_layers"), 3) * layer,
  };
}

/** The most cells a part's grid has, and the finest one, mm. */
const CELLS = 60_000;
const FINEST = 0.3;
/** The most layers a part's walls are measured on: the ones between are like the last measured. */
const MEASURED = 20;

/**
 * How much of a part is printed solid: 0–1 (infill counted at its density), with its volume (mm³).
 * @param {{ mesh: import("./project-mesh.js").Mesh, matrix: number[] }[]} parts @param {ReturnType<typeof printSettings>} s
 */
export function partFill(parts, s) {
  // the corners where they stand on the plate
  let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  let count = 0;
  let volume = 0;
  const placed = parts.map(({ mesh, matrix: m }) => {
    const p = new Float64Array(mesh.xyz.length);
    for (let i = 0; i < p.length; i += 3) {
      const [a, b, c] = [mesh.xyz[i], mesh.xyz[i + 1], mesh.xyz[i + 2]];
      const x = (p[i] = a * m[0] + b * m[3] + c * m[6] + m[9]);
      const y = (p[i + 1] = a * m[1] + b * m[4] + c * m[7] + m[10]);
      const z = (p[i + 2] = a * m[2] + b * m[5] + c * m[8] + m[11]);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    count += mesh.tri.length / 3;
    return { p, tri: mesh.tri };
  });
  if (!count || !(z1 > z0)) return { volume: 0, fill: 0 };
  const cell = Math.max(FINEST, Math.sqrt(((x1 - x0 + 1) * (y1 - y0 + 1)) / CELLS));
  const w = Math.ceil((x1 - x0) / cell) + 3;
  const h = Math.ceil((y1 - y0) / cell) + 3;
  // the grid a little off the part's own lines: an edge lands between two cells' centres, not on one
  const [ox, oy] = [x0 - cell * 1.4137, y0 - cell * 1.3819];

  // where each cell's column enters and leaves the part: +z in, -z out
  /** @type {number[]} */
  const at = [];
  /** @type {number[]} */
  const zs = [];
  for (const { p, tri } of placed)
    for (let t = 0; t < tri.length; t += 3) {
      const [i, j, k] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3];
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = [
        p[i], p[i + 1], p[i + 2], p[j], p[j + 1], p[j + 2], p[k], p[k + 1], p[k + 2],
      ]; // prettier-ignore
      volume += ((ax - x0) * ((by - y0) * (cz - z0) - (bz - z0) * (cy - y0)) - (ay - y0) * ((bx - x0) * (cz - z0) - (bz - z0) * (cx - x0)) + (az - z0) * ((bx - x0) * (cy - y0) - (by - y0) * (cx - x0))) / 6; // prettier-ignore
      const d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(d) < 1e-9) continue;
      const r0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - oy) / cell));
      const r1 = Math.min(h - 1, Math.floor((Math.max(ay, by, cy) - oy) / cell));
      for (let r = r0; r <= r1; r++) {
        const y = oy + r * cell;
        // where this row crosses the triangle
        let lo = Infinity;
        let hi = -Infinity;
        if (ay > y !== by > y) lo = hi = ax + ((y - ay) * (bx - ax)) / (by - ay);
        if (by > y !== cy > y) {
          const q = bx + ((y - by) * (cx - bx)) / (cy - by);
          lo = Math.min(lo, q);
          hi = Math.max(hi, q);
        }
        if (cy > y !== ay > y) {
          const q = cx + ((y - cy) * (ax - cx)) / (ay - cy);
          lo = Math.min(lo, q);
          hi = Math.max(hi, q);
        }
        const c1 = Math.min(w - 1, Math.ceil((hi - ox) / cell) - 1);
        for (let c = Math.max(0, Math.ceil((lo - ox) / cell)); c <= c1; c++) {
          const x = ox + c * cell;
          const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / d;
          const v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / d;
          const z = az + u * (bz - az) + v * (cz - az) - z0 + 1;
          at.push(r * w + c);
          zs.push(d > 0 ? -z : z);
        }
      }
    }
  volume = Math.abs(volume);

  // each column's stretches inside the part, bottom to top
  const size = w * h;
  const start = new Int32Array(size + 1);
  for (const c of at) start[c + 1]++;
  for (let c = 0; c < size; c++) start[c + 1] += start[c];
  const cross = new Float64Array(at.length);
  const next = start.slice();
  at.forEach((c, i) => (cross[next[c]++] = zs[i]));
  const from = new Float32Array(at.length);
  const to = new Float32Array(at.length);
  const used = new Int32Array(size);
  /** @type {number[]} */
  const cols = [];
  for (let c = 0; c < size; c++) {
    if (start[c] === start[c + 1]) continue;
    const list = Array.from(cross.subarray(start[c], start[c + 1])).sort((a, b) => Math.abs(a) - Math.abs(b) || b - a);
    let deep = 0;
    let n = 0;
    for (const z of list) {
      if (z > 0 && deep++ === 0) from[start[c] + n] = z - 1;
      if (z < 0 && deep > 0 && --deep === 0) to[start[c] + n++] = -z - 1;
    }
    used[c] = n;
    if (n) cols.push(c);
  }

  // layer by layer
  const layers = Math.max(1, Math.round((z1 - z0) / s.layer));
  const now = new Int32Array(size); // the stretch each column is at
  const inside = new Uint8Array(size);
  const step = Math.max(1, Math.ceil(layers / MEASURED));
  const field = new Float32Array(size);
  let [all, printed] = [0, 0];
  let before = -1;
  let measuredAt = -step;
  /** how much of each cell is in no wall, for the last measured layer @type {Float32Array} */
  let core = new Float32Array(size);
  for (let l = 0; l < layers; l++) {
    const z = (l + 0.5) * s.layer;
    let hash = 0;
    let n = 0;
    for (const c of cols) {
      const [a, b] = [start[c], used[c]];
      while (now[c] < b && to[a + now[c]] <= z) now[c]++;
      const on = now[c] < b && from[a + now[c]] <= z ? 1 : 0;
      inside[c] = on;
      if (on) {
        n++;
        hash = (Math.imul(hash, 31) + c) | 0;
      }
    }
    if (!n) continue;
    if (hash !== before && (l - measuredAt >= step || before === -1)) {
      core = coreOf(inside, w, h, s.wall / cell, s.small / (cell * cell), field);
      [before, measuredAt] = [hash, l];
    }
    let sparse = 0;
    for (const c of cols) {
      if (!inside[c]) continue;
      if (!core[c]) continue;
      const k = start[c] + now[c];
      if (to[k] - z > s.top && z - from[k] > s.bottom) sparse += core[c];
    }
    all += n;
    printed += n - sparse + s.infill * sparse;
  }
  return { volume, fill: all ? printed / all : 1 };
}

/**
 * How much of each cell is further inside than the walls (0–1), without the patches too small for infill.
 * @param {Uint8Array} inside @param {number} w @param {number} h @param {number} wall in cells @param {number} small in cells
 * @param {Float32Array} d room for the distances
 */
function coreOf(inside, w, h, wall, small, d) {
  // how far each cell is from the outside, squared (Felzenszwalb's two passes), only as far as the walls go
  const far = Math.ceil(wall) + 2;
  const limit = far * far;
  for (let y = 0; y < h; y++) {
    let run = far;
    for (let c = y * w, e = c + w; c < e; c++) d[c] = run = inside[c] ? Math.min(far, run + 1) : 0;
    run = far;
    for (let c = y * w + w - 1, e = y * w; c >= e; c--) {
      run = inside[c] ? Math.min(far, run + 1) : 0;
      if (run < d[c]) d[c] = run;
    }
  }
  // the edge runs half a cell before the first cell outside
  const core = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = y * w + x;
      if (!inside[c]) continue;
      let best = limit;
      for (let k = -far; k <= far; k++) {
        const r = y + k;
        const v = r < 0 || r >= h ? 0 : d[c + k * w];
        const q = v * v + k * k;
        if (q < best) best = q;
      }
      const over = Math.sqrt(best) - wall;
      if (over > 0) core[c] = Math.min(1, over);
    }
  if (small > 1) {
    const stack = [];
    const seen = new Uint8Array(w * h);
    for (let c = 0; c < core.length; c++) {
      if (!core[c] || seen[c]) continue;
      const patch = [c];
      seen[c] = 1;
      stack.push(c);
      while (stack.length) {
        const q = stack.pop() || 0;
        for (const e of [q - 1, q + 1, q - w, q + w])
          if (core[e] && !seen[e]) {
            seen[e] = 1;
            stack.push(e);
            patch.push(e);
          }
      }
      if (patch.length < small) for (const q of patch) core[q] = 0;
    }
  }
  return core;
}

/**
 * What's painted on a part: each slot's volume (mm³) and the heights it's at.
 * @param {import("./project-mesh.js").Part} part @param {ReturnType<typeof printSettings>} s
 */
export function painted(part, s) {
  /** @type {Map<number, { volume: number, spans: [number, number][] }>} */
  const out = new Map();
  const { mesh, matrix: m } = part;
  for (const [t, code] of mesh.paint) {
    const v = [0, 1, 2].map((k) => {
      const i = mesh.tri[t * 3 + k] * 3;
      const [a, b, c] = [mesh.xyz[i], mesh.xyz[i + 1], mesh.xyz[i + 2]];
      return [0, 1, 2].map((q) => a * m[q] + b * m[3 + q] + c * m[6 + q] + m[9 + q]);
    });
    const [u, w] = [1, 2].map((k) => v[k].map((x, q) => x - v[0][q]));
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const flat = Math.abs(n[2]) / 2;
    const side = Math.hypot(n[0], n[1]) / 2;
    const deep = n[2] > 0 ? s.colorTop : s.colorBottom;
    const [lo, hi] = [Math.min(...v.map((x) => x[2])), Math.max(...v.map((x) => x[2]))];
    for (const [slot, share] of paintShares(code)) {
      if (!slot || slot === part.slot) continue;
      const had = out.get(slot) || { volume: 0, spans: [] };
      out.set(slot, had);
      had.volume += share * (flat * deep * PAINTED + side * s.wall);
      had.spans.push(flat > side * 0.1 ? (n[2] > 0 ? [lo - deep, hi] : [lo, hi + deep]) : [lo, hi]);
    }
  }
  return out;
}

/** The part of the layers under a painted face that's really its colour (measured on sliced projects). */
const PAINTED = 0.8;
/** What a plate takes before its first layer (the nozzle's cleaning line), mm³. */
const START = 330;
/** What each change of filament takes besides the flushing: the prime tower's, mm³. */
const PRIME = 45;

/**
 * A project's estimated grams, by slot. @param {import("./project-mesh.js").Instance[]} instances @param {any} ps its settings
 * @param {(slot: number) => number} densityOf g/cm³
 * @param {() => Promise<void>} [pause] between parts: the page stays usable
 * @returns {Promise<Map<number, number>>}
 */
export async function estimateProject(instances, ps, densityOf, pause = async () => {}) {
  /** mm³ by slot */
  const total = new Map();
  const add = (/** @type {number} */ slot, /** @type {number} */ v) => total.set(slot, (total.get(slot) || 0) + v);
  /** the same part again is counted once and used again: by its size and settings @type {Map<string, { volume: number, fill: number }>} */
  const known = new Map();
  /** plate -> layer -> its slots @type {Map<number, Map<number, Set<number>>>} */
  const plates = new Map();
  for (const it of instances) {
    const s = printSettings(ps, it.settings);
    const key = `${JSON.stringify(s)}|${it.parts.map(likeness).join("|")}`;
    let got = known.get(key);
    if (!got) {
      await pause();
      got = partFill(it.parts, s);
      known.set(key, got);
    }
    const printed = got.volume * got.fill;
    // the object's parts in different slots: by their own volume
    const sizes = it.parts.map((p) => (it.parts.length > 1 ? partVolume(p) : 1));
    const sum = sizes.reduce((a, b) => a + b, 0) || 1;
    const low = lowest(it.parts);
    const layers = plates.get(it.plate) || new Map();
    plates.set(it.plate, layers);
    const mark = (/** @type {number} */ slot, /** @type {number} */ from, /** @type {number} */ to) => {
      for (let l = Math.max(0, Math.floor((from - low) / s.layer + 0.01)); l < (to - low) / s.layer - 0.01; l++)
        layers.set(l, (layers.get(l) || new Set()).add(slot));
    };
    it.parts.forEach((p, i) => {
      let own = (printed * sizes[i]) / sum;
      const [from, to] = heights(p);
      mark(p.slot, from, to);
      for (const [slot, c] of painted(p, s)) {
        const v = Math.min(c.volume, own / 2);
        own -= v;
        add(slot, v);
        for (const [a, b] of c.spans) mark(slot, a, b);
      }
      add(p.slot, own);
    });
  }

  // changing filament: a layer starts with the one the last ended with
  const matrix = (ps?.flush_volumes_matrix || []).map(Number).filter((/** @type {number} */ v) => v > 0);
  const flush = matrix.reduce((/** @type {number} */ a, /** @type {number} */ v) => a + v, 0) / (matrix.length || 1);
  const change = flush * num(ps?.flush_multiplier, 1) + PRIME;
  for (const layers of plates.values()) {
    let last = 0;
    add(Math.min(...(layers.get(0) || [1])), START);
    for (const l of [...layers.keys()].sort((a, b) => a - b)) {
      const on = [...(layers.get(l) || [])];
      const order = on.includes(last) ? [last, ...on.filter((x) => x !== last)] : on;
      for (const slot of order) {
        if (last && slot !== last) add(slot, change);
        last = slot;
      }
    }
  }
  const flow = num(ps?.filament_flow_ratio, 1) || 1;
  return new Map([...total].map(([slot, v]) => [slot, (v / 1000) * densityOf(slot) * flow]));
}

/** @param {{ mesh: import("./project-mesh.js").Mesh, matrix: number[] }} p */
function heights({ mesh, matrix: m }) {
  let [lo, hi] = [Infinity, -Infinity];
  for (let i = 0; i < mesh.xyz.length; i += 3) {
    const z = mesh.xyz[i] * m[2] + mesh.xyz[i + 1] * m[5] + mesh.xyz[i + 2] * m[8] + m[11];
    if (z < lo) lo = z;
    if (z > hi) hi = z;
  }
  return [lo, hi];
}
const lowest = (/** @type {import("./project-mesh.js").Part[]} */ parts) =>
  Math.min(...parts.map((p) => heights(p)[0]));

/** @param {{ mesh: import("./project-mesh.js").Mesh, matrix: number[] }} p */
function partVolume({ mesh, matrix: m }) {
  const { xyz, tri } = mesh;
  let v = 0;
  for (let t = 0; t < tri.length; t += 3) {
    const [i, j, k] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3];
    v += xyz[i] * (xyz[j + 1] * xyz[k + 2] - xyz[j + 2] * xyz[k + 1]) - xyz[i + 1] * (xyz[j] * xyz[k + 2] - xyz[j + 2] * xyz[k]) + xyz[i + 2] * (xyz[j] * xyz[k + 1] - xyz[j + 1] * xyz[k]); // prettier-ignore
  }
  const turn =
    m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  return Math.abs((v / 6) * turn);
}

/** What makes two parts the same for the estimate: the mesh, and how it's turned (a copy is another object in the 3MF). */
const likeness = (/** @type {import("./project-mesh.js").Part} */ p) =>
  [p.mesh.tri.length, partVolume(p).toFixed(1), ...p.matrix.slice(0, 9).map((x) => x.toFixed(3)), ...heights(p).map((z) => z.toFixed(2)).slice(1).map((z) => (Number(z) - heights(p)[0]).toFixed(2))].join(","); // prettier-ignore

/** An STL's parts as a project on one plate: { mesh, count }. @param {{ mesh: import("./project-mesh.js").Mesh, count: number }[]} list @returns {import("./project-mesh.js").Instance[]} */
export const stlInstances = (list) =>
  list.flatMap(({ mesh, count }) =>
    Array.from({ length: count }, () => ({
      plate: 1,
      parts: [{ mesh, matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], slot: 1 }],
      settings: {},
    })),
  );
