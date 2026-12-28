// The template engine (extension/features/templates/engine): a template's text <-> its tree, filling it with data
// (variables, repeats, conditions, the tidy-up rules) and writing it as BBCode, HTML and plain text.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parse,
  serialize,
  eachArgs,
  eachArg,
  ifArgs,
  ifArg,
  itemName,
  varsIn,
} from "../extension/features/templates/engine/syntax.js";
import { fill, holds } from "../extension/features/templates/engine/fill.js";
import { toBBCode, toHtml, toText } from "../extension/features/templates/engine/output.js";
import { templateHtml, readBack } from "../extension/features/templates/engine/editor-html.js";
import { fromDom } from "../extension/features/forum-editor/from-dom.js";
import { dom } from "./helpers/tiny-dom.js";

const DATA = {
  game: "Example Game",
  filament: 120,
  empty: "",
  sleeves: true,
  magnets: false,
  site: "forum",
  features: [
    { title: "Card trays", text: "one per player" },
    { title: "Token box", text: "" },
  ],
  lines: ["First", "Second"],
  none: [],
};
const render = (text, data = DATA) => fill(parse(text), data);
const bb = (text, data) => toBBCode(render(text, data));

test("a template's text comes back the same from its tree", () => {
  for (const t of [
    "Hi **x** {{game}} and {{game.plays|plays}}",
    "[h]Title[/h]\n[list]\n[*]A {{x}}\n[*]B\n[/list]",
    "[if=sleeves]Yes[else]No[/if]",
    '[each=features as=feature sep=", "]{{feature.title}}[/each]',
    "[if=!a][if=b>2]x[/if][/if]",
  ])
    assert.equal(serialize(parse(t)), t);
});

test("variables are nodes; an [if]'s otherwise part is its own", () => {
  const [v] = parse("{{feature.title|upper}}");
  assert.deepEqual(v, { t: "var", path: "feature.title", fmt: "upper" });
  const [n] = parse("[if=x]a[else]b[/if]");
  assert.equal(n.t === "tag" && n.else?.[0].t === "text" && n.else[0].v, "b");
  // as the editor's DOM reads back
  const [m] = parse("[if=x][then]\na\n[/then]\n[else]b[/else][/if]");
  assert.equal(serialize([m]), "[if=x]a[else]b[/if]");
  assert.deepEqual(varsIn(parse("[each=features as=f]{{f.title}}[/each][if=!sleeves]{{game}}[/if]")), [
    "features",
    "f.title",
    "sleeves",
    "game",
  ]);
});

test("the logic tags' settings", () => {
  assert.deepEqual(eachArgs('=features as=feature sep=", "'), { list: "features", as: "feature", sep: ", " });
  assert.deepEqual(eachArgs("=updates"), { list: "updates", as: "update", sep: null });
  assert.equal(eachArg({ list: "games", as: "game", sep: null }), "=games as=game");
  assert.equal(itemName("categories"), "category");
  assert.equal(itemName("update.items"), "item");
  assert.deepEqual(ifArgs("=!sleeves"), { path: "sleeves", op: "not", value: "" });
  assert.deepEqual(ifArgs("=plays>3"), { path: "plays", op: "gt", value: "3" });
  assert.deepEqual(ifArgs("=site=forum"), { path: "site", op: "is", value: "forum" });
  assert.equal(ifArg({ path: "a", op: "gt", value: "x" }), "=a>0");
  assert.equal(holds(ifArgs("=site=Forum"), DATA), true);
  assert.equal(holds(ifArgs("=empty"), DATA), false);
  assert.equal(holds(ifArgs("=none"), DATA), false);
});

test("variables, conditions and repeats fill in", () => {
  assert.equal(bb("Insert for [b]{{game}}[/b]"), "Insert for [b]Example Game[/b]");
  assert.equal(bb("[if=sleeves]Sleeves[else]None[/if] [if=magnets]M[else]no magnets[/if]"), "Sleeves no magnets");
  assert.equal(bb('[each=lines as=line sep=", "]{{line}}[/each]'), "First, Second");
  assert.equal(
    bb(
      "[each=features as=feature][list][*][b]{{feature.title}}[/b][if=feature.text] – {{feature.text}}[/if][/list][/each]",
    ),
    "[list]\n[*][b]Card trays[/b] – one per player\n[*][b]Token box[/b]\n[/list]",
  );
  // a value's markdown becomes formatting
  assert.equal(
    bb("{{x}}", { x: "**bold** and [a link](https://example.com)" }),
    "[b]bold[/b] and [url=https://example.com]a link[/url]",
  );
});

test("the tidy-up rules: empty items, lists side by side, a line that shows nothing", () => {
  assert.equal(
    bb("[list]\n[*]About {{filament}} g\n[*]Note: {{empty}}\n[*][if=magnets]Magnets[/if]\n[/list]"),
    "[list]\n[*]About 120 g\n[/list]",
  );
  assert.equal(bb("[list]\n[*]A\n[/list]\n[list]\n[*]B\n[/list]"), "[list]\n[*]A\n[*]B\n[/list]");
  assert.equal(bb("Line one\n[if=magnets]\nMagnets\n[/if]\nLine two"), "Line one\nLine two");
  assert.equal(bb("Line one\n[each=lines as=line]\n{{line}}\n[/each]\nEnd"), "Line one\nFirst\nSecond\nEnd");
  assert.equal(bb("[list]\n[*]{{none}}\n[/list]"), "");
  assert.equal(bb("[h]{{empty}}[/h]Text"), "Text");
});

test("BBCode, HTML and plain text", () => {
  const nodes = render(
    "[h]What's included[/h]\nHi {{game}}\n\nSecond [url=https://example.com]link[/url]\n[list]\n[*]A\n[*]B\n[/list]",
  );
  assert.equal(
    toBBCode(nodes),
    "[b]What's included[/b]\nHi Example Game\n\nSecond [url=https://example.com]link[/url]\n[list]\n[*]A\n[*]B\n[/list]",
  );
  assert.equal(toBBCode(nodes, { heading: "big" }).split("\n")[0], "[size=150][b]What's included[/b][/size]");
  assert.equal(
    toHtml(nodes),
    '<h3>What\'s included</h3><p>Hi Example Game</p><p>Second <a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow">link</a></p><ul><li><p>A</p></li><li><p>B</p></li></ul>',
  );
  assert.equal(toText(nodes), "What's included\nHi Example Game\n\nSecond link (https://example.com)\n• A\n• B");
  // a spoiler is the forum's; the sites show its content
  assert.equal(toHtml(render("[spoiler]Inside[/spoiler]")), "<p>Inside</p>");
});

const CAT = {
  label: (path) => path.toUpperCase(),
  vars: () => [{ path: "sleeves", label: "Sleeves" }],
  lists: () => [{ path: "features", label: "Features" }],
  words: { repeat: "Repeat for each", onlyIf: "Only if", otherwise: "Otherwise" },
};
const viaEditor = (text) => readBack(fromDom(dom(templateHtml(text, CAT))));

test("the editor shows variables as pills and boxes with their settings; what you edit reads back the same", () => {
  const html = templateHtml("Hi {{game}}! [if=sleeves]Yes[else]No[/if]", CAT);
  assert.match(html, /<span class="tvar" contenteditable="false" data-raw="\{\{game\}\}">GAME<\/span>/);
  assert.match(
    html,
    /<span class="tbox if inline" data-bb="if" data-arg="=sleeves"><span class="thead" contenteditable="false" data-ui="">/,
  );
  // the words you see never show {{…}}
  assert.doesNotMatch(html.replace(/<[^>]*>/g, ""), /\{\{/);
  for (const t of [
    "Hi {{game}}! [if=sleeves]Yes[else]No[/if] end",
    "[h]Title[/h]\nText {{a.b|plays}}\n\nMore",
    "[h]What's included[/h]\n[each=features as=feature][list]\n[*][b]{{feature.title}}[/b][if=feature.text] – {{feature.text}}[/if]\n[/list][/each]",
    "[list]\n[*][if=x]🧵 [b]Filament:[/b] about {{filament}} g[/if]\n[*]Plain\n[/list]",
    "Line one\n[if=magnets]Magnets\n[list]\n[*]A\n[/list][else]None[/if]\nLine two",
    '[each=lines as=line sep=", "]{{line}}[/each]',
    "[spoiler]Inside {{x}}[/spoiler]",
  ])
    assert.equal(viaEditor(t), t);
  // a whole list line that's a condition looks like a block (an inline element: no line breaks read around it)
  assert.match(templateHtml("[list]\n[*][if=x]A {{y}}[/if]\n[/list]", CAT), /<li><span class="tbox if block"/);
  // a condition's part the browser copied out of its condition: its content
  assert.equal(
    readBack(fromDom(dom('<ul><li><span data-bb="else" data-arg="">Made for</span></li></ul>'))),
    "[list]\n[*]Made for\n[/list]",
  );
});

test("what the editor reads back fills the same as the template it showed", () => {
  const data = {
    ...DATA,
    updates: [
      { date: "01.11.2026", version: "2", items: ["A\n- sub"] },
      { date: "02.11.2026", version: "", text: "Text" },
    ],
  };
  for (const t of [
    "[each=updates as=update]\n[if=update.version][h]Update {{update.date}} – version {{update.version}}[/h][else][h]Update {{update.date}}[/h][/if]\n[if=update.items][each=update.items as=item][list][*]{{item}}[/list][/each][else]{{update.text}}[/if]\n[/each]",
    "[h]Supports[/h]\n[list]\n[*][if=sleeves][b]Sleeves[/b][/if]\n[/list]\n[each=features as=feature][list][*]{{feature.title}}[/list][/each]\n[list]\n[*][if=magnets]M[/if]\n[/list]",
    "Line one\n[if=magnets]\nMagnets\n[/if]\nLine two",
  ])
    assert.equal(bb(viaEditor(t), data), bb(t, data));
});

test("moving to section templates: every model reads as before, on every site, whatever its template version", async () => {
  const { defaultTemplate, addForumSections, emptyModel, renderDescription, renderBBCode } = await import(
    "../extension/features/models/template.js"
  );
  const { toSections, needsSections } = await import("../extension/features/models/sections/migrate.js");
  const { nextHtml, nextBBCode, ownSection, templateChanged } = await import(
    "../extension/features/models/sections/render.js"
  );
  const v1 = defaultTemplate();
  addForumSections(v1);
  // version 2: a list's line says something else, and a section is gone
  const v2 = structuredClone(v1);
  v2.version = 2;
  const notes = v2.sections.find((s) => s.kind === "list" && s.items?.some((it) => !it.id.startsWith("@")));
  const line = notes.items.find((it) => !it.id.startsWith("@"));
  line.text = "New wording of this line";
  delete line.i18n;
  const gone = v2.sections.find((s) => s.kind === "text" && s.id !== "forumIntro" && !s.sites);
  v2.sections = v2.sections.filter((s) => s !== gone);
  const model = (id, version) => {
    const m = emptyModel(id);
    Object.assign(m, {
      game: "Example Game",
      templateVersion: version,
      vars: { sleeves: "fits 100 micron sleeves" },
      stats: { filament: "120", bedX: "200", bedY: "180", parts: "5", plates: "2", printSettings: "15% infill" },
      features: [
        { id: "f1", title: "Card trays", text: "one per player", on: true },
        { id: "f2", title: "Token box", text: "", on: true },
      ],
      expansions: { "Example Expansion": true },
      expansionNotes: { "Example Expansion": "its own holder" },
      updates: [{ version: "1.1", date: "2026-11-01", items: ["Bigger trays\n- for sleeved cards"], on: true }],
      published: { printables: { url: "https://www.printables.com/model/1-example" } },
      sections: { [notes.id]: { custom: ["A note of my own"], items: { [line.id]: true } } },
      i18n: { pl: { vars: { sleeves: "mieści koszulki 100 mikronów" } } },
    });
    return m;
  };
  const before = [model("new-one", 2), model("old-one", 1)];
  const ctx = {
    plans: [
      { id: "p1", kind: "new", game: "Another Game", text: "soon" },
      { id: "p2", kind: "update", game: "Third Game", text: "the expansion", expansions: { "Big Box": true } },
    ],
    gameNames: {},
    itemNames: {},
  };
  const { template, models } = toSections([v1, v2], before, {
    langs: { forum: "pl" },
    words: { ownLines: "{section} – your own lines" },
    ctxOf: () => ctx,
  });
  assert.equal(models.length, 2);
  assert.ok(
    models.every((m) => !needsSections(m)),
    "nothing of the old shape is left",
  );
  assert.ok(
    template.sections.find((s) => s.id === "forumIntro")?.variants?.forum,
    "the forum gets its own (Polish) text",
  );
  assert.ok(
    template.sections.find((s) => s.id === gone.id)?.off,
    "a section only the older version has: off unless a model shows it",
  );
  assert.ok(!template.inputs.some((i) => i.legacy), "the inputs keep nothing of where they were read");
  const [now2, now1] = models;
  assert.equal(now2.inputs.sleeves, "fits 100 micron sleeves");
  assert.equal(now2.i18n.pl.inputs.sleeves, "mieści koszulki 100 mikronów");
  assert.ok(!ownSection(now2, notes.id), "a model on the latest version uses the template's text");
  assert.ok(
    ownSection(now1, notes.id) &&
      templateChanged(
        now1,
        template.sections.find((s) => s.id === notes.id),
      ),
  );
  assert.ok(now1.sections[gone.id]?.show, "the older model still shows the section its version had");
  for (const [site, lang] of [
    ["printables", "en"],
    ["makerworld", "en"],
    ["forum", "pl"],
  ]) {
    const opts = { site, lang };
    const forum = site === "forum";
    before.forEach((m, i) => {
      const old = forum ? renderBBCode(m, [v2, v1][i], ctx, opts) : renderDescription(m, [v2, v1][i], ctx, opts);
      const next = forum ? nextBBCode(models[i], template, ctx, opts) : nextHtml(models[i], template, ctx, opts);
      assert.equal(next, old, `${m.id} on ${site}`);
    });
  }
});

test("the editors' undo: a word is a step, deleting in a row is one, any other change is its own", async () => {
  const { EditHistory, inputKind } = await import("../extension/core/ui/edit-history.js");
  const h = new EditHistory({ pause: 1000 });
  const type = (text, data, now) =>
    h.record(text, text.length, { ...inputKind({ inputType: "insertText", data }), now });
  h.reset("");
  "Hello world".split("").forEach((ch, i) => type("Hello world".slice(0, i + 1), ch, 100 + i * 50));
  h.record("[spoiler]Hello world[/spoiler]", 20, { ...inputKind(null), now: 800 });
  type("[spoiler]Hello world![/spoiler]", "!", 900);
  h.record("[spoiler]Hello world[/spoiler]", 20, { ...inputKind({ inputType: "deleteContentBackward" }), now: 950 });
  assert.equal(h.undo().text, "[spoiler]Hello world![/spoiler]");
  assert.equal(h.undo().text, "[spoiler]Hello world[/spoiler]");
  assert.equal(h.undo().text, "Hello world");
  assert.equal(h.undo().text, "Hello ");
  assert.equal(h.undo().text, "");
  assert.equal(h.undo(), null);
  assert.equal(h.redo().text, "Hello ");
  // a pause, or the caret moving, ends a word's step too
  h.reset("");
  type("ab", "b", 100);
  type("abc", "c", 3000);
  h.close();
  type("abcd", "d", 3100);
  assert.equal(h.undo().text, "abc");
  assert.equal(h.undo().text, "ab");
  // a new change drops what was undone
  h.record("abX", 3, { now: 4000 });
  assert.equal(h.redo(), null);
});
