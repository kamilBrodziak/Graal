// A model's section edited as filled text (extension/features/models/sections/filled.js): what you type goes to the
// input, list or feature it's from, or becomes the model's own text.
import test from "node:test";
import assert from "node:assert/strict";
import { editSection, sectionFilled, offLines, linesOf } from "../extension/features/models/sections/filled.js";
import { renderSections, ownSection } from "../extension/features/models/sections/render.js";
import { modelScope } from "../extension/features/models/sections/scope.js";
import { parse } from "../extension/features/templates/engine/syntax.js";
import { toBBCode } from "../extension/features/templates/engine/output.js";
import { norm } from "../extension/features/models/files.js";

const yes = (id, on = true) => ({ id, label: id, kind: "yesno", default: on });
const template = {
  inputs: [
    yes("playmat"),
    yes("promo", false),
    yes("lid"),
    { id: "lidLift", label: "Lid lift", kind: "text", default: "none" },
    { id: "custom", label: "Yours", kind: "lines", default: [] },
    { id: "next", label: "Next", kind: "longtext", default: "" },
  ],
  sections: [
    {
      id: "supports",
      text: "[h]Supports[/h]\n[list]\n[*]Filament: about {{filament}} g\n[*][if=lid][b]Lid lift:[/b] {{lidLift}}[/if]\n[*][if=playmat][b]Playmat[/b][/if]\n[*][if=promo]Promo cards[/if]\n[/list]\n[each=custom as=line][list][*]{{line}}[/list][/each]",
      variants: {
        forum:
          "[h]Obsługuje[/h]\n[list]\n[*][if=playmat]Mata[/if]\n[/list]\n[each=custom as=line][list][*]{{line}}[/list][/each]",
      },
    },
    {
      id: "features",
      text: "[h]Inside[/h]\n[each=features as=feature][list][*][if=feature.text][b]{{feature.title}}[/b] – {{feature.text}}[else][b]{{feature.title}}[/b][/if][/list][/each]",
    },
    {
      id: "updates",
      text: "[each=updates as=update]\n[h]Update {{update.version}}[/h]\n[each=update.items as=item][list][*]{{item}}[/list][/each]\n[/each]",
    },
    {
      id: "expansions",
      text: "[list]\n[*][if=expansions]Expansions[each=expansions as=expansion][list][*][b]{{expansion.name}}[/b][if=expansion.note] – {{expansion.note}}[/if][/list][/each][/if]\n[/list]",
    },
    { id: "next", text: "[h]Next[/h]\n{{next}}" },
    { id: "closing", text: "Enjoy!" },
  ],
};
const ctx = { expansions: ["Festival"], upgrades: [], filaments: [], itemNames: {}, gameNames: {} };
const model = () => ({
  game: "Puerto Rico",
  stats: { filament: "640" },
  inputs: { custom: ["Sleeves", "Metal **coins**"], next: "A box" },
  i18n: { pl: { inputs: { custom: ["Koszulki", "Metalowe monety"] } } },
  features: [
    { id: "a", title: "Holder", text: "ships", parts: ["h.stl"], on: true, i18n: { pl: { title: "Pudełko" } } },
    { id: "x", title: "Hidden", text: "", parts: [], on: false },
    { id: "b", title: "Trays", text: "", parts: ["t.stl"], on: true },
  ],
  updates: [{ version: "1.1", date: "2026-01-02", items: ["Lids"] }],
  expansions: { Festival: true },
});
const at = (site = "printables", lang = "en") => ({ template, ctx, site, lang });
const sec = (id) => template.sections.find((s) => s.id === id);
const textOf = (m, id, w = at()) => sectionFilled(m, sec(id), w).text;
/** Edits a section's text (`change`: the text as shown -> as typed); what it reads as after. */
function edit(m, id, change, w = at()) {
  const typed = change(textOf(m, id, w));
  const out = editSection(m, sec(id), typed, w);
  const shown = (t) => linesOf(parse(t)).map((l) => l.bb.replace(/\[\/?b\]/g, ""));
  assert.deepEqual(shown(textOf(out, id, w)), shown(typed), "it doesn't read as what was typed");
  return out;
}
const bb = (m, id, w = at()) =>
  renderSections(m, template, ctx, w)
    .filter((s) => s.id === id)
    .map((s) => toBBCode(s.nodes))
    .join("");

test("shown filled: your values as text, the model's figures as variables; nothing changed, nothing written", () => {
  const m = model();
  assert.match(textOf(m, "supports"), /about \{\{filament\}\} g[\s\S]*Lid lift:\[\/b\] none[\s\S]*Metal \[b\]coins/);
  for (const s of template.sections)
    for (const w of [at(), at("forum", "pl")])
      assert.deepEqual(editSection(m, s, textOf(m, s.id, w), w), m, `${s.id} ${w.site}`);
});

test("a template's line taken out is switched off, typed again it's back", () => {
  const m = edit(model(), "supports", (t) => t.replace("[*][b]Playmat[/b]\n", ""));
  assert.equal(m.inputs.playmat, false);
  assert.ok(!ownSection(m, "supports"));
  const scope = modelScope(m, template, ctx, at());
  assert.deepEqual(
    offLines(sec("supports").text, scope, template).map((x) => x.id),
    ["playmat", "promo"],
  );
  const back = edit(m, "supports", (t) => t.replace("[*]Sleeves", "[*][b]Playmat[/b]\n[*]Sleeves"));
  assert.equal(back.inputs.playmat, true);
});

test("a value in a line, formatting included; the others' versions follow", () => {
  const m = edit(model(), "supports", (t) => t.replace("none", "3 [b]mm[/b]"));
  assert.equal(m.inputs.lidLift, "3 **mm**");
  assert.ok(!ownSection(m, "supports"));
});

test("your lines: added, changed, taken out – translations stay with theirs", () => {
  let m = edit(model(), "supports", (t) => t.replace("[*]Sleeves\n", "[*]New one\n[*]Sleeves\n"));
  assert.deepEqual(m.inputs.custom, ["New one", "Sleeves", "Metal **coins**"]);
  assert.deepEqual(m.i18n.pl.inputs.custom, ["", "Koszulki", "Metalowe monety"]);
  m = edit(m, "supports", (t) => t.replace("[*]Sleeves\n", ""));
  assert.deepEqual(m.i18n.pl.inputs.custom, ["", "Metalowe monety"]);
  m = edit(m, "supports", (t) => t.replace("[*]New one\n", "[*]New one[list]\n[*]small\n[/list]\n"));
  assert.equal(m.inputs.custom[0], "New one\n- small");
  // the first line of a list that has none
  const none = { ...model(), inputs: {}, i18n: undefined };
  const one = edit(none, "supports", (t) => t.replace(/\[\/list\]\s*$/, "[*]Mine\n[/list]"));
  assert.deepEqual(one.inputs.custom, ["Mine"]);
  assert.ok(!ownSection(one, "supports"));
});

test("in another language: the translation changes; a line more is that site's own text", () => {
  const pl = at("forum", "pl");
  const m = edit(model(), "supports", (t) => t.replace("Koszulki", "Koszulki na karty"), pl);
  assert.deepEqual(m.i18n.pl.inputs.custom, ["Koszulki na karty", "Metalowe monety"]);
  assert.deepEqual(m.inputs.custom, model().inputs.custom);
  const own = edit(model(), "supports", (t) => t.replace("[*]Koszulki", "[*]Nowe\n[*]Koszulki"), pl);
  assert.ok(ownSection(own, "supports"));
  assert.equal(bb(own, "supports"), bb(model(), "supports"), "the other sites' text changed");
});

test("features: text, a letter at a time, a new one as you type it, one taken out keeps its files, order", () => {
  let m = edit(model(), "features", (t) => t.replace("ships", "ships and coins"));
  assert.equal(m.features[0].text, "ships and coins");
  assert.deepEqual([m.features[0].id, m.features[0].i18n.pl.title], ["a", "Pudełko"]);
  m = edit(m, "features", (t) => t.replace("[*][b]Trays[/b]", "[*][b]Trays[/b] – goods\n[*]Box"));
  assert.deepEqual(
    m.features.map((f) => [f.title, f.text]),
    [
      ["Holder", "ships and coins"],
      ["Hidden", ""],
      ["Trays", "goods"],
      ["Box", ""],
    ],
  );
  // typed right after a name, still bold
  let bold = model();
  const typed = " – goods";
  for (let i = 1; i <= typed.length; i++)
    bold = editSection(
      bold,
      sec("features"),
      textOf(model(), "features").replace("Trays[/b]", `Trays${typed.slice(0, i)}[/b]`),
      at(),
    );
  assert.deepEqual([bold.features[2].title, bold.features[2].text], ["Trays", "goods"]);
  const less = edit(m, "features", (t) => t.replace(/\[\*\]\[b\]Holder.*\n/, ""));
  assert.deepEqual([less.features.find((f) => f.id === "a").on, less.features.length], [false, 4]);
  const moved = edit(model(), "features", (t) => t.replace(/(\[\*\]\[b\]Holder.*\n)(\[\*\].*\n)/, "$2$1"));
  assert.deepEqual(
    moved.features.filter((f) => f.on).map((f) => f.id),
    ["b", "a"],
  );
});

test("an update's points, an expansion's note, a section of one text", () => {
  const u = edit(model(), "updates", (t) => t.replace("[*]Lids\n", "[*]Lids click\n[*]Wider\n"));
  assert.deepEqual(u.updates[0].items, ["Lids click", "Wider"]);
  const e = edit(model(), "expansions", (t) => t.replace("Festival[/b]", "Festival[/b] – in the tray"));
  assert.equal(e.expansionNotes.Festival, "in the tray");
  const n = edit(model(), "next", (t) => t.replace("A box", "A box\nand a [b]lid[/b]"));
  assert.equal(n.inputs.next, "A box\nand a **lid**");
  for (const m of [u, e, n]) assert.ok(!Object.keys(m.sections || {}).length);
});

test("the template's words changed: the model's own text, on this site only; as it was again, it's the template's", () => {
  const m = edit(model(), "supports", (t) => t.replace("Playmat", "Big playmat"));
  const own = ownSection(m, "supports");
  assert.match(own.text, /Big playmat/);
  assert.match(own.text, /\{\{filament\}\}/);
  assert.equal(own.variants.forum, sec("supports").variants.forum);
  assert.equal(m.inputs.playmat, undefined);
  const again = edit(m, "supports", (t) => t.replace("Big playmat", "Playmat"));
  assert.ok(!ownSection(again, "supports"));
  // backspaced a letter at a time, then gone: switched off, no text of its own left
  let x = model();
  for (const w of ["Playma", "P", ""])
    x = editSection(
      x,
      sec("supports"),
      textOf(model(), "supports").replace("[b]Playmat[/b]", w && `[b]${w}[/b]`),
      at(),
    );
  assert.ok(!ownSection(x, "supports"));
  assert.equal(x.inputs.playmat, false);
  assert.ok(
    ownSection(
      edit(model(), "closing", () => "Have fun!"),
      "closing",
    ),
  );
});

test("an STL and a 3MF's object of the same part", () => {
  assert.equal(norm("Setup--Cover.stl"), norm("Setup - Cover"));
  assert.notEqual(norm("Tray_1.stl"), norm("Tray 2"));
});
