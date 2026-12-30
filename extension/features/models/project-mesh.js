// @ts-check
// The parts a 3MF project prints: their meshes where they stand on the plates, the filament slot of each, the colours
// painted on them, and the print settings of their own. For the filament estimate (estimate.js).

/**
 * @typedef {{ xyz: Float64Array, tri: Int32Array, paint: Map<number, string> }} Mesh three coordinates a vertex, three
 *   vertices a triangle; paint: a triangle's paint code (paintShares)
 * @typedef {{ mesh: Mesh, matrix: number[], slot: number }} Part matrix: 3MF's 12 numbers (rows of 3)
 * @typedef {{ plate: number, parts: Part[], settings: Record<string, string> }} Instance a printed object, on its plate (1…)
 */

const attr = (/** @type {string} */ tag, /** @type {string} */ name) =>
  tag.match(new RegExp(`(?:^|[\\s:])${name}="([^"]*)"`))?.[1] ?? "";
const UNIT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const matrixOf = (/** @type {string} */ s) => {
  const m = s.trim().split(/\s+/).map(Number);
  return m.length === 12 && m.every(Number.isFinite) ? m : UNIT;
};

/** First `a`, then `b`. @param {number[]} a @param {number[]} b */
export function combine(a, b) {
  const out = [];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++)
      out.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c] + (r === 3 ? b[9 + c] : 0));
  return out;
}

/** An `<object>`'s mesh, or null without one. @param {string} xml @returns {Mesh | null} */
export function meshOf(xml) {
  /** @type {number[]} */
  const xyz = [];
  for (const [tag] of xml.matchAll(/<vertex\b[^>]*>/g)) {
    const m = /x="([^"]+)"\s+y="([^"]+)"\s+z="([^"]+)"/.exec(tag);
    if (m) xyz.push(+m[1], +m[2], +m[3]);
    else xyz.push(+attr(tag, "x"), +attr(tag, "y"), +attr(tag, "z"));
  }
  /** @type {number[]} */
  const tri = [];
  const paint = new Map();
  for (const [tag] of xml.matchAll(/<triangle\b[^>]*>/g)) {
    const m = /v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"/.exec(tag);
    if (m) tri.push(+m[1], +m[2], +m[3]);
    else tri.push(+attr(tag, "v1"), +attr(tag, "v2"), +attr(tag, "v3"));
    // Bambu Studio / Orca; PrusaSlicer's name for the same code
    const code = /(?:paint_color|mmu_segmentation)="([0-9A-Fa-f]+)"/.exec(tag)?.[1];
    if (code) paint.set(tri.length / 3 - 1, code);
  }
  return tri.length ? { xyz: Float64Array.from(xyz), tri: Int32Array.from(tri), paint } : null;
}

/**
 * What share of a triangle each slot has: its paint code is a tree of its parts, in hexadecimal digits from the last
 * one (TriangleSelector): a digit's low two bits say in how many it's split, the others its slot (3: the next digit has
 * the rest; 0: the part's own).
 * @param {string} code @returns {Map<number, number>} slot -> share
 */
export function paintShares(code) {
  const out = new Map();
  let i = code.length;
  const digit = () => (i > 0 ? parseInt(code[--i], 16) : 0);
  // the parts still to be read, the size of each
  const left = [1];
  while (left.length && i > 0) {
    const size = left.pop() || 0;
    const n = digit();
    if (n & 3) for (let k = 0; k <= (n & 3); k++) left.push(size / ((n & 3) + 1));
    else {
      const slot = n >> 2 === 3 ? digit() + 3 : n >> 2;
      out.set(slot, (out.get(slot) || 0) + size);
    }
  }
  return out;
}

/** What each object of a project is set to: Bambu Studio / Orca's model_settings, PrusaSlicer's Slic3r_PE_model. @param {string} xml */
export function objectSettings(xml) {
  /** @type {Map<string, { own: Record<string, string>, parts: { id: string, kind: string, own: Record<string, string> }[] }>} */
  const out = new Map();
  const read = (/** @type {string} */ s) =>
    Object.fromEntries(
      [...s.matchAll(/<metadata\b[^>]*\bkey="([^"]*)"[^>]*\bvalue="([^"]*)"/g)].map((m) => [m[1], m[2]]),
    );
  for (const [, id, body] of xml.matchAll(/<object id="(\d+)"[^>]*>([\s\S]*?)<\/object>/g)) {
    const [own, ...parts] = body.split(/<(?:part|volume)\b/);
    out.set(id, {
      own: read(own),
      parts: parts.map((p) => {
        const s = read(p);
        return { id: attr(p.slice(0, p.indexOf(">")), "id"), kind: attr(p, "subtype") || s.volume_type || "", own: s };
      }),
    });
  }
  return out;
}

/** The plate of each object's copy ("<object>:<copy>"); none known: null. @param {string} xml */
export function platesOf(xml) {
  const out = new Map();
  let plate = 0;
  for (const [, body] of xml.matchAll(/<plate>([\s\S]*?)<\/plate>/g)) {
    plate = Number(body.match(/key="plater_id" value="(\d+)"/)?.[1]) || plate + 1;
    for (const [, inst] of body.matchAll(/<model_instance>([\s\S]*?)<\/model_instance>/g)) {
      const id = inst.match(/key="object_id" value="(\d+)"/)?.[1];
      out.set(`${id}:${inst.match(/key="instance_id" value="(\d+)"/)?.[1] || 0}`, plate);
    }
  }
  return plate ? out : null;
}

const PRINTED = /^(|normal_part|ModelPart|model_part)$/;

/**
 * The objects a 3MF prints: the ones on its plates (a project without plates: all of them). Parts that only change how
 * others print (modifiers, support blockers) are left out.
 * @param {{ names: () => string[], text: (name: string) => Promise<string | null> }} zip @returns {Promise<Instance[]>}
 */
export async function readInstances(zip) {
  const root = (await zip.text("3D/3dmodel.model")) || "";
  const model = (await zip.text("Metadata/model_settings.config")) || "";
  const sets = objectSettings(model || (await zip.text("Metadata/Slic3r_PE_model.config")) || "");
  const plates = platesOf(model);
  /** @type {Map<string, Map<string, { mesh: Mesh | null, parts: { path: string, id: string, matrix: number[] }[] }>>} */
  const files = new Map();
  const objectsIn = async (/** @type {string} */ path) => {
    const had = files.get(path);
    if (had) return had;
    const xml = path ? (await zip.text(path.replace(/^\//, ""))) || "" : root;
    const out = new Map();
    files.set(path, out);
    for (const [, head, body] of xml.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g))
      out.set(attr(head, "id"), {
        mesh: meshOf(body),
        parts: [...body.matchAll(/<component\b[^>]*>/g)].map(([c]) => ({
          path: attr(c, "path") || path,
          id: attr(c, "objectid"),
          matrix: matrixOf(attr(c, "transform")),
        })),
      });
    return out;
  };
  /** @returns {Promise<{ id: string, mesh: Mesh, matrix: number[] }[]>} */
  const meshesOf = async (
    /** @type {string} */ path,
    /** @type {string} */ id,
    /** @type {number[]} */ matrix,
    deep = 0,
  ) => {
    const o = (await objectsIn(path)).get(id);
    if (!o || deep > 8) return [];
    const out = o.mesh ? [{ id, mesh: o.mesh, matrix }] : [];
    for (const c of o.parts) out.push(...(await meshesOf(c.path, c.id, combine(c.matrix, matrix), deep + 1)));
    return out;
  };

  /** @type {Instance[]} */
  const out = [];
  const copies = new Map();
  for (const [item] of (root.match(/<build\b[\s\S]*<\/build>/)?.[0] || "").matchAll(/<item\b[^>]*>/g)) {
    const id = attr(item, "objectid");
    const copy = copies.get(id) || 0;
    copies.set(id, copy + 1);
    const plate = plates ? plates.get(`${id}:${copy}`) : 1;
    if (!plate || attr(item, "printable") === "0") continue;
    const set = sets.get(id);
    const slot = Number(set?.own.extruder) || 1;
    const meshes = await meshesOf("", id, matrixOf(attr(item, "transform")));
    /** @type {Part[]} */
    const parts = [];
    meshes.forEach((m, i) => {
      const p = set?.parts.find((x) => x.id === m.id) || (set?.parts.length === meshes.length ? set.parts[i] : null);
      if (p && !PRINTED.test(p.kind)) return;
      parts.push({ mesh: m.mesh, matrix: m.matrix, slot: Number(p?.own.extruder) || slot });
    });
    if (parts.length)
      out.push({ plate, parts, settings: { ...set?.own, ...(set?.parts.length === 1 ? set.parts[0].own : {}) } });
  }
  return out;
}
