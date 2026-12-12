// @ts-check
// Reading a ZIP file (a release's download) without a library: its central directory, each file stored or deflated
// (the browser's own DecompressionStream). Enough for the ZIPs `zip` and GitHub make; no ZIP64, no encryption.
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

const EOCD = 0x06054b50; // end of central directory
const CENTRAL = 0x02014b50; // a central directory entry

/**
 * The files in a ZIP: path -> bytes (folders left out). When every path is inside one top folder and there's no
 * manifest.json beside it, that folder is taken off (a ZIP of the folder rather than of its contents).
 * @param {Uint8Array} data @returns {Promise<Map<string, Uint8Array>>}
 */
export async function readZip(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let end = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === EOCD) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error(labels.notZip);
  const count = view.getUint16(end + 10, true);
  let p = view.getUint32(end + 16, true);
  const names = new TextDecoder();
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== CENTRAL) throw new Error(labels.damaged);
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const skip = nameLen + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = names.decode(data.subarray(p + 46, p + 46 + nameLen));
    p += 46 + skip;
    if (name.endsWith("/")) continue;
    if (!safePath(name)) throw new Error(format(labels.outside, { name }));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = data.subarray(start, start + size);
    if (method === 0) files.set(name, raw.slice());
    else if (method === 8) files.set(name, await inflate(raw));
    else throw new Error(format(labels.packing, { name }));
  }
  return withoutTopFolder(files);
}

/** A relative path that stays inside the folder it's written to. */
const safePath = (/** @type {string} */ p) =>
  !p.startsWith("/") && !/^[a-z]:/i.test(p) && !p.split(/[\\/]/).includes("..");

async function inflate(/** @type {Uint8Array} */ raw) {
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function withoutTopFolder(/** @type {Map<string, Uint8Array>} */ files) {
  const paths = [...files.keys()];
  const top = paths[0]?.split("/")[0];
  if (!top || files.has("manifest.json") || !paths.every((p) => p.startsWith(`${top}/`))) return files;
  return new Map([...files].map(([p, b]) => [p.slice(top.length + 1), b]));
}
