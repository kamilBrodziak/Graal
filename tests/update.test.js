// Updates (extension/features/update): versions, release notes, reading a release's ZIP, writing it into a folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  compareVersions,
  nextVersion,
  releasesBetween,
  actionsBetween,
  notesView,
  releaseMarkdown,
  changelogMarkdown,
} from "../extension/features/update/releases.js";
import { readZip } from "../extension/features/update/unzip.js";
import { installFiles } from "../extension/features/update/install.js";
import { repoOf } from "../extension/features/update/github.js";

const RELEASES = {
  0.1: { date: "2026-01-01", new: ["Games"] },
  0.2: { fixed: [{ en: "Prices", pl: "Ceny" }] },
  "0.10": {
    new: ["Selling"],
    action: [{ text: { en: "Teach OLX again", pl: "Naucz OLX ponownie" }, link: "#/settings/portals" }, "Reload shops"],
  },
};

test("versions compare by number, and the next one", () => {
  assert.ok(compareVersions("0.10", "0.9") > 0);
  assert.ok(compareVersions("1.0", "0.99") > 0);
  assert.equal(compareVersions("0.1", "0.1.0"), 0);
  assert.equal(nextVersion("0.9"), "0.10");
  assert.equal(nextVersion("0.9", "major"), "1.0");
  assert.equal(nextVersion("1.0", "minor"), "1.1");
});

test("the releases between two versions, newest first; what they ask of you", () => {
  assert.deepEqual(
    releasesBetween(RELEASES, "0.1", "0.10").map((r) => r.version),
    ["0.10", "0.2"],
  );
  assert.deepEqual(releasesBetween(RELEASES, "0.10", "0.10"), []);
  assert.deepEqual(actionsBetween(RELEASES, "0.2", "0.10", "pl"), [
    { version: "0.10", text: "Naucz OLX ponownie", link: "#/settings/portals" },
    { version: "0.10", text: "Reload shops", link: "" },
  ]);
  assert.deepEqual(actionsBetween(RELEASES, "0.10", "0.10"), []);
});

test("release notes as the app shows them and as Markdown", () => {
  const [r] = notesView(releasesBetween(RELEASES, "0.9", "0.10"), "pl");
  assert.deepEqual(
    r.sections.map((s) => s.kind),
    ["action", "new"],
  );
  assert.equal(r.sections[0].items[0].text, "Naucz OLX ponownie");
  assert.equal(r.sections[0].items[0].link, "#/settings/portals");
  assert.match(releaseMarkdown(RELEASES["0.2"]), /### Fixed\n\n- Prices/);
  const log = changelogMarkdown(RELEASES);
  assert.ok(
    log.indexOf("## 0.10") < log.indexOf("## 0.2") && log.indexOf("## 0.2") < log.indexOf("## 0.1 – 2026-01-01"),
  );
});

test("the repository from the manifest's homepage", () => {
  assert.equal(repoOf("https://github.com/someone/MyRepo"), "someone/MyRepo");
  assert.equal(repoOf("https://github.com/someone/MyRepo.git"), "someone/MyRepo");
  assert.equal(repoOf(""), "");
});

test("every release in extension/releases.json has a valid version and notes", () => {
  const all = JSON.parse(fs.readFileSync(new URL("../extension/releases.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(new URL("../extension/manifest.json", import.meta.url), "utf8"));
  assert.ok(all[manifest.version], `releases.json has notes for the manifest's version ${manifest.version}`);
  for (const [v, r] of Object.entries(all)) {
    assert.match(v, /^\d+\.\d+$/, `${v}: major.minor`);
    for (const kind of Object.keys(r))
      assert.ok(["date", "new", "fixed", "changed", "action"].includes(kind), `${v}: ${kind}`);
  }
});

/* ---------- a ZIP, made here: one file stored, one deflated ---------- */

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const deflate = async (b) =>
  new Uint8Array(
    await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer(),
  );

async function makeZip(entries) {
  const enc = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, text, packed] of entries) {
    const data = enc.encode(text);
    const body = packed ? await deflate(data) : data;
    const n = enc.encode(name);
    const head = (size, sig) => {
      const h = new DataView(new ArrayBuffer(size));
      h.setUint32(0, sig, true);
      return h;
    };
    const l = head(30, 0x04034b50);
    l.setUint16(8, packed ? 8 : 0, true);
    l.setUint32(14, crc32(data), true);
    l.setUint32(18, body.length, true);
    l.setUint32(22, data.length, true);
    l.setUint16(26, n.length, true);
    const c = head(46, 0x02014b50);
    c.setUint16(10, packed ? 8 : 0, true);
    c.setUint32(16, crc32(data), true);
    c.setUint32(20, body.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, n.length, true);
    c.setUint32(42, offset, true);
    locals.push(new Uint8Array(l.buffer), n, body);
    centrals.push(new Uint8Array(c.buffer), n);
    offset += 30 + n.length + body.length;
  }
  const size = centrals.reduce((s, b) => s + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, entries.length, true);
  e.setUint16(10, entries.length, true);
  e.setUint32(12, size, true);
  e.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...locals, ...centrals, new Uint8Array(e.buffer)]).arrayBuffer());
}

const text = (b) => new TextDecoder().decode(b);

test("a ZIP's files, stored or deflated; a top folder taken off", async () => {
  const files = await readZip(
    await makeZip([
      ["manifest.json", '{"version":"0.2"}', false],
      ["app/app.js", "export const x = 1;\n".repeat(50), true],
    ]),
  );
  assert.deepEqual([...files.keys()], ["manifest.json", "app/app.js"]);
  assert.equal(text(files.get("app/app.js")), "export const x = 1;\n".repeat(50));
  const nested = await readZip(await makeZip([["MyGrail/manifest.json", "{}", true]]));
  assert.deepEqual([...nested.keys()], ["manifest.json"]);
  await assert.rejects(readZip(await makeZip([["../evil.js", "x", false]])));
  await assert.rejects(readZip(new Uint8Array(40)));
});

/* ---------- a folder, as the File System Access API gives it ---------- */

class Dir {
  constructor(name = "extension") {
    this.name = name;
    this.dirs = new Map();
    this.files = new Map();
  }

  async getDirectoryHandle(name, { create = false } = {}) {
    if (!this.dirs.has(name)) {
      if (!create) throw new DOMException("missing", "NotFoundError");
      this.dirs.set(name, new Dir(name));
    }
    return this.dirs.get(name);
  }

  async getFileHandle(name, { create = false } = {}) {
    if (!this.files.has(name) && !create) throw new DOMException("missing", "NotFoundError");
    const files = this.files;
    return {
      getFile: async () => new Blob([files.get(name)]),
      createWritable: async () => ({ write: async (b) => files.set(name, b), close: async () => {} }),
    };
  }

  async removeEntry(name) {
    if (!this.files.delete(name)) throw new DOMException("missing", "NotFoundError");
  }
}

test("a release written into the folder: manifest.json last, the old release's leftovers removed", async () => {
  const dir = new Dir();
  const old = await dir.getDirectoryHandle("features", { create: true });
  old.files.set("gone.js", new Uint8Array([1]));
  dir.files.set("mine.txt", new Uint8Array([2])); // not in any release: kept
  const enc = new TextEncoder();
  const files = new Map([
    ["manifest.json", enc.encode("{}")],
    ["features/new.js", enc.encode("x")],
  ]);
  const order = [];
  await installFiles(dir, files, ["features/gone.js", "manifest.json"], (done) => order.push(done));
  assert.deepEqual(order, [1, 2]);
  assert.deepEqual([...old.files.keys()], ["new.js"]);
  assert.ok(dir.files.has("manifest.json") && dir.files.has("mine.txt"));
  await assert.rejects(installFiles(dir, new Map([["a.js", enc.encode("x")]])));
});
