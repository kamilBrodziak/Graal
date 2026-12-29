// @ts-check
// ZIP files without a library: reading one (a release's download, a ZIP of a model's files, a backup) – its central
// directory, each file stored or deflated – and making one (a backup), through the browser's own
// (De)CompressionStream. Enough for the ZIPs `zip`, Windows and GitHub make; no ZIP64, no encryption.
// The background worker loads this too (through data/store.js) and can't wait at a module's top level: the words are
// read when there's an error to word.

/** @param {"notZip" | "damaged" | "outside" | "packing"} key @param {Record<string, string>} [values] @returns {Promise<never>} */
async function fail(key, values = {}) {
  const { moduleLabels, format } = await import("./ui/component/labels.js");
  const labels = await moduleLabels(import.meta.url);
  throw new Error(format(labels[key], values));
}

const EOCD = 0x06054b50; // end of central directory
const CENTRAL = 0x02014b50; // a central directory entry
const LOCAL = 0x04034b50; // a file's own header
const UTF8 = 0x0800; // the names are UTF-8

/**
 * The files in a ZIP: path -> bytes (folders left out). When every path is inside one top folder and there's no
 * manifest.json beside it, that folder is taken off (a ZIP of the folder rather than of its contents).
 * @param {Uint8Array} data @returns {Promise<Map<string, Uint8Array>>}
 */
export const readZip = async (data) => withoutTopFolder(await zipFiles(data));

/**
 * The files in a ZIP exactly as they're named in it: path -> bytes. check: each one compared with its checksum too
 * (a damaged file throws).
 * @param {Uint8Array} data @param {{ check?: boolean }} [opts] @returns {Promise<Map<string, Uint8Array>>}
 */
export async function zipFiles(data, { check = false } = {}) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let end = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === EOCD) {
      end = i;
      break;
    }
  }
  if (end < 0) await fail("notZip");
  const count = view.getUint16(end + 10, true);
  let p = view.getUint32(end + 16, true);
  const names = new TextDecoder();
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== CENTRAL) await fail("damaged");
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const skip = nameLen + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = names.decode(data.subarray(p + 46, p + 46 + nameLen));
    p += 46 + skip;
    if (name.endsWith("/")) continue;
    if (!safePath(name)) await fail("outside", { name });
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = data.subarray(start, start + size);
    if (method === 0) files.set(name, raw.slice());
    else if (method === 8) files.set(name, await inflate(raw));
    else await fail("packing", { name });
    if (check && crc32(files.get(name)) !== crc) await fail("damaged");
  }
  return files;
}

/** A relative path that stays inside the folder it's written to. */
const safePath = (/** @type {string} */ p) =>
  !p.startsWith("/") && !/^[a-z]:/i.test(p) && !p.split(/[\\/]/).includes("..");

/** @param {Uint8Array} bytes @param {CompressionStream | DecompressionStream} through */
const piped = async (bytes, through) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());
const inflate = (/** @type {Uint8Array} */ raw) => piped(raw, new DecompressionStream("deflate-raw"));
const deflate = (/** @type {Uint8Array} */ bytes) => piped(bytes, new CompressionStream("deflate-raw"));

function withoutTopFolder(/** @type {Map<string, Uint8Array>} */ files) {
  const paths = [...files.keys()];
  const top = paths[0]?.split("/")[0];
  if (!top || files.has("manifest.json") || !paths.every((p) => p.startsWith(`${top}/`))) return files;
  return new Map([...files].map(([p, b]) => [p.slice(top.length + 1), b]));
}

/* ---------- making one ---------- */

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

/** A file's checksum as ZIPs keep it. @param {Uint8Array} bytes */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** @typedef {{ size: number, crc: number, data: Uint8Array }} Packed a file's content, compressed for a ZIP */

/** Compresses a file's content; what comes back can go into several ZIPs. @param {Uint8Array} bytes @returns {Promise<Packed>} */
export const pack = async (bytes) => ({ size: bytes.length, crc: crc32(bytes), data: await deflate(bytes) });

/**
 * A ZIP of the files (path -> their packed content), all dated `at`.
 * @param {Map<string, Packed>} files @param {Date} [at] @returns {Uint8Array}
 */
export function makeZip(files, at = new Date()) {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  const date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const list = [...files].map(([path, f]) => ({ name: new TextEncoder().encode(path), f, start: 0 }));
  const filesLength = list.reduce((n, { name, f }) => n + 30 + name.length + f.data.length, 0);
  const centralLength = list.reduce((n, { name }) => n + 46 + name.length, 0);
  const out = new Uint8Array(filesLength + centralLength + 22);
  const view = new DataView(out.buffer);
  let p = 0;
  // what a file's own header and its directory entry both say: version 2.0, UTF-8 names, deflated, when, sizes
  const facts = (/** @type {number} */ to, /** @type {typeof list[0]} */ { name, f }) => {
    view.setUint16(to, 20, true);
    view.setUint16(to + 2, UTF8, true);
    view.setUint16(to + 4, 8, true);
    view.setUint16(to + 6, time, true);
    view.setUint16(to + 8, date, true);
    view.setUint32(to + 10, f.crc, true);
    view.setUint32(to + 14, f.data.length, true);
    view.setUint32(to + 18, f.size, true);
    view.setUint16(to + 22, name.length, true);
  };
  for (const it of list) {
    it.start = p;
    view.setUint32(p, LOCAL, true);
    facts(p + 4, it);
    out.set(it.name, p + 30);
    out.set(it.f.data, p + 30 + it.name.length);
    p += 30 + it.name.length + it.f.data.length;
  }
  for (const it of list) {
    view.setUint32(p, CENTRAL, true);
    view.setUint16(p + 4, 20, true);
    facts(p + 6, it);
    view.setUint32(p + 42, it.start, true);
    out.set(it.name, p + 46);
    p += 46 + it.name.length;
  }
  view.setUint32(p, EOCD, true);
  view.setUint16(p + 8, list.length, true);
  view.setUint16(p + 10, list.length, true);
  view.setUint32(p + 12, centralLength, true);
  view.setUint32(p + 16, filesLength, true);
  return out;
}
