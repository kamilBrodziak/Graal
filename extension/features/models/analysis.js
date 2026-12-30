// @ts-check
// What reading a model's files (files.js analyze) puts into the model: the numbers, its filaments' grams, what was read.
// The Files tab does it for the open model, Slice (features/slicing) for any.
import { picksOf, refreshed, usedKey } from "../filaments/filaments.js";

/** How the estimate is worked out (estimate.js): one made another way is worked out again when the model opens. */
export const ESTIMATE = 2;

/** The 3MFs' part of a signature: what the filament's figures are of. @param {Record<string, string> | undefined} sig */
const of3mf = (sig) => Object.fromEntries(Object.entries(sig || {}).filter(([n]) => /\.3mf$/i.test(n)));
const same = (/** @type {Record<string, string>} */ a, /** @type {Record<string, string>} */ b) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

/** Whether Slice said the grams of any of its 3MFs as they were read. @param {any} files @param {Record<string, string> | undefined} sig */
const saidOf = (files, sig) =>
  (files.threeMf || []).some((/** @type {string} */ n) => {
    const rec = files.sliced?.[n];
    return !!rec && rec.sig === sig?.[n] && !!(rec.total || Object.keys(rec.grams || {}).length);
  });

/** Whether the figures shown count what Slice said. @param {any} model */
const usesSliced = (model) => model.files.analysis.sliced ?? saidOf(model.files, model.files.analysis.sig);

/** Its figures aren't what the Slicing switch says (Settings › Features). @param {any} model @param {boolean} on */
export const needsSwitch = (model, on) =>
  !!model.files?.analysis && usesSliced(model) !== (on && saidOf(model.files, model.files.analysis.sig));

/** Plain data: an open model's is reactive, and what's read from it can't be put back into it as it is. */
const plain = (/** @type {any} */ x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

/** The filament's figures as shown, to come back to. @param {any} model */
const figuresOf = (model) => {
  const { analysis: a, auto } = model.files;
  const { grams, density, estimate } = a;
  return plain({
    filament: auto?.filament || "",
    grams,
    density,
    estimate,
    estimated: !!a.estimated,
    sliced: usesSliced(model),
    sig: of3mf(a.sig),
  });
};
const usable = (/** @type {any} */ fig, /** @type {boolean} */ sliced, /** @type {Record<string, string>} */ sig) =>
  !!fig?.filament &&
  fig.sliced === sliced &&
  same(fig.sig, of3mf(sig)) &&
  (!fig.estimated || fig.estimate === ESTIMATE);

/**
 * The Slicing switch turned: the figures from before it, when the 3MFs are still the same. A weight you typed stays.
 * @param {any} model @param {boolean} on @param {number | null} [density] of its filament now: an estimate follows it
 * @returns {"" | "changed" | "read"} "": they're right already; "read": its files have to be read for them
 */
export function switchFigures(model, on, density = null) {
  if (!needsSwitch(model, on)) return "";
  const { files } = model;
  const a = plain(files.analysis);
  const fig = a.other;
  if (!usable(fig, !usesSliced(model), a.sig)) return "read";
  const now = figuresOf(model);
  const st = (model.stats ||= {});
  const wasRead = !st.filament || st.filament === String(files.auto?.filament ?? "");
  const by = fig.estimated && density && fig.density ? density / fig.density : 1;
  const filament = by === 1 ? fig.filament : String(Math.round(Number(fig.filament) * by));
  files.auto = { ...files.auto, filament };
  files.analysis = {
    ...a,
    grams: fig.grams,
    density: by === 1 ? fig.density : density,
    estimate: fig.estimate,
    estimated: fig.estimated,
    sliced: fig.sliced,
    other: now,
  };
  if (picksOf(model).length)
    model.filaments = picksOf(model).map((p) =>
      p.from && fig.grams?.[p.from] ? { ...p, grams: fig.grams[p.from] } : { ...p },
    );
  if (wasRead) {
    st.filament = filament;
    if (fig.estimated) st.filamentEstimated = true;
    else delete st.filamentEstimated;
  }
  return "changed";
}

/** Read by an older version: an estimate worked out another way, or no word on supports. @param {any} model */
export const oldEstimate = (model) => {
  const a = model.files?.analysis;
  if (!a) return false;
  return (
    (!!model.stats?.filamentEstimated && a.estimate !== ESTIMATE) ||
    (a.supports === undefined && !!model.files.threeMf?.length)
  );
};

/**
 * Writes what was read into the model: a number changes only while it's still what was read last time (one you typed
 * stays). @param {any} model @param {any} r analyze()'s @param {Record<string, string>} sig filesSignature()'s
 * @param {boolean} [on] Slicing is: `r` counts what Slice said
 */
export function applyAnalysis(model, r, sig, on = false) {
  const f = model.files;
  const sliced = on && saidOf(f, sig);
  // the figures the switch would bring back: the ones until now, or the ones kept with them
  const other = f.analysis && [figuresOf(model), f.analysis.other].find((x) => usable(x, !sliced, sig));
  f.stlNames = r.stlNames;
  const prev = f.auto || {};
  /** @type {Record<string, any>} */
  const next = {
    bedX: r.bed?.[0],
    bedY: r.bed?.[1],
    parts: r.parts || "",
    plates: r.plates || "",
    printSettings: r.printSettings,
    // the slicer's weight, else the estimate ("~", stats.filamentEstimated)
    filament: r.filamentGrams || r.filamentEstimate || "",
  };
  const st = (model.stats ||= {});
  const wasRead = !st.filament || st.filament === String(prev.filament ?? "");
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined || v === null || v === "") continue;
    if (!st[k] || st[k] === String(prev[k] ?? "")) st[k] = String(v);
  }
  if (picksOf(model).length) model.filaments = refreshed(picksOf(model), r.used);
  if (wasRead && next.filament) {
    if (r.filamentGrams) delete st.filamentEstimated;
    else st.filamentEstimated = true;
  }
  f.auto = Object.fromEntries(
    Object.entries(next).map(([k, v]) => [k, v === undefined || v === null ? "" : String(v)]),
  );
  f.analysis = {
    bed: r.bed,
    diagonal: r.diagonal,
    biggest: r.biggest,
    rotated: r.rotated || [],
    printer: r.printer,
    // the estimate's density: another filament picked changes the figure (modelNumbers.js)
    density: r.density,
    estimate: ESTIMATE,
    // no slicer said it (all of it)
    estimated: !r.filamentGrams,
    inFile: r.inFile,
    // whether what Slice said is in it, and the figures the other way (switchFigures)
    sliced,
    ...(other ? { other: plain(other) } : {}),
    // the grams of each of its 3MFs' filaments
    grams: Object.fromEntries(
      r.used.flatMap((/** @type {any} */ u) => (u.grams ? [[usedKey(u), Math.round(u.grams * 10) / 10]] : [])),
    ),
    warnings: r.warnings,
    supports: r.supports ?? null,
    at: new Date().toISOString(),
    // the files as they were read: a page opened later notices what changed (modelFiles.js checkChanged)
    sig,
  };
}
