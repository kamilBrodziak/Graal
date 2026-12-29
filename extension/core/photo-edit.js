// @ts-check
// A photo's edit as plain numbers – quarter turns, straightening, the crop, brightness, contrast, warmth – and what
// follows from them: the frame it's cropped from, the crop dragged by a corner, the colours. No drawing here
// (core/image.js renderEdit); the editor is <g-photo-editor>.

/** @typedef {{ x: number, y: number, w: number, h: number }} Crop shares (0–1) of the turned and straightened picture */
/** @typedef {{ turn: number, angle: number, ratio: string, crop: Crop, brightness: number, contrast: number, warmth: number }} PhotoEdit
 * turn: 0 / 90 / 180 / 270 clockwise; angle: straightening, degrees; ratio: a key of RATIOS; the rest -100–100 */

/** The crop's shapes (width / height); free: any, original: the picture's own. @type {Record<string, number>} */
export const RATIOS = { free: 0, original: 0, "4:3": 4 / 3, "3:4": 3 / 4, "1:1": 1, "16:9": 16 / 9 };
/** The smallest crop: this share of a side. */
const MIN = 0.05;

/** A photo nothing was done to. @returns {PhotoEdit} */
export const noEdit = () => ({
  turn: 0,
  angle: 0,
  ratio: "free",
  crop: { x: 0, y: 0, w: 1, h: 1 },
  brightness: 0,
  contrast: 0,
  warmth: 0,
});

/** The picture would come out different. The ratio alone does nothing. @param {PhotoEdit} e */
export const isEdited = (e) =>
  !!(e.turn || e.angle || e.brightness || e.contrast || e.warmth) || e.crop.w < 0.9995 || e.crop.h < 0.9995;

/** The turned picture's size. @param {number} w @param {number} h @param {number} turn */
export const frameOf = (w, h, turn) => (turn % 180 ? { w: h, h: w } : { w, h });

/** How much a picture straightened by `angle` is enlarged so that no corner of its frame is empty. @param {number} w @param {number} h @param {number} angle */
export function coverScale(w, h, angle) {
  const a = (Math.abs(angle) * Math.PI) / 180;
  return Math.cos(a) + Math.sin(a) * Math.max(w / h, h / w);
}

/** A ratio's width / height for a frame; 0: free. @param {string} ratio @param {{ w: number, h: number }} frame */
export const ratioOf = (ratio, frame) => (ratio === "original" ? frame.w / frame.h : RATIOS[ratio] || 0);

/** The largest crop of a shape, in the middle. @param {string} ratio @param {{ w: number, h: number }} frame @returns {Crop} */
export function cropFor(ratio, frame) {
  const r = ratioOf(ratio, frame);
  if (!r) return { x: 0, y: 0, w: 1, h: 1 };
  const k = (r * frame.h) / frame.w; // the crop's width for a height of 1, as shares
  const w = Math.min(1, k);
  const h = Math.min(1, 1 / k);
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) =>
  Math.min(hi, Math.max(lo, v));

/**
 * The crop after dragging it (`by`: "move") or one of its sides / corners ("n", "se"…) by dx, dy (shares). It stays
 * inside the picture, and keeps its shape when it has one: the opposite corner stays where it is.
 * @param {Crop} c @param {string} by @param {number} dx @param {number} dy @param {string} ratio @param {{ w: number, h: number }} frame
 * @returns {Crop}
 */
export function dragCrop(c, by, dx, dy, ratio, frame) {
  if (by === "move") return { ...c, x: clamp(c.x + dx, 0, 1 - c.w), y: clamp(c.y + dy, 0, 1 - c.h) };
  const right = c.x + c.w;
  const bottom = c.y + c.h;
  let w = by.includes("w") ? clamp(c.w - dx, MIN, right) : by.includes("e") ? clamp(c.w + dx, MIN, 1 - c.x) : c.w;
  let h = by.includes("n") ? clamp(c.h - dy, MIN, bottom) : by.includes("s") ? clamp(c.h + dy, MIN, 1 - c.y) : c.h;
  const r = ratioOf(ratio, frame);
  if (r) {
    const k = (r * frame.h) / frame.w;
    const roomW = by.includes("w") ? right : 1 - c.x;
    const roomH = by.includes("n") ? bottom : 1 - c.y;
    w = Math.min(Math.max(w, h * k), roomW, roomH * k);
    h = w / k;
  }
  return { x: by.includes("w") ? right - w : c.x, y: by.includes("n") ? bottom - h : c.y, w, h };
}

/** The finished picture's size: the crop, at most `max` on its longest side, never enlarged. @param {number} w @param {number} h @param {PhotoEdit} e @param {number} max */
export function outputSize(w, h, e, max) {
  const f = frameOf(w, h, e.turn);
  const cw = e.crop.w * f.w;
  const ch = e.crop.h * f.h;
  const scale = Math.min(1 / coverScale(w, h, e.angle), max / Math.max(cw, ch));
  return { w: Math.max(1, Math.round(cw * scale)), h: Math.max(1, Math.round(ch * scale)), scale };
}

/**
 * The new value of every red, green and blue value (0–255), or null when the colours stay.
 * @param {PhotoEdit} e @returns {Uint8ClampedArray[] | null}
 */
export function colourTables({ brightness, contrast, warmth }) {
  if (!brightness && !contrast && !warmth) return null;
  const light = 2 ** (brightness / 100);
  const spread = 1 + (contrast / 100) * 0.7;
  const warm = (warmth / 100) * 0.2;
  return [1 + warm, 1, 1 - warm].map((channel) =>
    Uint8ClampedArray.from({ length: 256 }, (_, v) => (v * light * channel - 128) * spread + 128),
  );
}
