// @ts-check
// The slicers' presets (printers, print settings, filaments) as whole settings: a preset says only what it changes of the
// one it's made from ("inherits"), down to the slicer's own. Bambu Studio and OrcaSlicer: a JSON file each; PrusaSlicer:
// .ini, yours written whole and its own ones many to a file. Pure: the files' texts come from `read`.

/** @typedef {"printer" | "process" | "filament"} Kind */
/** @typedef {Record<string, any>} Settings */
/**
 * @typedef {{ values: Settings, base: Settings | null, system: string, whole: boolean }} Preset its settings; the slicer's
 * own preset it comes from (its settings, null when they can't be read; its name, "" when it is one); whole: every
 * setting is known, not only the ones it changes
 */

/** @type {Kind[]} */
export const KINDS = ["printer", "process", "filament"];
/** The folder of a kind in Bambu Studio's and OrcaSlicer's presets. */
export const FOLDER = { printer: "machine", process: "process", filament: "filament" };
/** What says which nozzles the lists of a preset are for, in order. */
export const VARIANTS = {
  printer: "printer_extruder_variant",
  process: "print_extruder_variant",
  filament: "filament_extruder_variant",
};

/** About the preset itself, or lists the slicer keeps for itself: not settings to compare. */
const ABOUT =
  /^(name|from|type|version|inherits|include|instantiation|description|setting_id|user_id|base_id|updated_time|is_custom_defined|renamed_from|filament_id|print_extruder_id|printer_extruder_id|.*_extruder_variant|(print|printer|filament)_settings_id|compatible_.*|upward_compatible_machine|filament_dev_.*|filament_notes|.*_profile|host_type|print_host.*|printhost_.*)$/;
/** @param {string} key */
export const isSetting = (key) => !ABOUT.test(key);

/** Presets others are made from, never picked themselves. @param {string} name */
export const pickable = (name) => !/^fdm_|\btemplate\b|@base$|^\*/i.test(name);

const list = (/** @type {any} */ v) => (Array.isArray(v) ? v : [v]);

/**
 * A list for one set of nozzles as a list for another: by the nozzle's name, one it doesn't know as its first.
 * @param {any[]} value @param {string[]} from @param {string[]} to
 */
export function forNozzles(value, from, to) {
  const each = value.length / (from.length || 1);
  if (!from.length || !to.length || !Number.isInteger(each)) return value;
  return to.flatMap((v) => {
    const i = Math.max(0, from.indexOf(v));
    return value.slice(i * each, (i + 1) * each);
  });
}

/**
 * A preset's settings over the ones it's made from ("nil": as there; nozzles it doesn't mention: as there).
 * @param {Settings} base @param {Settings} own @param {Kind} kind @returns {Settings}
 */
export function over(base, own, kind) {
  const key = VARIANTS[kind];
  const had = list(base[key] || []);
  const has = list(own[key] || had);
  const wider = had.length > has.length && has.every((/** @type {string} */ v) => had.includes(v));
  const out = { ...base };
  for (const [k, v] of Object.entries(own)) {
    const b = base[k];
    if (!Array.isArray(v) || !Array.isArray(b)) {
      out[k] = v;
      continue;
    }
    const each = v.length / has.length;
    if (wider && isSetting(k) && b.length === had.length * each) {
      out[k] = [...b];
      v.forEach((x, i) => {
        const at = had.indexOf(has[Math.floor(i / each)]) * each + (i % each);
        if (x !== "nil") out[k][at] = x;
      });
    } else out[k] = v.map((x, i) => (x === "nil" ? (b[i] ?? b[0]) : x));
  }
  if (wider) out[key] = had;
  return out;
}

/**
 * Bambu Studio's / OrcaSlicer's presets. read: a preset file's text by kind and name, yours before the slicer's own.
 * @param {(kind: Kind, name: string) => Promise<{ text: string, own: boolean } | null>} read
 */
export function jsonPresets(read) {
  /** @type {Map<string, Promise<any>>} */
  const files = new Map();
  const file = (/** @type {Kind} */ kind, /** @type {string} */ name) => {
    const id = `${kind}/${name}`;
    if (!files.has(id))
      files.set(
        id,
        read(kind, name).then((f) => f && { json: JSON.parse(f.text), own: f.own }),
      );
    return /** @type {Promise<{ json: Settings, own: boolean } | null>} */ (files.get(id));
  };

  /** @param {Kind} kind @param {string} name @param {string[]} [seen] @returns {Promise<Preset | null>} */
  async function preset(kind, name, seen = []) {
    const f = seen.includes(name) ? null : await file(kind, name);
    if (!f) return null;
    const { inherits, include } = f.json;
    const from = inherits ? await preset(kind, inherits, [...seen, name]) : null;
    let values = from?.values || {};
    for (const part of list(include || []))
      values = over(values, (await preset(kind, part, [...seen, name]))?.values || {}, kind);
    values = over(values, f.json, kind);
    // renamed since: an older preset of yours says it the old way, so what a file has is left
    if (f.json.reduce_infill_retraction !== undefined && f.json.reduce_infill_retraction_mode === undefined)
      delete values.reduce_infill_retraction_mode;
    if (!f.own) return { values, base: values, system: "", whole: !inherits || !!from?.whole };
    return {
      values,
      base: from?.base || null,
      system: from ? from.system || inherits : inherits || "",
      whole: !inherits || !!from?.whole,
    };
  }
  return preset;
}

/** PrusaSlicer's names for the kinds. @type {Record<string, Kind>} */
const PRUSA_KIND = { print: "process", filament: "filament", printer: "printer" };

/** @param {string} text @returns {Settings} */
function iniLines(text) {
  /** @type {Settings} */
  const out = {};
  for (const [, k, v] of text.matchAll(/^([a-z][\w]*) = ?(.*?)\r?$/gm)) out[k] = v;
  return out;
}

/**
 * PrusaSlicer's presets. yours: a file each, whole; bundles: its own, many to a file ("[print:NAME]", made from one or
 * several others: "inherits = A; B").
 * @param {{ kind: string, name: string, text: string }[]} yours @param {string[]} bundles
 */
export function iniPresets(yours, bundles) {
  /** @type {Map<string, Settings>} */
  const system = new Map();
  for (const text of bundles)
    for (const [, kind, name, body] of text.matchAll(
      /^\[(print|filament|printer):(.+?)\]\r?\n((?:(?!\[).*(?:\n|$))*)/gm,
    ))
      system.set(`${PRUSA_KIND[kind]}/${name}`, iniLines(body));
  const own = new Map(yours.map((f) => [`${PRUSA_KIND[f.kind]}/${f.name}`, iniLines(f.text)]));

  /** @param {string} kind @param {string} name @param {string[]} [seen] @returns {Settings | null} */
  const whole = (kind, name, seen = []) => {
    const s = system.get(`${kind}/${name}`);
    if (!s || seen.includes(name)) return null;
    const from = (s.inherits || "").split(";").map((/** @type {string} */ x) => x.trim());
    return Object.assign({}, ...from.map((/** @type {string} */ x) => x && whole(kind, x, [...seen, name])), s);
  };
  return {
    names: (/** @type {Kind} */ kind) => ({
      own: [...own.keys()].filter((k) => k.startsWith(`${kind}/`)).map((k) => k.slice(kind.length + 1)),
      system: [...system.keys()]
        .filter((k) => k.startsWith(`${kind}/`))
        .map((k) => k.slice(kind.length + 1))
        .filter(pickable),
    }),
    /** @param {Kind} kind @param {string} name @returns {Promise<Preset | null>} */
    async preset(kind, name) {
      const mine = own.get(`${kind}/${name}`);
      if (mine) return { values: mine, base: whole(kind, mine.inherits), system: mine.inherits || "", whole: true };
      const values = whole(kind, name);
      return values && { values, base: values, system: "", whole: true };
    },
  };
}
