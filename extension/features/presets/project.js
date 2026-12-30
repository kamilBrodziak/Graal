// @ts-check
// A project's settings (what a 3MF keeps) and the presets it's made with: what's different from them now, and the
// settings with those changes in. Objects, plates, painting, colours and what's set per object aren't settings of the
// project: they stay. Bambu Studio's and OrcaSlicer's are JSON (Metadata/project_settings.config), PrusaSlicer's lines
// of "; key = value" (Metadata/Slic3r_PE.config).
import { VARIANTS, forNozzles, isSetting } from "./library.js";

/** @typedef {import("./library.js").Kind} Kind */
/** @typedef {import("./library.js").Settings} Settings */
/** @typedef {import("./library.js").Preset} Preset */
/**
 * @typedef {{ id: string, kind: Kind, slot: number, key: string, from: string, to: string, value: any, added?: boolean }} Change slot: the
 * filament's, from 0 (-1: not a filament's); from / to: as shown; value: what's written; added: the file is from before the
 * slicer had this setting
 */
/**
 * @typedef {{ printer: string, process: string, filaments: string[] }} Used the presets a project names
 * @typedef {{ printer: Preset | null, process: Preset | null, filaments: (Preset | null)[] }} Chosen null: left as it is
 */

/** Settings people often set for one model on purpose: marked in the list of changes. */
export const ON_PURPOSE = new Set([
  "layer_height",
  "sparse_infill_density",
  "sparse_infill_pattern",
  "wall_loops",
  "enable_support",
  "brim_type",
  "fill_density",
  "fill_pattern",
  "perimeters",
  "support_material",
  "brim_width",
]);

/** Renamed by the slicer since; older files and presets have it, newer ones "…_mode". */
const OLD_NAME = "reduce_infill_retraction";

const list = (/** @type {any} */ v) => (Array.isArray(v) ? v : [v]);

/** A value as it's compared: 60 = 60.0 = "60%" (a preset leaves the % out), 0.5x0.5 = 0.5,0.5. @param {any} v */
function plain(v) {
  const s = String(v ?? "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (/^-?[\d.]+%?$/.test(s)) return String(Number.parseFloat(s));
  return /^-?[\d.]+[xX,]-?[\d.]+$/.test(s) ? s.replace(/[xX,]/, "x") : s;
}

/** @param {any} a @param {any} b */
export function same(a, b) {
  const [x, y] = [list(a), list(b)];
  if (x.length === y.length) return x.every((v, i) => plain(v) === plain(y[i]));
  // a list written short: one value for all
  const all = [...x, ...y].map(plain);
  return Math.min(x.length, y.length) === 1 && all.every((v) => v === all[0]);
}

const shown = (/** @type {any} */ v) => [...new Set(list(v).map((x) => String(x ?? "")))].join(", ");

/** The presets a project names. @param {Settings} p */
export const usedPresets = (p) => ({
  printer: String(p.printer_settings_id || ""),
  process: String(p.print_settings_id || ""),
  filaments: list(p.filament_settings_id || []).map(String),
});

/** The nozzles the project's lists are for ([]: saved before there were several). @param {Settings} p */
const nozzlesOf = (p) => list(p[VARIANTS.printer] || []);

/**
 * What the project's lists look like for the printer it will be for.
 * @param {Settings} p @param {Chosen} chosen
 */
const nozzlesFor = (p, chosen) =>
  nozzlesOf(p).length && chosen.printer?.values[VARIANTS.printer]
    ? list(chosen.printer.values[VARIANTS.printer])
    : nozzlesOf(p);

/**
 * A preset's value the way the project writes it: undefined when it has no place there.
 * @param {any} cur @param {any} value @param {string[]} has the preset's nozzles @param {string[]} was @param {string[]} now the project's
 */
function likeProject(cur, value, has, was, now) {
  if (!Array.isArray(cur)) return list(value)[0];
  const v = list(value);
  if (cur.length === v.length && was.join() === now.join() && has.join() === now.join()) return v;
  // a value per nozzle (the printer's limits: two)
  if (
    has.length &&
    was.length &&
    Number.isInteger(v.length / has.length) &&
    cur.length === (v.length / has.length) * was.length
  )
    return forNozzles(v, has, now);
  if (same(cur, v)) return cur;
  return was.length || cur.length === v.length ? v : v.slice(0, cur.length);
}

/** Where a filament's values are in the project's lists. @param {Settings} p @param {number} slot */
function placesOf(p, slot) {
  const index = list(p.filament_self_index || []);
  const count = list(p.filament_settings_id || []).length;
  const own = index.flatMap((x, i) => (Number(x) === slot + 1 ? [i] : []));
  const nozzles = own.map((i) => String(list(p[VARIANTS.filament] || [])[i] ?? ""));
  return (/** @type {any[]} */ cur) => {
    if (own.length && cur.length === index.length && index.length !== count) return { at: own, nozzles };
    return cur.length === count ? { at: [slot], nozzles: nozzles.slice(0, 1) } : null;
  };
}

/**
 * A filament setting the file doesn't have, for one of its filaments: per nozzle when the preset has it so, null when that
 * can't be told.
 * @param {Settings} p @param {number} slot @param {any[]} v @param {string[]} has
 */
function newForSlot(p, slot, v, has) {
  const index = list(p.filament_self_index || []).map(Number);
  const own = index.filter((x) => x === slot + 1).length;
  if (own <= 1) return v.slice(0, 1);
  if (has.length > 1 && v.length === has.length) {
    const nozzles = index.flatMap((x, i) => (x === slot + 1 ? [String(list(p[VARIANTS.filament] || [])[i])] : []));
    return forNozzles(v, has, nozzles);
  }
  return has.length > 1 && v.length === 1 ? v : null;
}

/**
 * What's different in the project from the presets chosen for it.
 * @param {Settings} p @param {Chosen} chosen
 * @param {Set<string>} [newest] the settings the slicer writes now: the file's missing ones are added
 * @returns {Change[]}
 */
export function changesOf(p, chosen, newest = new Set()) {
  /** @type {Change[]} */
  const out = [];
  const [was, now] = [nozzlesOf(p), nozzlesFor(p, chosen)];
  for (const kind of /** @type {const} */ (["printer", "process"])) {
    const preset = chosen[kind];
    if (!preset) continue;
    const has = list(preset.values[VARIANTS[kind]] || []);
    for (const [key, value] of Object.entries(preset.values)) {
      if (!isSetting(key) || list(value).includes("nil")) continue;
      if (key === OLD_NAME && `${OLD_NAME}_mode` in p) continue;
      const added = !(key in p);
      if (added && !newest.has(key)) continue;
      const to = added
        ? has.length && list(value).length % has.length === 0 && list(value).length > 1
          ? forNozzles(value, has, now)
          : value
        : likeProject(p[key], value, has, was, now);
      if (!added && same(p[key], to)) continue;
      out.push({
        id: `${kind}/${key}`,
        kind,
        slot: -1,
        key,
        from: shown(p[key]),
        to: shown(to),
        value: to,
        ...(added && { added }),
      });
    }
  }
  chosen.filaments.forEach((preset, slot) => {
    if (!preset) return;
    const places = placesOf(p, slot);
    const has = list(preset.values[VARIANTS.filament] || []);
    for (const [key, value] of Object.entries(preset.values)) {
      const cur = p[key];
      // ("nil" is a filament's own value: as the printer has it)
      if (!isSetting(key)) continue;
      if (cur === undefined) {
        if (!newest.has(key)) continue;
        const v = newForSlot(p, slot, list(value), has);
        if (v)
          out.push({
            id: `filament/${slot}/${key}`,
            kind: "filament",
            slot,
            key,
            from: "",
            to: shown(v),
            value: v,
            added: true,
          });
        continue;
      }
      if (!Array.isArray(cur)) continue;
      const place = places(cur);
      if (!place) continue;
      const v = list(value);
      const to =
        place.at.length > 1 ? forNozzles(v, has.length === v.length ? has : has.slice(0, 1), place.nozzles) : [v[0]];
      const from = place.at.map((i) => cur[i]);
      const fits = to.length === from.length ? to : from.map(() => v[0]);
      if (same(from, fits)) continue;
      out.push({
        id: `filament/${slot}/${key}`,
        kind: "filament",
        slot,
        key,
        from: shown(from),
        to: shown(fits),
        value: fits,
      });
    }
  });
  return out;
}

/**
 * The project with these changes in, naming the presets chosen (names: usedPresets' shape) and, as Bambu Studio and
 * OrcaSlicer do, which of its settings are different from the slicer's own presets.
 * @param {Settings} p @param {Chosen} chosen @param {Used} names @param {Change[]} changes @returns {Settings}
 */
export function withChanges(p, chosen, names, changes) {
  const out = structuredClone(p);
  const now = nozzlesFor(p, chosen);
  for (const c of changes) {
    if (c.kind !== "filament") {
      out[c.key] = c.value;
      continue;
    }
    if (c.added) {
      // a list for all the filaments: the ones whose preset doesn't have it get this one's
      const index = list(p.filament_self_index || []).map(Number);
      const count = list(p.filament_settings_id).length;
      const per =
        changes.some((x) => x.added && x.key === c.key && x.value.length > 1) || index.length === count ? index : [];
      const slots = per.length ? per.map((x) => x - 1) : Array.from({ length: count }, (_, i) => i);
      out[c.key] ||= slots.map(
        (x, i) => c.value[per.length ? slots.slice(0, i).filter((y) => y === x).length : 0] ?? c.value[0],
      );
      slots.forEach((x, i) => {
        if (x === c.slot) out[c.key][i] = c.value[slots.slice(0, i).filter((y) => y === x).length] ?? c.value[0];
      });
      continue;
    }
    const place = placesOf(p, c.slot)(p[c.key]);
    place?.at.forEach((i, n) => (out[c.key][i] = c.value[n]));
  }
  if (now.join() !== nozzlesOf(p).join()) {
    // another printer: its nozzles, and every list of the print settings for them
    const has = nozzlesOf(p);
    for (const [k, v] of Object.entries(chosen.process?.values || {}))
      if (isSetting(k) && Array.isArray(v) && Array.isArray(p[k]) && out[k] === p[k] && p[k].length === has.length)
        out[k] = forNozzles(p[k], has, now);
    out[VARIANTS.printer] = now;
    out.printer_extruder_id = now.map(() => "1");
    if (p[VARIANTS.process]) [out[VARIANTS.process], out.print_extruder_id] = [now, now.map(() => "1")];
  }
  /** @type {{ kind: Kind, at: number, preset: Preset | null }[]} */
  const groups = [
    { kind: "process", at: 0, preset: chosen.process },
    ...chosen.filaments.map((preset, i) => ({ kind: /** @type {Kind} */ ("filament"), at: i + 1, preset })),
    { kind: "printer", at: chosen.filaments.length + 1, preset: chosen.printer },
  ];
  const system = list(out.inherits_group || []);
  const different = list(out.different_settings_to_system || []);
  const count = chosen.filaments.length + 2;
  for (const { kind, at, preset } of groups) {
    if (!preset) continue;
    if (kind === "printer") out.printer_settings_id = names.printer;
    else if (kind === "process") out.print_settings_id = names.process;
    else {
      out.filament_settings_id[at - 1] = names.filaments[at - 1];
      const id = preset.values.filament_id;
      if (id && Array.isArray(out.filament_ids)) out.filament_ids[at - 1] = id;
    }
    if (kind === "process" && preset.values.compatible_printers && p.print_compatible_printers)
      out.print_compatible_printers = preset.values.compatible_printers;
    if (system.length !== count || different.length !== count) continue;
    system[at] = preset.system;
    different[at] = differentFrom(out, preset, kind, at - 1, now, String(different[at] || "")).join(";");
  }
  if (system.length === count && different.length === count)
    Object.assign(out, { inherits_group: system, different_settings_to_system: different });
  return out;
}

/** The settings of a kind that aren't as in the slicer's own preset. @param {Settings} p @param {Preset} preset @param {Kind} kind @param {number} slot @param {string[]} now @param {string} had */
function differentFrom(p, preset, kind, slot, now, had) {
  const was = had.split(";").filter(Boolean);
  // (its own presets can't be read: what it said, and what the preset changes)
  if (!preset.base)
    return [...new Set([...was, ...Object.keys(preset.values).filter((k) => isSetting(k) && k in p)])].sort();
  const has = list(preset.base[VARIANTS[kind]] || []);
  const places = placesOf(p, slot);
  const out = [];
  for (const [key, value] of Object.entries(preset.base)) {
    if (!isSetting(key) || !(key in p) || (key === `${OLD_NAME}_mode` && !was.includes(key))) continue;
    if (kind === "filament") {
      const place = Array.isArray(p[key]) ? places(p[key]) : null;
      if (!place) continue;
      const v = list(value);
      const to =
        place.at.length > 1 ? forNozzles(v, has.length === v.length ? has : has.slice(0, 1), place.nozzles) : [v[0]];
      if (
        !same(
          place.at.map((i) => p[key][i]),
          to.length === place.at.length ? to : [v[0]],
        )
      )
        out.push(key);
    } else if (!same(p[key], likeProject(p[key], value, has, now, now))) out.push(key);
  }
  for (const key of Object.keys(preset.values)) if (isSetting(key) && key in p && !(key in preset.base)) out.push(key);
  // the slicer that saved it may know settings this one doesn't
  for (const key of was) if (key in p && !(key in preset.base) && !out.includes(key)) out.push(key);
  return out.sort();
}

/**
 * Settings the file has its own way that the preset can't say (only OrcaSlicer: its own presets are packed).
 * @param {Settings} p @param {Chosen} chosen
 */
export function untold(p, chosen) {
  const different = list(p.different_settings_to_system || []);
  if (!chosen.process || chosen.process.whole || !different[0]) return [];
  const { values } = chosen.process;
  return String(different[0])
    .split(";")
    .filter((k) => k && !(k in values));
}

/** Why a printer can't take the place of the file's: "" when it can. @param {Settings} p @param {Preset | null} printer @returns {"" | "bed" | "nozzle"} */
export function printerClash(p, printer) {
  if (!printer) return "";
  const { printable_area: bed, nozzle_diameter: nozzle } = printer.values;
  const size = (/** @type {any} */ a) => {
    const at = list(a)
      .join(",")
      .split(",")
      .map((x) => String(x).split("x").map(Number));
    return [0, 1].map((i) => Math.round(Math.max(...at.map((c) => c[i])) - Math.min(...at.map((c) => c[i])))).join("x");
  };
  if (bed && p.printable_area && size(bed) !== size(p.printable_area)) return "bed";
  return nozzle && p.nozzle_diameter && !same(list(nozzle)[0], list(p.nozzle_diameter)[0]) ? "nozzle" : "";
}

/**
 * Whether a preset made for these printers is for one of the given ones; true when it doesn't say.
 * @param {string[] | undefined} printers @param {string[]} names a printer's name and the slicer's own one it's made from
 */
export const isFor = (printers, names) => !printers?.length || names.some((n) => !!n && printers.includes(n));

/**
 * Whether the print settings are made for the printer (the slicers refuse the file otherwise); true when it isn't known.
 * A printer of your own counts as the one it's made from.
 * @param {Settings} p @param {string} name the printer it will have
 * @param {{ printer: Preset | null, process: Preset | null }} chosen
 */
export function madeForEachOther(p, name, { printer, process }) {
  const known = process ? process.values.compatible_printers : p.print_compatible_printers;
  const from = printer ? printer.system : name === p.printer_settings_id ? list(p.inherits_group || []).at(-1) : "";
  return isFor(list(known || []), [name, from]);
}

/* ---------- PrusaSlicer ---------- */

/** A PrusaSlicer project's settings, every value as its text. @param {string} text @returns {Settings} */
export function readIni(text) {
  /** @type {Settings} */
  const out = {};
  for (const [, k, v] of text.matchAll(/^; ([a-z]\w*) = ?(.*?)\r?$/gm)) out[k] = v;
  return out;
}

const names = (/** @type {string} */ s) => (s || "").split(";").map((x) => x.trim().replace(/^"(.*)"$/, "$1"));

/** @param {Settings} p @returns {Used} */
export const usedIni = (p) => ({
  printer: p.printer_settings_id || "",
  process: p.print_settings_id || "",
  filaments: names(p.filament_settings_id),
});

/** A filament setting's text by slot, and what its values are split by; null when it can't be told. @param {string} text @param {number} count */
function bySlot(text, count) {
  if (count === 1) return { values: [text], split: "" };
  for (const split of [";", ","]) {
    const values = text.split(split);
    if (values.length === count && !text.includes('"')) return { values, split };
  }
  return null;
}

/** @param {Settings} p @param {Chosen} chosen @returns {Change[]} */
export function iniChanges(p, chosen) {
  /** @type {Change[]} */
  const out = [];
  const push = (
    /** @type {Kind} */ kind,
    /** @type {number} */ slot,
    /** @type {string} */ key,
    /** @type {string} */ from,
    /** @type {string} */ to,
  ) =>
    plain(from) !== plain(to) &&
    out.push({ id: slot < 0 ? `${kind}/${key}` : `${kind}/${slot}/${key}`, kind, slot, key, from, to, value: to });
  for (const kind of /** @type {const} */ (["printer", "process"]))
    for (const [key, value] of Object.entries(chosen[kind]?.values || {}))
      if (isSetting(key) && key in p) push(kind, -1, key, p[key], value);
  chosen.filaments.forEach((preset, slot) => {
    for (const [key, value] of Object.entries(preset?.values || {})) {
      const cur = isSetting(key) && key in p && bySlot(p[key], chosen.filaments.length);
      if (cur) push("filament", slot, key, cur.values[slot], value);
    }
  });
  return out;
}

/** The project's text with these changes in. @param {string} text @param {Chosen} chosen @param {Used} to @param {Change[]} changes */
export function iniWith(text, chosen, to, changes) {
  const p = readIni(text);
  const out = { ...p };
  for (const c of changes) {
    const cur = c.slot >= 0 && bySlot(out[c.key], chosen.filaments.length);
    if (!cur) out[c.key] = c.value;
    else {
      cur.values[c.slot] = c.value;
      out[c.key] = cur.values.join(cur.split);
    }
  }
  if (chosen.printer) out.printer_settings_id = to.printer;
  if (chosen.process) out.print_settings_id = to.process;
  const was = names(p.filament_settings_id);
  if (chosen.filaments.some(Boolean))
    out.filament_settings_id = was
      .map((n, i) => (chosen.filaments[i] ? to.filaments[i] : n))
      .map((n) => (/[\s;"]/.test(n) ? `"${n}"` : n))
      .join(";");
  return text.replace(/^; ([a-z]\w*) = ?(.*?)(\r?)$/gm, (line, k, v, end) =>
    out[k] === v ? line : `; ${k} = ${out[k]}${end}`,
  );
}
