// @ts-check
// Minimal ZIP reader (3MF files are ZIPs). Works on any Blob/File; reads only what's asked. replaceIn: the same ZIP with
// one of its files changed.

import { pack } from "../../core/zip.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

async function bytes(blob, start, end) {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

function u16(b, o) {
  return b[o] | (b[o + 1] << 8);
}
function u32(b, o) {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000;
}

export async function openZip(blob) {
  const size = blob.size;
  const tailLen = Math.min(size, 65557);
  const tail = await bytes(blob, size - tailLen, size);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 0x05 && tail[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error(labels.notZip);
  let count = u16(tail, eocd + 10);
  let cdSize = u32(tail, eocd + 12);
  let cdOffset = u32(tail, eocd + 16);
  if (cdOffset === 0xffffffff || count === 0xffff) {
    // ZIP64 locator sits right before EOCD
    const loc = eocd - 20;
    if (loc >= 0 && u32(tail, loc) === 0x07064b50) {
      const recOff = Number(new DataView(tail.buffer, tail.byteOffset + loc + 8, 8).getBigUint64(0, true));
      const rec = await bytes(blob, recOff, recOff + 56);
      const dv = new DataView(rec.buffer);
      count = Number(dv.getBigUint64(32, true));
      cdSize = Number(dv.getBigUint64(40, true));
      cdOffset = Number(dv.getBigUint64(48, true));
    }
  }
  const cd = await bytes(blob, cdOffset, cdOffset + cdSize);
  const entries = new Map();
  const dec = new TextDecoder();
  for (let p = 0, i = 0; i < count && p + 46 <= cd.length; i++) {
    if (u32(cd, p) !== 0x02014b50) break;
    const method = u16(cd, p + 10);
    let compSize = u32(cd, p + 20);
    let size = u32(cd, p + 24);
    const nameLen = u16(cd, p + 28);
    const extraLen = u16(cd, p + 30);
    const commentLen = u16(cd, p + 32);
    let localOffset = u32(cd, p + 42);
    const name = dec.decode(cd.subarray(p + 46, p + 46 + nameLen));
    // ZIP64 extra field
    let e = p + 46 + nameLen;
    const eEnd = e + extraLen;
    while (e + 4 <= eEnd) {
      const id = u16(cd, e);
      const len = u16(cd, e + 2);
      if (id === 0x0001) {
        const dv = new DataView(cd.buffer, cd.byteOffset + e + 4, len);
        let q = 0;
        if (size === 0xffffffff) (size = Number(dv.getBigUint64(q, true))), (q += 8);
        if (compSize === 0xffffffff) (compSize = Number(dv.getBigUint64(q, true))), (q += 8);
        if (localOffset === 0xffffffff) localOffset = Number(dv.getBigUint64(q, true));
      }
      e += 4 + len;
    }
    entries.set(name, { name, method, compSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }

  async function read(name) {
    const ent = entries.get(name);
    if (!ent) return null;
    const lh = await bytes(blob, ent.localOffset, ent.localOffset + 30);
    const start = ent.localOffset + 30 + u16(lh, 26) + u16(lh, 28);
    const raw = blob.slice(start, start + ent.compSize);
    if (ent.method === 0) return new Uint8Array(await raw.arrayBuffer());
    if (ent.method !== 8) throw new Error(format(labels.compression, { name }));
    const stream = raw.stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  return {
    /** where things are in it (replaceIn) */
    entries,
    directory: { at: cdOffset, bytes: cd },
    names: () => [...entries.keys()],
    has: (n) => entries.has(n),
    read,
    async text(name) {
      const b = await read(name);
      return b ? new TextDecoder().decode(b) : null;
    },
  };
}

/**
 * The ZIP with one of its files changed: every other one is the same bytes, still packed as it was.
 * @param {Blob} blob @param {string} name @param {Uint8Array} content @returns {Promise<Blob>}
 */
export async function replaceIn(blob, name, content) {
  const zip = await openZip(blob);
  const old = zip.entries.get(name);
  const all = [...zip.entries.values()];
  if (!old || all.some((e) => u32big(e))) throw new Error(format(labels.compression, { name }));
  const { at, bytes: cd } = zip.directory;
  const start = old.localOffset;
  const end = Math.min(at, ...all.map((e) => e.localOffset).filter((o) => o > start));
  const { size, crc, data } = await pack(content);
  const path = new TextEncoder().encode(name);
  // the file's own header, at the end of the files
  const head = new Uint8Array(30 + path.length);
  const h = new DataView(head.buffer);
  const put = (/** @type {DataView} */ v, /** @type {number} */ o) => {
    v.setUint16(o, 0x0800, true); // UTF-8 names, the sizes in the headers
    v.setUint16(o + 2, 8, true);
    v.setUint32(o + 8, crc, true);
    v.setUint32(o + 12, data.length, true);
    v.setUint32(o + 16, size, true);
  };
  h.setUint32(0, 0x04034b50, true);
  h.setUint16(4, 20, true);
  put(h, 6);
  h.setUint16(26, path.length, true);
  head.set(path, 30);
  const files = [blob.slice(0, start), blob.slice(end, at), head, data];
  const newAt = at - (end - start);
  // the directory: the changed file's sizes and place, the others' places after it moved up
  const dir = cd.slice();
  const d = new DataView(dir.buffer);
  const dec = new TextDecoder();
  let p = 0;
  let count = 0;
  for (; p + 46 <= dir.length && d.getUint32(p, true) === 0x02014b50; count++) {
    const n = d.getUint16(p + 28, true);
    const offset = d.getUint32(p + 42, true);
    if (dec.decode(dir.subarray(p + 46, p + 46 + n)) === name) {
      h.setUint32(10, d.getUint32(p + 12, true), true); // its date
      put(d, p + 8);
      d.setUint32(p + 42, newAt, true);
    } else if (offset > start) d.setUint32(p + 42, offset - (end - start), true);
    p += 46 + n + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  const tail = new Uint8Array(22);
  const t = new DataView(tail.buffer);
  t.setUint32(0, 0x06054b50, true);
  t.setUint16(8, count, true);
  t.setUint16(10, count, true);
  t.setUint32(12, p, true);
  t.setUint32(16, newAt + head.length + data.length, true);
  return new Blob([...files, dir.subarray(0, p), tail], { type: blob.type });
}

/** Whether an entry is past what a plain ZIP can say. */
const u32big = (e) => Math.max(e.compSize, e.size, e.localOffset) >= 0xffffffff;
