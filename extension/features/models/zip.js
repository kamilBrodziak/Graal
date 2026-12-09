// @ts-check
// Minimal read-only ZIP reader (3MF files are ZIPs). Works on any Blob/File; reads only what's asked.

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
    names: () => [...entries.keys()],
    has: (n) => entries.has(n),
    read,
    async text(name) {
      const b = await read(name);
      return b ? new TextDecoder().decode(b) : null;
    },
  };
}
