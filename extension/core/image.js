// @ts-check
// Pictures made in the browser: smaller ones (WebP takes much less space than JPG or PNG at the same look), and a photo
// with its edit (core/photo-edit.js) done.
import { colourTables, coverScale, frameOf, outputSize } from "./photo-edit.js";

/** A fetched photo's longest side (px) and quality: enough to look at closely. */
const PHOTO = { max: 1600, quality: 0.8 };
/** The new file has to be at least this much smaller to be worth compressing the picture again. */
const WORTH_IT = 0.9;

/**
 * The picture as WebP, scaled down to fit `width` / `max` (the longest side); never scaled up.
 * @param {Blob} blob @param {{ width?: number, max?: number, quality?: number }} [opts] @returns {Promise<Blob>}
 */
export async function toWebp(blob, { width = Infinity, max = Infinity, quality = 0.8 } = {}) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, width / bmp.width, max / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(
    Math.max(1, Math.round(bmp.width * scale)),
    Math.max(1, Math.round(bmp.height * scale)),
  );
  const g = /** @type {OffscreenCanvasRenderingContext2D} */ (c.getContext("2d"));
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.convertToBlob({ type: "image/webp", quality });
}

const ascii = (/** @type {Uint8Array} */ b, /** @type {number} */ from, /** @type {number} */ to) =>
  String.fromCharCode(...b.subarray(from, to));

/** A picture that moves (a GIF, an animated WebP or PNG): made into one still, it would lose that. @param {Uint8Array} b */
export function maybeAnimated(b) {
  if (ascii(b, 0, 3) === "GIF") return true;
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 16) === "WEBPVP8X") return (b[20] & 2) !== 0;
  // an animated PNG says so before its picture (the acTL chunk)
  if (ascii(b, 1, 4) === "PNG") return ascii(b, 0, Math.min(b.length, 4096)).split("IDAT")[0].includes("acTL");
  return false;
}

/**
 * A photo fetched from a site, as a smaller WebP file; the same `blob` when it's animated, can't be read as a picture
 * or wouldn't get clearly smaller.
 * @param {Blob} blob @returns {Promise<Blob>}
 */
export async function smallerPhoto(blob) {
  try {
    if (maybeAnimated(new Uint8Array(await blob.slice(0, 4096).arrayBuffer()))) return blob;
    const small = await toWebp(blob, PHOTO);
    return small.type === "image/webp" && small.size < blob.size * WORTH_IT ? small : blob;
  } catch {
    return blob;
  }
}

/* ---------- a photo's edit ---------- */

/** An edited photo's longest side (px): sharp on a large screen; the sites show less. */
export const EDITED_MAX = 2400;
/** Its quality to start with, and the lowest it goes to come out smaller than the file it's made from. */
const EDITED_QUALITY = { "image/webp": 0.85, "image/jpeg": 0.88 };
const LOWEST = 0.7;

/**
 * Draws the photo with its edit on a canvas (which gets its size). whole: the picture before the crop, for the editor.
 * @param {ImageBitmap} bmp @param {import("./photo-edit.js").PhotoEdit} edit
 * @param {HTMLCanvasElement | OffscreenCanvas} canvas @param {{ max?: number, whole?: boolean }} [opts]
 */
export function renderEdit(bmp, edit, canvas, { max = EDITED_MAX, whole = false } = {}) {
  const e = whole ? { ...edit, crop: { x: 0, y: 0, w: 1, h: 1 } } : edit;
  const frame = frameOf(bmp.width, bmp.height, e.turn);
  const size = outputSize(bmp.width, bmp.height, e, max);
  canvas.width = size.w;
  canvas.height = size.h;
  const g = /** @type {OffscreenCanvasRenderingContext2D} */ (canvas.getContext("2d", { willReadFrequently: true }));
  g.imageSmoothingQuality = "high";
  g.scale(size.scale, size.scale);
  g.translate(frame.w * (0.5 - e.crop.x), frame.h * (0.5 - e.crop.y));
  g.rotate(((e.turn + e.angle) * Math.PI) / 180);
  const zoom = coverScale(bmp.width, bmp.height, e.angle);
  g.scale(zoom, zoom);
  g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  const tables = colourTables(e);
  if (!tables) return;
  const [red, green, blue] = tables;
  const px = g.getImageData(0, 0, size.w, size.h);
  for (let i = 0; i < px.data.length; i += 4) {
    px.data[i] = red[px.data[i]];
    px.data[i + 1] = green[px.data[i + 1]];
    px.data[i + 2] = blue[px.data[i + 2]];
  }
  g.putImageData(px, 0, 0);
}

/**
 * The finished photo as a file's content: `type` (image/webp, jpeg, png), its quality lowered a little when it would
 * otherwise be no smaller than `under` bytes (the file it's made from).
 * @param {ImageBitmap} bmp @param {import("./photo-edit.js").PhotoEdit} edit @param {{ type: string, under: number }} opts
 * @returns {Promise<Blob>}
 */
export async function encodeEdit(bmp, edit, { type, under }) {
  const canvas = new OffscreenCanvas(1, 1);
  renderEdit(bmp, edit, canvas);
  let quality = EDITED_QUALITY[type];
  let blob = await canvas.convertToBlob({ type, quality });
  if (blob.type !== type) throw new Error(`${type}: ${blob.type}`);
  while (quality && blob.size >= under * 0.95 && quality - 0.05 >= LOWEST) {
    quality -= 0.05;
    blob = await canvas.convertToBlob({ type, quality });
  }
  return blob;
}
