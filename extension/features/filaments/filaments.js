// @ts-check
// The filaments you print with (Settings › Materials; settings.json `filaments`), each colour with its own price:
// { id, brand, material, name (the colour, as the maker calls it), colors: ["#1a1a1a"…], density, price (per kg, in
// the main currency; null: Settings' price per kg) }. A model or someone else's insert names the ones it was printed
// with (`filaments`: Pick[]). Pure: grouping, naming, finding them in SpoolmanDB, matching a 3MF's, prices, density.
import { norm } from "../../core/search.js";

/**
 * @typedef {{ id: string, brand: string, material: string, name: string, colors: string[], density: number | null,
 *   price: number | null }} Filament
 * @typedef {Omit<Filament, "id" | "price">} Product one of SpoolmanDB
 * @typedef {{ brand: string, material: string, color: string, density: number | null, profile?: string,
 *   grams?: number | null, estimated?: boolean, painted?: boolean }} Used a 3MF's: profile: its name in the slicer; grams: of a
 *   sliced one, supports, wipe tower and flushing included, or `estimated`; painted: only painted on
 * @typedef {{ id: string, from?: string, grams?: number, painted?: boolean }} Pick what something was printed with: a
 *   filament of yours, and which of its 3MF's it stands for (usedKey)
 */

const joined = (/** @type {any[]} */ parts) =>
  parts
    .map((p) => String(p || "").trim())
    .filter(Boolean)
    .join(" ");
const round = (/** @type {number} */ n) => Math.round(n * 100) / 100;

/** "SUNLU PETG Black". @param {{ brand?: string, material?: string, name?: string }} f */
export const filamentName = (f) => joined([f.brand, f.material, f.name]);

/** The same filament, however it's written. @param {{ brand?: string, material?: string, name?: string }} f */
export const sameKey = (f) => [f.brand, f.material, f.name].map((x) => tight(x)).join("|");
// "+" says another material (PLA+): norm() would drop it
const tight = (/** @type {any} */ s) => norm(String(s || "").replace(/\+/g, " plus ")).replace(/ /g, "");

/** A colour as Graal keeps it ("#1a1a1a"), or "". @param {any} v */
export function hexOf(v) {
  const m = String(v ?? "").match(/^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i);
  return m ? `#${m[1].toLowerCase()}` : "";
}

/** What fills a colour's swatch: its colour, or its colours side by side. @param {string[]} [colors] */
export function swatchOf(colors) {
  const list = (colors || []).map(hexOf).filter(Boolean);
  if (list.length < 2) return list.length ? `background: ${list[0]}` : "";
  const at = (/** @type {number} */ i) => `${Math.round((i / list.length) * 100)}%`;
  return `background: linear-gradient(90deg, ${list.map((c, i) => `${c} ${at(i)} ${at(i + 1)}`).join(", ")})`;
}

/**
 * Your filaments by brand, then material, each by name.
 * @param {Filament[]} list @param {string} [first] the brand that goes first (Settings' preferred one)
 * @returns {{ key: string, name: string, materials: { key: string, name: string, filaments: Filament[] }[] }[]}
 */
export function grouped(list, first = "") {
  /** @type {Map<string, { key: string, name: string, materials: Map<string, { key: string, name: string, filaments: Filament[] }> }>} */
  const brands = new Map();
  for (const f of list || []) {
    const b = tight(f.brand);
    const m = tight(f.material);
    const brand = brands.get(b) || { key: b, name: f.brand, materials: new Map() };
    const mat = brand.materials.get(m) || { key: `${b}|${m}`, name: f.material, filaments: [] };
    mat.filaments.push(f);
    brand.materials.set(m, mat);
    brands.set(b, brand);
  }
  const byName = (/** @type {{ name: string }} */ a, /** @type {{ name: string }} */ b) =>
    String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
  const lead = (/** @type {{ key: string }} */ b) => (first && b.key === tight(first) ? 0 : 1);
  return [...brands.values()]
    .sort((a, b) => lead(a) - lead(b) || byName(a, b))
    .map((b) => ({
      ...b,
      materials: [...b.materials.values()]
        .sort(byName)
        .map((m) => ({ ...m, filaments: [...m.filaments].sort(byName) })),
    }));
}

/* ---------- SpoolmanDB ---------- */

/** Its list, a colour once (it has one for each spool size and thickness). @param {any} raw @returns {Product[]} */
export function productsOf(raw) {
  /** @type {Map<string, Product>} */
  const out = new Map();
  for (const x of Array.isArray(raw) ? raw : []) {
    if (!x?.manufacturer || !x.material) continue;
    const p = {
      brand: String(x.manufacturer),
      material: String(x.material),
      name: String(x.name || ""),
      colors: (Array.isArray(x.color_hexes) ? x.color_hexes : [x.color_hex]).map(hexOf).filter(Boolean),
      density: Number(x.density) > 0 ? Number(x.density) : null,
    };
    const key = sameKey(p);
    if (!out.has(key)) out.set(key, p);
  }
  return [...out.values()];
}

/**
 * The products a text finds (every word of it, in any order), the plainest names first ("Black" before "Matte
 * Black"); a word that is the material finds that material before its variants (PLA before PLA-CF).
 * @param {Product[]} products @param {string} query @param {string} [brand] its products first (Settings' preferred one)
 * @returns {Product[]}
 */
export function findProducts(products, query, brand = "") {
  const lead = (/** @type {Product} */ p) => Number(!!brand && tight(p.brand) === tight(brand));
  const words = norm(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  return products
    .map((p) => ({
      p,
      text: norm(filamentName(p)),
      exact: words.includes(norm(p.material)) && !p.material.includes("+"),
    }))
    .filter((x) => words.every((w) => x.text.includes(w)))
    .sort(
      (a, b) =>
        lead(b.p) - lead(a.p) ||
        Number(b.exact) - Number(a.exact) ||
        a.text.length - b.text.length ||
        a.text.localeCompare(b.text),
    )
    .map((x) => x.p);
}

/* ---------- what a 3MF says ---------- */

/** One of a 3MF's filaments, whatever its place there. @param {Used} u */
export const usedKey = (u) => [u.brand, u.material, u.color].join("|").toLowerCase();

/** A colour's lightness (0–1), and its place between green – red and blue – yellow (OKLab's a, b). @param {string} hex */
function labOf(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  // CIE's lightness: OKLab's makes blacks look further from each other than they are
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return [
    y > 0.008856 ? 1.16 * Math.cbrt(y) - 0.16 : 9.033 * y,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Under this a filament can be the slicer's colour, which is rarely the real one's (pure yellow, pure pink). */
const CLOSE = 0.28;
/** Less colour than this is a grey (white, black). */
const GREY = 0.015;

/**
 * How far a filament's colour is from the slicer's (0: the same), and how well it fits: 2: close; 1: only of the same hue
 * (a beige for a brown); 0: another colour, a grey for a colour, or not known. The slicer's is as vivid as the real one or
 * more: a vivid filament isn't close to a dull colour. @param {string} real @param {string} slicer
 */
export function compareColors(real, slicer) {
  const [x, y] = [hexOf(real), hexOf(slicer)];
  if (!x || !y) return { d: Infinity, fit: 0 };
  const [p, q] = [labOf(x), labOf(y)];
  const [cp, cq] = [Math.hypot(p[1], p[2]), Math.hypot(q[1], q[2])];
  let turn = Math.abs(Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1]));
  if (turn > Math.PI) turn = 2 * Math.PI - turn;
  const greys = [cp < GREY, cq < GREY];
  // vividness counts less than hue and lightness
  const d = Math.hypot(p[0] - q[0], 0.4 * (cp - cq), 2 * Math.sqrt(cp * cq) * Math.sin(turn / 2));
  if (greys[0] !== greys[1]) return { d: d + 1, fit: 0 };
  if (greys[0]) return { d, fit: d < CLOSE ? 2 : 0 };
  if (turn > 0.85) return { d: d + 1, fit: 0 };
  return { d, fit: d < CLOSE && cp < 1.6 * cq ? 2 : 1 };
}

/** PETG is PETG, PLA+ is a PLA. @param {string} a @param {string} b */
const sameMaterial = (a, b) => {
  const [x, y] = [tight(a), tight(b)];
  return !!x && !!y && (x.startsWith(y) || y.startsWith(x));
};
/** "Bambu" is "Bambu Lab". @param {string} a @param {string} b */
const sameBrand = sameMaterial;

/**
 * Yours, the likeliest one for a 3MF's filament first: one its profile names (brand, material and colour: "SUNLU PETG
 * Black @P1S"); then of its material with a close colour, then of the same hue, the preferred brand's before the others
 * (without one, the brand the 3MF says); then by how close the colour is. `fit`: 3, 2, 1; 0: not suggested.
 * @param {Used} u @param {Filament[]} list @param {string} [brand] Settings' preferred brand
 */
export function rankFor(u, list, brand = "") {
  const profile = ` ${norm(u.profile)} `;
  const first = brand || u.brand;
  return (list || [])
    .map((f) => {
      const near = (f.colors?.length ? f.colors : [""])
        .map((c) => compareColors(c, u.color))
        .sort((a, b) => (a.d === b.d ? 0 : a.d - b.d))[0];
      const material = sameMaterial(f.material, u.material);
      const named = !!f.name && [f.brand, f.material, f.name].every((x) => profile.includes(` ${norm(x)} `));
      const fit = named ? 3 : material ? near.fit : 0;
      return { f, d: near.d, material, fit, lead: !!first && sameBrand(f.brand, first) };
    })
    .sort(
      (a, b) =>
        b.fit - a.fit ||
        (a.fit ? Number(b.lead) - Number(a.lead) : 0) ||
        Number(b.material) - Number(a.material) ||
        (a.d === b.d ? 0 : a.d - b.d),
    );
}

/**
 * A suggestion for each of a 3MF's filaments (by usedKey), or none when nothing of yours is close. Each of yours once: the
 * 3MF's are different filaments. The likeliest pairs first.
 * @param {Used[]} used @param {Filament[]} list @param {string} [brand] @param {string[]} [taken] ids picked already
 * @returns {Map<string, Filament>}
 */
export function suggestions(used, list, brand = "", taken = []) {
  const out = new Map();
  const gone = new Set(taken);
  const pairs = used.flatMap((u) =>
    rankFor(u, list, brand)
      .filter((r) => r.fit)
      .map((r) => ({ ...r, u })),
  );
  pairs.sort((a, b) => b.fit - a.fit || Number(b.lead) - Number(a.lead) || a.d - b.d);
  for (const { u, f } of pairs) {
    if (gone.has(f.id) || out.has(usedKey(u))) continue;
    out.set(usedKey(u), f);
    gone.add(f.id);
  }
  return out;
}

/** What's picked for a 3MF's filament. @param {Used} u @param {string} id @returns {Pick} */
export const pickFor = (u, id) => ({
  id,
  from: usedKey(u),
  ...(u.grams ? { grams: u.grams } : {}),
  ...(u.painted ? { painted: true } : {}),
});

/** The picks after the 3MF was read again: their grams, and whether it's only painted. @param {Pick[]} picks @param {Used[]} used */
export const refreshed = (picks, used) =>
  picks.map((p) => {
    const u = p.from && used.find((x) => usedKey(x) === p.from);
    return u ? pickFor(u, p.id) : p;
  });

/* ---------- what something was printed with ---------- */

/** What a model or an insert was printed with. @param {any} thing @returns {Pick[]} */
export const picksOf = (thing) => (Array.isArray(thing?.filaments) ? thing.filaments : []);

/** The filaments a model or an insert was printed with, each once (ones you removed left out). @param {Filament[] | undefined} list @param {any} thing @returns {Filament[]} */
export const filamentsOf = (list, thing) =>
  [...new Set(picksOf(thing).map((p) => p.id))].map((id) => (list || []).find((f) => f.id === id)).filter((f) => !!f);

/**
 * A figure of what a thing was printed with, by how much of each it took: the 3MF's grams when it has them for all;
 * else the average, without the ones only painted on (a few grams). null: none has the figure.
 * @param {Filament[] | undefined} list @param {any} thing @param {(f: Filament) => number} figure
 */
function weighed(list, thing, figure) {
  const all = picksOf(thing).flatMap((p) => {
    const f = (list || []).find((x) => x.id === p.id);
    return f ? [{ p, n: figure(f) }] : [];
  });
  const known = all.filter((x) => x.n > 0);
  if (!known.length) return null;
  const grams = known.every((x) => Number(x.p.grams) > 0);
  const main = known.filter((x) => !x.p.painted);
  const counted = grams || !main.length ? known : main;
  const share = (/** @type {{ p: Pick }} */ x) => (grams ? Number(x.p.grams) : 1);
  return counted.reduce((a, x) => a + x.n * share(x), 0) / counted.reduce((a, x) => a + share(x), 0);
}

/**
 * What a kilogram of a thing's filament costs: its filaments' prices, by how much of each it took (weighed); a filament
 * without a price counts at Settings' price per kg, as does a thing without a filament.
 * @param {{ filaments?: Filament[], filamentPerKg?: number | null }} settings @param {any} thing
 */
export function perKgOf(settings, thing) {
  const base = Number(settings.filamentPerKg) || 0;
  return round(weighed(settings.filaments, thing, (f) => Number(f.price) || base) ?? base);
}

/** The density of what a thing was printed with (g/cm³), or null. @param {Filament[] | undefined} list @param {any} thing */
export const densityOf = (list, thing) => weighed(list, thing, (f) => Number(f.density));
