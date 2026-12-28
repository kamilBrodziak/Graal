import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inline, list, paragraphs, fillVars } from "../extension/core/md.js";
import {
  parsePart,
  prettyPartName,
  groupParts,
  partCount,
  shortenTitle,
  gameFromTitle,
  gameTagVariants,
  buildTags,
  nextVersion,
  currentVersion,
  formatDate,
  parseDate,
  minBed,
  slugify,
} from "../extension/core/text.js";
import {
  defaultTemplate,
  emptyModel,
  renderDescription,
  itemOn,
  lintModel,
  upgradeModel,
} from "../extension/features/models/template.js";
import { modelFromListing, splitSections } from "../extension/features/models/importer.js";
import { openZip } from "../extension/features/models/zip.js";
import { read3mf, stlSize, settingsSummary } from "../extension/features/models/threemf.js";
import { similarity } from "../extension/features/sync/sources.js";

/* ---------- markdown ---------- */

test("inline markdown escapes html and formats bold, italic, links", () => {
  assert.equal(inline("**a** <b> *c*"), "<strong>a</strong> &lt;b&gt; <em>c</em>");
  assert.match(inline("[PayPal](https://x.y/?a=1&b=2)"), /<a href="https:\/\/x.y\/\?a=1&amp;b=2"[^>]*>PayPal<\/a>/);
  assert.equal(inline("[bad](javascript:alert(1))"), "[bad](javascript:alert(1))");
  assert.equal(inline("x16 * 2 * 3"), "x16 * 2 * 3");
});

test("list items with sub-points become nested lists", () => {
  assert.equal(list(["a\n- b\n- c", ""]), "<ul><li><p>a</p><ul><li><p>b</p></li><li><p>c</p></li></ul></li></ul>");
  assert.equal(paragraphs("a\nb\n\nc"), "<p>a<br>b</p><p>c</p>");
});

test("fillVars skips items with missing required vars, allows optional", () => {
  assert.equal(fillVars("{{a}} g", { a: "5" }), "5 g");
  assert.equal(fillVars("{{a}} g", { a: "" }), null);
  assert.equal(fillVars("x{{b?}}", {}), "x");
});

/* ---------- names ---------- */

test("parsePart understands counts, optional, variants and accessories", () => {
  const p = parsePart("Workers_VP_Player_Count_Holder_3_Players.stl");
  assert.equal(p.key, "Workers_VP_Player_Count_Holder");
  assert.equal(p.title, "Workers VP player count holder");
  assert.equal(p.variant, "3 players");
  const c = parsePart("Resources_Workers_Holder_Cover_x2.stl");
  assert.equal(c.accessory, "cover");
  assert.equal(c.count, 2);
  assert.equal(parsePart("Cards_Divider_xXY.stl").asNeeded, true);
  assert.equal(parsePart("Minis_Holder_Cover_x3_OPTIONAL.stl").optional, true);
  assert.equal(parsePart("Tech_Tiles_Holder_Shelf_x3.stl").accessory, "shelf");
  assert.equal(prettyPartName("Resources_Workers_Holder_Cover_x2.stl"), "Resources workers holder cover (×2)");
});

test("groupParts puts holders, covers, shelves and variants together", () => {
  const groups = groupParts([
    "Setup_Holder.stl",
    "Setup_Holder_Cover.stl",
    "Setup_Holder_Idols_Research_Shelf.stl",
    "Workers_VP_Player_Count_Holder.stl",
    "Workers_VP_Player_Count_Holder_3_Players.stl",
    "Workers_VP_Player_Count_Holder_Cover.stl",
    "Tech_Tiles_Futurespan_Signal_Tokens.stl",
  ]);
  assert.deepEqual(
    groups.map((g) => g.title),
    ["Setup holder", "Workers VP player count holder", "Tech tiles futurespan signal tokens"],
  );
  assert.equal(groups[0].parts.length, 3);
  assert.equal(partCount(["A_x4.stl", "B.stl", "C_xXY.stl"]), 6);
});

test("shortenTitle keeps MakerWorld titles within 50 characters", () => {
  assert.equal(
    shortenTitle("Puerto Rico Special Edition Insert / Organizer"),
    "Puerto Rico Special Edition Insert / Organizer",
  );
  assert.equal(
    shortenTitle("Robinson Crusoe Collector's Edition ALL IN Insert / Organizer"),
    "Robinson Crusoe Collector's Edition ALL IN Insert",
  );
  assert.equal(
    shortenTitle("Hegemony Board Game + 2 expansions Insert / Organizer"),
    "Hegemony Board Game + 2 expansions Insert",
  );
  for (const t of [
    "Mage Knight Ultimate Edition Deluxe Insert / Organizer With Save System",
    "War Chest ALL IN (except Tournament Kit) Insert / Organizer",
  ])
    assert.ok(shortenTitle(t).length <= 50, t);
});

test("gameFromTitle strips insert words", () => {
  assert.equal(gameFromTitle("Puerto Rico Special Edition Insert / Organizer"), "Puerto Rico Special Edition");
  assert.equal(gameFromTitle("SETI ALL IN insert / organizer"), "SETI");
  assert.equal(gameFromTitle("Hegemony Board Game + 2 expansions Insert / Organizer"), "Hegemony");
  assert.equal(gameFromTitle("War Chest ALL IN (except Tournament Kit) Insert / Organizer"), "War Chest");
});

test("tags: game variants first, printables uses underscores, max respected", () => {
  const v = gameTagVariants("Puerto Rico Special Edition");
  for (const t of [
    "puerto rico special edition",
    "puerto rico",
    "puerto",
    "special edition",
    "puerto rico special",
    "puertoricospecialedition",
  ])
    assert.ok(v.includes(t), t);
  const p = buildTags("Puerto Rico", { site: "printables" });
  assert.ok(p.includes("puerto_rico") && p.includes("board_game_insert"));
  assert.ok(!p.some((t) => t.includes(" ")));
  assert.ok(p.length > 10, "Printables gets them all");
  const all = buildTags("Puerto Rico", { removed: ["tabletop"], max: 999 });
  assert.ok(!all.includes("tabletop") && all.includes("storage"));
});

test("MakerWorld's 10 tags: the game and its insert first, then yours", () => {
  const insert = ["board game insert", "insert", "organizer", "board game organizer"];
  assert.deepEqual(buildTags("Puerto Rico Special Edition", { extra: ["Acrylic Tiles"] }), [
    "puerto rico",
    "puerto rico insert",
    "puerto rico organizer",
    "puerto rico special edition",
    ...insert,
    "acrylic tiles",
    "board game",
  ]);
  // a name without edition words, one tag removed: the next ones move up
  assert.deepEqual(buildTags("Puerto Rico", { removed: ["organizer"] }).slice(0, 6), [
    "puerto rico",
    "puerto rico insert",
    "puerto rico organizer",
    "board game insert",
    "insert",
    "board game organizer",
  ]);
  // an imported listing's own tags: the ones Graal makes anyway don't push yours out
  assert.equal(buildTags("Puerto Rico", { extra: ["rico", "storage", "acrylic tiles"] })[7], "acrylic tiles");
  assert.equal(buildTags("Puerto Rico").length, 10);
  assert.equal(buildTags("")[0], "board game insert");
});

test("versions and dates", () => {
  assert.equal(currentVersion([]), "1.0");
  assert.equal(nextVersion([], false), "1.1");
  assert.equal(nextVersion([{ version: "1.1" }, { version: "2.0" }], false), "2.1");
  assert.equal(nextVersion([{ version: "2.1" }], true), "3.0");
  assert.equal(formatDate("2026-11-01"), "01.11.2026");
  assert.equal(parseDate("Update 1.11.2026 - version 1.1"), "2026-11-01");
  assert.equal(slugify("Ada's Dream Deluxe Edition"), "adas-dream-deluxe-edition");
});

test("minBed matches the numbers from published listings", () => {
  // Puerto Rico: setup holder 193.6 x 154.8 -> 194 x 155
  assert.deepEqual(
    minBed([
      [193.6, 154.8],
      [140, 143.6],
    ]),
    [194, 155],
  );
  // Quacks: 78.4 x 244.8 and 127.2 x 132.8 -> 245 x 128
  assert.deepEqual(
    minBed([
      [78.4, 244.8],
      [127.2, 132.8],
    ]),
    [245, 128],
  );
});

/* ---------- template ---------- */

function sampleModel() {
  const t = defaultTemplate();
  const m = emptyModel("x", t);
  m.title = "Test Insert";
  m.game = "Test";
  Object.assign(m.stats, {
    filament: "663",
    bedX: "194",
    bedY: "155",
    parts: "13",
    plates: "8",
    printSettings: "12% gyroid infill",
  });
  m.features = [
    { title: "Setup holder", text: "holds setup", on: true },
    { title: "Hidden", text: "", on: false },
  ];
  m.expansions = { "Big expansion": true, "Off expansion": false };
  m.sections.notes = { custom: ["Model specific note"] };
  m.updates = [{ version: "1.1", date: "2026-11-01", items: ["fixed a thing"] }];
  return { t, m };
}

test("renderDescription renders sections, vars, features, expansions, updates", () => {
  const { t, m } = sampleModel();
  const html = renderDescription(m, t, { files: [] });
  assert.match(html, /<h3>Support my work<\/h3>/);
  assert.match(html, /about 663 g/);
  assert.match(html, /194 × 155 mm/);
  assert.match(html, /<strong>Setup holder<\/strong> – holds setup/);
  assert.doesNotMatch(html, /Hidden/);
  assert.match(html, /<strong>Big expansion<\/strong>/);
  assert.doesNotMatch(html, /Off expansion/);
  assert.match(html, /Model specific note/);
  assert.match(html, /<h3>Update 01\.11\.2026 – version 1\.1<\/h3><ul><li><p>fixed a thing/);
  assert.match(html, /My settings: 12% gyroid infill\./);
  assert.ok(html.indexOf("Support my work") < html.indexOf("At a glance"));
});

test("expansions render grouped under the slot's text, or one item each", () => {
  const { t, m } = sampleModel();
  m.expansions = { Seafarers: true, "Cities & Knights": true, Off: false };
  m.expansionNotes = { Seafarers: "  ships and\n frames ", Off: "ignored" };
  const supports = (html) => html.slice(html.indexOf("<h3>Supports</h3>"), html.indexOf("<h3>What"));
  const grouped = supports(renderDescription(m, t, { files: [] }));
  assert.match(
    grouped,
    /<li><p><strong>Expansions<\/strong><\/p><ul><li><p><strong>Seafarers<\/strong> – ships and frames<\/p><\/li><li><p><strong>Cities &amp; Knights<\/strong><\/p><\/li><\/ul><\/li>/,
  );
  assert.doesNotMatch(grouped, /Off|ignored/);

  const flat = structuredClone(t);
  flat.sections.find((s) => s.id === "supports").items.find((i) => i.id === "@expansions").text = "";
  const html = supports(renderDescription(m, flat, { files: [] }));
  assert.match(
    html,
    /<li><p><strong>Seafarers<\/strong> – ships and frames<\/p><\/li><li><p><strong>Cities &amp; Knights<\/strong><\/p><\/li>/,
  );
  assert.doesNotMatch(html, /Expansions/);

  m.expansions = {};
  assert.doesNotMatch(supports(renderDescription(m, t, { files: [] })), /Expansions/);
});

test("a model can override a template item's text", () => {
  const { t, m } = sampleModel();
  m.sections.glance = {
    overrides: {
      filament: "🧵 **Filament:** {{filament}} g, plus a spare spool",
      lidLift: "📦 **Lid lift:** {{missingVar}}",
    },
  };
  const html = renderDescription(m, t, { files: [] });
  assert.match(html, /<strong>Filament:<\/strong> 663 g, plus a spare spool/);
  assert.doesNotMatch(html, /Lid lift/); // empty variable hides the overridden item too
  assert.ok(lintModel(m, t, { files: [] }).some((w) => w.includes("lidLift") && w.includes("missingVar")));

  // the new template drops "filament": its override becomes a custom item instead of disappearing
  const t2 = structuredClone(t);
  t2.version = t.version + 1;
  const g = t2.sections.find((s) => s.id === "glance");
  g.items = g.items.filter((i) => i.id !== "filament");
  const up = upgradeModel(m, t2, t, { files: [] });
  assert.deepEqual(up.sections.glance.custom, ["🧵 **Filament:** {{filament}} g, plus a spare spool"]);
  assert.equal(up.sections.glance.overrides.filament, undefined);
  assert.ok(up.sections.glance.overrides.lidLift);
});

test("conditional items follow file names unless toggled", () => {
  const { t, m } = sampleModel();
  const ins = t.sections.find((s) => s.id === "instructions");
  const joints = ins.items.find((i) => i.id === "joints");
  assert.equal(itemOn(m, ins, joints, { files: ["Setup_Holder.stl"] }), false);
  assert.equal(itemOn(m, ins, joints, { files: ["Dashboard_Joint.stl"] }), true);
  m.sections.instructions = { items: { joints: false } };
  assert.equal(itemOn(m, ins, joints, { files: ["Dashboard_Joint.stl"] }), false);
});

test("missing variables hide items and are reported", () => {
  const { t, m } = sampleModel();
  m.stats.filament = "";
  assert.doesNotMatch(renderDescription(m, t, { files: [] }), /Filament/);
  assert.ok(lintModel(m, t, {}).some((w) => w.includes("filament")));
});

test("upgradeModel drops states of removed items and keeps custom content", () => {
  const { t, m } = sampleModel();
  m.sections.notes = { items: { lid: false, gone: true }, custom: ["keep me"] };
  const t2 = structuredClone(t);
  t2.version = 2;
  const up = upgradeModel(m, t2);
  assert.equal(up.templateVersion, 2);
  assert.deepEqual(up.sections.notes.items, { lid: false });
  assert.deepEqual(up.sections.notes.custom, ["keep me"]);
});

/* ---------- importer ---------- */

const PUBLISHED = `<p>If you want, you can help me with designing inserts by donating here:</p><p><a href="https://www.paypal.com/donate">https://www.paypal.com/donate</a></p><p>Hello,<br><br>for those that don't know my insert philosophy...</p>
<h3><strong>Update 01.11.2026 - version 1.1:</strong></h3><ul><li><p>4 holders redesigned:</p><ul><li><p>Tech Tiles Holder - now with shelves,</p></li></ul></li><li><p>updated pictures.</p></li></ul>
<h3><strong>Important Notes:</strong></h3><ul><li><p>If you want to acquire commercial licence for this model, visit my club page on printables,</p></li><li><p>my inserts are without lid lift unless I specifcally state otherwise,</p></li><li><p>Clearence for holder covers is very small - 0.2mm horizontal.</p></li><li><p>it uses tile trays from the original insert.</p></li></ul>
<h3><strong>Supports:</strong></h3><ul><li><p><strong>vertical storage</strong>,</p></li><li><p><strong>Space Agencies expansion,</strong></p></li><li><p><strong>acrylic tiles,</strong></p></li><li><p><strong>sleeves </strong>- 70 microns, possibly up to 100 microns</p></li></ul>
<h3><strong>This insert features:</strong></h3><ul><li><p><strong>setup holder </strong>- holds everything required for setup,</p></li><li><p><strong>resources holder&nbsp;</strong>- holds resources, coins,</p></li></ul>
<h3><strong>Requirements:</strong></h3><ul><li><p>about 663g filament needed, (depends on your settings, I printed with 12% gyroid infill, 2 walls, 4 top and 3 bottom layers, 0.42 line width),&nbsp;</p></li><li><p>at least 194mm x 155mm print bed (maybe lower if you rotate it).</p></li></ul>
<h3><strong>Instructions:</strong></h3><p><strong>Supports</strong> - no supports required.</p><ul><li><p>every file ended with xX (for example x16) - print X times (in given example - 16 times),</p></li><li><p>refer to pictures how to organize the box.</p></li></ul>
<h3><strong>What future holds:</strong></h3><ul><li><p>maybe I will redesign the tile trays.</p></li></ul><p>Enjoy!</p>
<h3>Post processing:</h3><p>sand the edges</p>`;

test("splitSections finds headings, list items and nested points", () => {
  const s = splitSections(PUBLISHED);
  assert.equal(s[1].heading, "Update 01.11.2026 - version 1.1");
  assert.equal(s[1].items[0], "4 holders redesigned:\n- Tech Tiles Holder - now with shelves");
});

test("modelFromListing: a sleeves line keeps its words", () => {
  const sleeves = (line) =>
    modelFromListing(
      { title: "Example Game insert", description: `<h3>Supports:</h3><ul><li><p>${line}</p></li></ul>`, tags: [] },
      defaultTemplate(),
    ).vars.sleeves;
  assert.equal(sleeves("Sleeved cards, tested with 70 microns"), "Sleeved cards, tested with 70 microns");
  assert.equal(sleeves("<strong>Sleeves</strong> - 70 microns"), "70 microns");
});

test("modelFromListing maps an old description onto the template", () => {
  const t = defaultTemplate();
  const m = modelFromListing(
    {
      title: "SETI ALL IN insert / organizer",
      description: PUBLISHED,
      tags: ["boardgame", "seti"],
      firstPublish: "2026-02-21T22:54:37Z",
    },
    t,
  );
  assert.equal(m.id, "seti-all-in-insert-organizer");
  assert.equal(m.game, "SETI");
  assert.equal(m.stats.filament, "663");
  assert.deepEqual([m.stats.bedX, m.stats.bedY], ["194", "155"]);
  assert.equal(m.vars.bedNote, " (maybe lower if you rotate it)");
  assert.equal(m.stats.printSettings, "12% gyroid infill, 2 walls, 4 top and 3 bottom layers, 0.42 mm line width");
  assert.equal(m.vars.sleeves, "70 microns, possibly up to 100 microns");
  assert.equal(m.sections.notes.items.lid, true);
  assert.equal(m.sections.notes.items.clearance, true);
  assert.equal(m.sections.notes.items.cardsTight, false);
  assert.deepEqual(m.sections.notes.custom, ["It uses tile trays from the original insert"]);
  assert.deepEqual(m.sections.supports.custom, ["**Acrylic tiles**"]);
  assert.deepEqual(m.expansions, { "Space Agencies expansion": true });
  assert.equal(m.sections.instructions.items.noSupports, true);
  assert.equal(m.sections.instructions.items.multiples, true);
  assert.equal(m.sections.instructions.items.photos, true);
  assert.equal(m.sections.instructions.items.settings, true);
  assert.deepEqual(
    m.features.map((f) => [f.title, f.text]),
    [
      ["Setup holder", "holds everything required for setup"],
      ["Resources holder", "holds resources, coins"],
    ],
  );
  assert.equal(m.updates[0].version, "1.1");
  assert.equal(m.updates[0].date, "2026-11-01");
  assert.equal(m.sections.future.text, "Maybe I will redesign the tile trays");
  assert.match(m.privateNotes, /Post processing/);
  assert.equal(m.createdAt, "2026-02-21T22:54:37Z");
  const html = renderDescription(m, t, { files: [] });
  assert.match(html, /Space Agencies expansion/);
  assert.equal((html.match(/Enjoy!/g) || []).length, 1);
});

test("similarity pairs folders and listings", () => {
  assert.equal(similarity("Puerto Rico", "Puerto Rico Special Edition Insert / Organizer"), 1);
  assert.equal(similarity("Arnak", "Lost Ruins Of Arnak Board Game + 2 expansions Insert / Organizer"), 1);
  assert.ok(similarity("Scythe", "Barrage ALL IN Board Game Insert") < 0.5);
});

/* ---------- zip / 3mf / stl ---------- */

async function deflate(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Build a small ZIP (one deflated, one stored entry). */
async function makeZip(files) {
  const enc = new TextEncoder();
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, text, method] of files) {
    const raw = enc.encode(text);
    const data = method === 8 ? await deflate(raw) : raw;
    const nb = enc.encode(name);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(8, method, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, raw.length, true);
    lh.setUint16(26, nb.length, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(10, method, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, raw.length, true);
    ch.setUint16(28, nb.length, true);
    ch.setUint32(42, offset, true);
    locals.push(new Uint8Array(lh.buffer), nb, data);
    central.push(new Uint8Array(ch.buffer), nb);
    offset += 30 + nb.length + data.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(8, files.length, true);
  eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, cdSize, true);
  eocd.setUint32(16, offset, true);
  return new Blob([...locals, ...central, new Uint8Array(eocd.buffer)]);
}

test("read3mf extracts plates, settings, objects and plate footprints", async () => {
  const ps = {
    sparse_infill_density: "12%",
    sparse_infill_pattern: "gyroid",
    wall_loops: "2",
    top_shell_layers: "4",
    bottom_shell_layers: "3",
    line_width: "0.42",
    layer_height: "0.24",
    printer_model: "Bambu Lab P1S",
    filament_type: ["PETG", "PETG"],
  };
  const zip = await makeZip([
    ["Metadata/project_settings.config", JSON.stringify(ps), 8],
    [
      "Metadata/model_settings.config",
      '<config><object id="1"><metadata key="name" value="A_Holder.stl"/></object></config>',
      0,
    ],
    [
      "Metadata/plate_1.json",
      JSON.stringify({
        bbox_objects: [
          { name: "A_Holder.stl", bbox: [0, 0, 100, 50] },
          { name: "wipe_tower", bbox: [0, 0, 30, 30] },
        ],
      }),
      8,
    ],
    ["Metadata/plate_1.png", "png", 0],
    ["Metadata/plate_2.png", "png", 0],
  ]);
  const z = await openZip(zip);
  assert.equal(z.names().length, 5);
  const info = await read3mf(zip);
  assert.equal(info.plates, 2);
  assert.equal(info.printer, "Bambu Lab P1S");
  assert.deepEqual(info.objects, ["A_Holder.stl"]);
  assert.deepEqual(info.footprints, { "A_Holder.stl": [100, 50] });
  assert.equal(
    info.settingsText,
    "12% gyroid infill, 2 walls, 4 top / 3 bottom layers, 0.42 mm line width, 0.24 mm layer height",
  );
  assert.deepEqual(info.filaments, ["PETG"]);
  assert.equal(settingsSummary(null), "");
});

test("stlSize reads binary and ascii STL", async () => {
  const buf = new ArrayBuffer(84 + 50);
  const dv = new DataView(buf);
  dv.setUint32(80, 1, true);
  [
    [0, 0, 0],
    [10, 0, 0],
    [0, 20, 5],
  ].forEach((v, k) => v.forEach((c, j) => dv.setFloat32(84 + 12 + k * 12 + j * 4, c, true)));
  assert.deepEqual(await stlSize(new Blob([buf])), [10, 20, 5]);
  const ascii =
    "solid x\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 3 0 0\nvertex 0 4 1\nendloop\nendfacet\nendsolid x\n";
  assert.deepEqual(await stlSize(new Blob([ascii])), [3, 4, 1]);
});

// Optional check against a real project on the author's machine (skipped elsewhere).
const REAL = "D:/3dPrints/Puerto Rico/Puerto Rico.3mf";
test("real 3MF (Puerto Rico) if present", { skip: !fs.existsSync(REAL) }, async () => {
  const info = await read3mf(new Blob([fs.readFileSync(REAL)]));
  assert.equal(info.plates, 8);
  assert.match(info.settingsText, /12% gyroid infill, 2 walls/);
  assert.deepEqual(info.footprints["Setup_Holder_Cover.stl"].map(Math.round), [194, 122]);
});

test("filament: the meshes' volume and surface; an estimate from the print settings when the 3MF isn't sliced", async () => {
  const { stlGeometry, estimateGrams } = await import("../extension/features/models/threemf.js");
  // a 10 mm cube, ASCII STL (12 triangles)
  const v = [
    [0, 0, 0],
    [10, 0, 0],
    [10, 10, 0],
    [0, 10, 0],
    [0, 0, 10],
    [10, 0, 10],
    [10, 10, 10],
    [0, 10, 10],
  ];
  const faces = [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 0, 4],
    [3, 4, 7],
  ];
  const stl = `solid c\n${faces.map((f) => `facet normal 0 0 0\nouter loop\n${f.map((i) => `vertex ${v[i].join(" ")}`).join("\n")}\nendloop\nendfacet`).join("\n")}\nendsolid c`;
  const g = await stlGeometry(new Blob([stl]));
  assert.deepEqual([g.size, Math.round(g.volume), Math.round(g.area)], [[10, 10, 10], 1000, 600]);
  // 100 cm³ solid-ish block, 2 walls of 0.42, 15 % infill, PLA
  const grams = estimateGrams({ volume: 100_000, area: 20_000 });
  assert.ok(grams > 20 && grams < 60, `${grams} g`);
  // PETG is denser; more infill weighs more
  assert.ok(
    estimateGrams({ volume: 100_000, area: 20_000 }, { filament_type: ["PETG"], sparse_infill_density: "40%" }) > grams,
  );
});

test("list items nest: '- ' lines under the item, '  - ' under the line before (HTML, BBCode)", async () => {
  const { itemTree, list } = await import("../extension/core/md.js");
  const { listBB } = await import("../extension/core/bbcode.js");
  const item = "**Game** – 10 zł\n- Expansions:\n  - One\n  - Two\n- Insert:\n  - Box";
  assert.deepEqual(itemTree(item), {
    text: "**Game** – 10 zł",
    sub: [
      {
        text: "Expansions:",
        sub: [
          { text: "One", sub: [] },
          { text: "Two", sub: [] },
        ],
      },
      { text: "Insert:", sub: [{ text: "Box", sub: [] }] },
    ],
  });
  // no deeper than one below the line before; flat "- " lines as before
  assert.deepEqual(itemTree("A\n    - deep").sub, [{ text: "deep", sub: [] }]);
  assert.equal(list(["A\n- b"]), "<ul><li><p>A</p><ul><li><p>b</p></li></ul></li></ul>");
  assert.equal(listBB(["A\n- b\n  - c"]), "[list]\n[*]A\n[list]\n[*]b\n[list]\n[*]c\n[/list]\n[/list]\n[/list]");
});
