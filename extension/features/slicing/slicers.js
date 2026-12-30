// @ts-check
// The slicers Graal can have slice a 3MF (Bambu Studio, OrcaSlicer, PrusaSlicer): which one a project goes to, what it
// PrusaSlicer needs told about another slicer's, and what came back read into grams and errors.

/** @typedef {"bambu" | "orca" | "prusa"} Slicer */

/** Their names, in the order Settings lists them. @type {Record<Slicer, string>} */
export const SLICERS = { bambu: "Bambu Studio", orca: "OrcaSlicer", prusa: "PrusaSlicer" };

/**
 * The slicer for a project: the one that saved it when it's installed, else the one you prefer, else any that can read
 * its settings (PrusaSlicer's own projects only PrusaSlicer can). "" none.
 * @param {string} savedBy threemf.js savedBy @param {string[]} installed @param {string} [preferred] @returns {Slicer | ""}
 */
export function pickSlicer(savedBy, installed, preferred = "") {
  const order = savedBy === "prusa" ? ["prusa"] : [savedBy, preferred, "bambu", "orca", "prusa"];
  return /** @type {Slicer | ""} */ (order.find((s) => s && installed.includes(s)) || "");
}

/* ---------- for PrusaSlicer ---------- */

const first = (/** @type {any} */ v) => (Array.isArray(v) ? v[0] : v);

/** PrusaSlicer's names for the infill patterns it calls otherwise. @type {Record<string, string>} */
const PATTERNS = {
  zigzag: "rectilinear",
  "zig-zag": "rectilinear",
  crosshatch: "gyroid",
  "tri-hexagon": "stars",
  alignedrectilinear: "alignedrectilinear",
};
const KNOWN = [
  "grid",
  "line",
  "cubic",
  "triangles",
  "gyroid",
  "honeycomb",
  "adaptivecubic",
  "supportcubic",
  "lightning",
];

/** PrusaSlicer's setting -> Bambu Studio's, of numbers taken over as they are. */
const SAME = {
  layer_height: "layer_height",
  first_layer_height: "initial_layer_print_height",
  perimeters: "wall_loops",
  top_solid_layers: "top_shell_layers",
  bottom_solid_layers: "bottom_shell_layers",
  top_solid_min_thickness: "top_shell_thickness",
  bottom_solid_min_thickness: "bottom_shell_thickness",
  fill_density: "sparse_infill_density",
  extrusion_width: "line_width",
  external_perimeter_extrusion_width: "outer_wall_line_width",
  perimeter_extrusion_width: "inner_wall_line_width",
  infill_extrusion_width: "sparse_infill_line_width",
  solid_infill_extrusion_width: "internal_solid_infill_line_width",
  top_infill_extrusion_width: "top_surface_line_width",
  first_layer_extrusion_width: "initial_layer_line_width",
  filament_density: "filament_density",
  filament_diameter: "filament_diameter",
  extrusion_multiplier: "filament_flow_ratio",
  nozzle_diameter: "nozzle_diameter",
  perimeter_generator: "wall_generator",
  support_material: "enable_support",
};

/** A Bambu Studio / OrcaSlicer project's settings as a PrusaSlicer config file, for a square bed of `bed` mm. @param {any} settings @param {number} bed */
export function prusaIni(settings, bed) {
  const lines = Object.entries(SAME).flatMap(([to, from]) => {
    const v = first(settings[from]);
    return v === undefined || v === "" || (to.endsWith("_width") && !Number.parseFloat(v)) ? [] : [`${to} = ${v}`];
  });
  const pattern = String(first(settings.sparse_infill_pattern) || "grid").toLowerCase();
  lines.push(`fill_pattern = ${PATTERNS[pattern] || (KNOWN.includes(pattern) ? pattern : "grid")}`);
  lines.push(`bed_shape = 0x0,${bed}x0,${bed}x${bed},0x${bed}`);
  return [...lines, "skirts = 0", "brim_width = 0", "binary_gcode = 0", ""].join("\n");
}

/** One bed that holds all the plates of a project the way they're laid out (mm). @param {number} plates @param {number} bed */
export const oneBed = (plates, bed) => Math.ceil(Math.ceil(Math.sqrt(plates)) * bed * 1.7);

/* ---------- what came back ---------- */

/**
 * @typedef {{ plate: number, exit: number, error?: string, info?: string, used?: string, log?: string }} Run one go of
 *   the slicer: all the plates (0) or one; info: Bambu Studio's slice_info.config, used: PrusaSlicer's "filament used [g]"
 * @typedef {{ plate: number, text: string }} Failure plate 0: the whole file
 */

/** The grams by slot in a slice_info.config. @param {string} info @returns {Record<number, number>} */
export function infoGrams(info) {
  /** @type {Record<number, number>} */
  const out = {};
  for (const [tag] of info.matchAll(/<filament\s[^>]*>/g)) {
    const at = (/** @type {string} */ k) => Number(tag.match(new RegExp(`\\s${k}="([^"]*)"`))?.[1]);
    const [slot, g] = [at("id"), at("used_g")];
    if (slot && g) out[slot] = (out[slot] || 0) + g;
  }
  return out;
}

/** A path with your Windows name in it isn't for pasting anywhere. @param {string} s */
const withoutHome = (s) => s.replace(/[a-z]:[\\/]Users[\\/][^\\/"\n]+/gi, "~");

/**
 * What a slicer's goes at a file say: the grams by slot (or only their total: PrusaSlicer on a project of another
 * slicer), the plates it couldn't slice, and why.
 * @param {Run[]} runs @param {{ slicer: Slicer, savedBy: string, noOutput: string }} opts noOutput: said when it gave no reason
 * @returns {{ grams?: Record<number, number>, total?: number, missing?: number[], errors?: Failure[], log?: string }}
 */
export function readRuns(runs, { slicer, savedBy, noOutput }) {
  /** @type {Record<number, number>} */
  const grams = {};
  const good = runs.filter((r) => !r.exit && (r.info || r.used));
  for (const r of good) {
    const own = r.info
      ? infoGrams(r.info)
      : Object.fromEntries((r.used || "").split(/[,;]/).map((g, i) => [i + 1, Number(g)]));
    for (const [slot, g] of Object.entries(own)) if (g) grams[+slot] = (grams[+slot] || 0) + g;
  }
  // all the plates at once failed: each on its own says which can't be
  const tries = runs.length > 1 ? runs.filter((r) => r.plate) : runs;
  const bad = good.some((r) => !r.plate) ? [] : tries.filter((r) => !good.includes(r));
  const sum = Object.values(grams).reduce((a, g) => a + g, 0);
  const round = (/** @type {number} */ g) => Math.round(g * 100) / 100;
  const log = bad.map((r) => withoutHome((r.log || "").trim())).find(Boolean);
  return {
    ...(sum && slicer === "prusa" && savedBy !== "prusa"
      ? { total: round(sum) }
      : sum
        ? { grams: Object.fromEntries(Object.entries(grams).map(([k, g]) => [k, round(g)])) }
        : {}),
    ...(bad.length && sum ? { missing: bad.map((r) => r.plate) } : {}),
    ...(bad.length
      ? { errors: bad.map((r) => ({ plate: r.plate, text: withoutHome(r.error || "").trim() || noOutput })) }
      : {}),
    ...(log ? { log: log.slice(-1500) } : {}),
  };
}

/**
 * What sticks out over its plate's edge: slicers refuse the plate, often without saying why. Plates lie in rows, a fifth
 * of a bed apart, as Bambu Studio and OrcaSlicer place them. by: how far, mm.
 * @param {import("../models/project-mesh.js").Instance[]} instances @param {number[]} bed its size @param {number} plates
 * @returns {{ plate: number, name: string, by: number }[]}
 */
export function overEdge(instances, bed, plates) {
  const columns = Math.ceil(Math.sqrt(plates));
  const out = [];
  for (const { plate, parts, settings } of instances) {
    const at = [((plate - 1) % columns) * bed[0] * 1.2, -Math.floor((plate - 1) / columns) * bed[1] * 1.2];
    let by = 0;
    for (const { mesh, matrix: m } of parts)
      for (let i = 0; i < mesh.xyz.length; i += 3)
        for (const c of [0, 1]) {
          const w = mesh.xyz[i] * m[c] + mesh.xyz[i + 1] * m[3 + c] + mesh.xyz[i + 2] * m[6 + c] + m[9 + c] - at[c];
          by = Math.max(by, -w, w - bed[c]);
        }
    if (by > 0.05) out.push({ plate, name: String(settings?.name || ""), by: Math.round(by * 10) / 10 });
  }
  return out;
}

/** OrcaSlicers that stop on projects of today's Bambu Studio (2.3.1 did, 2.5.5 doesn't). @param {string} [version] */
export const oldOrca = (version = "") => /^(1|2\.[0-3])\./.test(version);

/* ---------- starting it ---------- */

/** A value for a batch file's `set "NAME=…"`: nothing in it can end the text or be run. @param {string} s */
const plain = (s) =>
  String(s)
    .replace(/[\r\n"]+/g, " ")
    .replace(/%/g, "%%");

/**
 * The file Windows runs: slice.bat with what it needs to know set above it.
 * @param {string} script @param {{ job?: string, hint?: string, words: Record<string, string> }} about (no job: the script
 * kept in the Graal folder, which finds the run itself)
 */
export function launcher(script, { job = "", hint = "", words }) {
  const say = Object.entries(words).map(([k, v]) => `set "SAY_${k}=${plain(v).replace(/[&|<>^()!]/g, "")}"`);
  return [
    "@echo off",
    "setlocal EnableExtensions DisableDelayedExpansion",
    "chcp 65001 > nul",
    "title Graal",
    ...(job
      ? [`set "JOB=${job.replace(/\W/g, "")}"`, `set "HINT=${plain(hint)}"`]
      : ['if not "%~1"=="slice" set "JOB="', 'set "HINT="']),
    ...say,
    "",
    script,
  ]
    .join("\n")
    .replace(/\r?\n/g, "\r\n");
}

/** What the script found: { root (the Graal folder's path), slicers: { bambu: version… } }, null while it's looking. @param {string | null} text */
export function readReady(text) {
  const lines = (text || "").split(/\r?\n/);
  if (!lines.includes("ready")) return null;
  /** @type {Record<string, string>} */
  const slicers = {};
  let root = "";
  for (const l of lines) {
    const [, key, value] = l.match(/^(\w+)=(.*)$/) || [];
    if (key === "GRAAL_ROOT") root = value;
    else if (key in SLICERS) slicers[key] = value.trim();
  }
  return { root, slicers };
}

/** How many slicers run at once at most: each takes about a sixth of a good processor. @param {number} threads */
export const mostAtOnce = (threads) => Math.max(1, Math.min(4, Math.floor(threads / 6)));

/** How busy the processor was between two of chrome.system.cpu's readings, 0–1. @param {any} before @param {any} now */
export function busyShare(before, now) {
  const sum = (/** @type {any} */ x, /** @type {string} */ k) =>
    x.processors.reduce((/** @type {number} */ a, /** @type {any} */ p) => a + (p.usage[k] || 0), 0);
  const total = sum(now, "total") - sum(before, "total");
  return total > 0 ? 1 - (sum(now, "idle") - sum(before, "idle")) / total : 0;
}
