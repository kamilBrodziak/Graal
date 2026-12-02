import { test } from "node:test";
import assert from "node:assert/strict";
import {
  tr,
  hasTr,
  setTr,
  setTrIn,
  trIn,
  spliceTr,
  localizeModel,
  localizeTemplate,
  needsWords,
} from "../extension/core/lang.js";
import {
  defaultTemplate,
  emptyModel,
  renderDescription,
  renderBBCode,
  renderBlocks,
  titleFor,
  untranslated,
  upgradeModel,
  copyTranslations,
  onlyTranslationsDiffer,
  forumSections,
  plansFor,
  planLine,
  templateTexts,
  newSection,
  freeSectionId,
  hasForumSections,
  addForumSections,
} from "../extension/features/models/template.js";
import { inlineBB, listBB, bbcodeToHtml } from "../extension/core/bbcode.js";

const model = () => {
  const t = defaultTemplate();
  const m = emptyModel("m", t);
  m.game = "Puerto Rico";
  m.customTitle = false;
  Object.assign(m.stats, {
    filament: "663",
    bedX: "194",
    bedY: "155",
    parts: "13",
    plates: "8",
    printSettings: "12% gyroid",
  });
  m.features = [{ id: "f1", title: "Setup holder", text: "ships and buildings", on: true }];
  m.published = {
    printables: { url: "https://www.printables.com/model/1-x" },
    makerworld: { url: "https://makerworld.com/en/models/2-x" },
  };
  return { t, m };
};

test("tr / setTr: translations next to the field, empty text falls back to English", () => {
  const o = { text: "Hello" };
  assert.equal(tr(o, "text", "pl"), "Hello");
  assert.equal(hasTr(o, "text", "pl"), false);
  setTr(o, "text", "pl", "Cześć");
  assert.equal(tr(o, "text", "pl"), "Cześć");
  assert.equal(tr(o, "text", "en"), "Hello");
  setTr(o, "text", "pl", "");
  assert.deepEqual(o, { text: "Hello" });
  setTrIn(o, "custom", 2, "pl", "trzeci");
  assert.deepEqual(o.i18n.pl.custom, ["", "", "trzeci"]);
  spliceTr(o, "custom", 0, 1);
  assert.deepEqual(o.i18n.pl.custom, ["", "trzeci"]);
  setTrIn(o, "notes", "Exp", "pl", "opis");
  assert.equal(trIn(o, "notes", "Exp", "pl"), "opis");
});

test("needsWords ignores variables, markdown and links", () => {
  assert.equal(needsWords("**{{title}}** – {{text}}"), false);
  assert.equal(needsWords("[{{site}}]({{url}})"), false);
  assert.equal(needsWords("About {{filament}} g"), true);
});

test("Polish rendering: template and model translations, English fallback", () => {
  const { t, m } = model();
  const supports = t.sections.find((s) => s.id === "supports");
  setTr(supports, "heading", "pl", "Wspiera");
  setTr(
    supports.items.find((i) => i.id === "vertical"),
    "text",
    "pl",
    "**Pionowe przechowywanie**",
  );
  setTr(m.features[0], "title", "pl", "Pojemnik na setup");
  const html = renderDescription(m, t, { files: [] }, { lang: "pl", site: "printables" });
  assert.match(html, /<h3>Wspiera<\/h3>/);
  assert.match(html, /Pionowe przechowywanie/);
  assert.match(html, /Pojemnik na setup/);
  assert.match(html, /ships and buildings/); // not translated: English
  // English untouched
  assert.match(renderDescription(m, t, { files: [] }), /Vertical storage/);
});

test("sites: forum-only sections stay off Printables, intro stays off the forum", () => {
  const { t, m } = model();
  const pr = renderDescription(m, t, { files: [] }, { site: "printables" });
  assert.doesNotMatch(pr, /just published/);
  assert.match(pr, /insert philosophy/);
  const bb = renderBBCode(m, t, { files: [] });
  assert.match(bb, /just published an insert for \[b\]Puerto Rico\[\/b\]/);
  assert.doesNotMatch(bb, /insert philosophy/);
  assert.match(
    bb,
    /\[url=https:\/\/makerworld\.com\/en\/models\/2-x\]makerworld\[\/url\]\n\[url=https:\/\/www\.printables\.com\/model\/1-x\]printables\[\/url\]/,
  );
});

test("BBCode: headings, lists with sub-points, spoilered plans without the posted game", () => {
  const { t, m } = model();
  m.expansions = { "Expansion I": true };
  m.expansionNotes = { "Expansion I": "own box" };
  const plans = [
    { id: "p1", kind: "update", game: "Nemesis", text: "a big update" },
    { id: "p2", kind: "new", game: "Tinctura", text: "soon", i18n: { pl: { text: "niedługo" } } },
    { id: "p3", kind: "new", game: "Puerto Rico", text: "this one" },
    { id: "p4", kind: "new", game: "Done game", text: "x", done: true },
  ];
  const bb = renderBBCode(m, t, { files: [], expansions: ["Expansion I"], plans, gameNames: {} }, { lang: "pl" });
  assert.match(bb, /\[b\]Supports\[\/b\]\n\[list\]/);
  assert.match(bb, /\[\*\]\[b\]Expansions\[\/b\]\n\[list\]\n\[\*\]\[b\]Expansion I\[\/b\] – own box\n\[\/list\]/);
  assert.match(
    bb,
    /\[b\]Przyszłe aktualizacje:\[\/b\]\n\[spoiler\]\n\[list\]\n\[\*\]\[b\]Nemesis\[\/b\] – a big update\n\[\/list\]\n\[\/spoiler\]/,
  );
  assert.match(bb, /\[b\]Plany:\[\/b\]\n\[spoiler\]\n\[list\]\n\[\*\]\[b\]Tinctura\[\/b\] – niedługo\n\[\/list\]/);
  assert.doesNotMatch(bb, /this one|Done game/);
  assert.doesNotMatch(bb, /\[hr\]/);
});

test("titles per site and language", () => {
  const { t, m } = model();
  const ctx = { files: [], gameNames: { "Puerto Rico": "Puerto Rico PL" } };
  assert.equal(titleFor(m, t, ctx, { site: "printables" }), "Puerto Rico Insert / Organizer");
  assert.equal(titleFor(m, t, ctx, { site: "forum", lang: "pl" }), "Inserty - Puerto Rico PL");
  assert.equal(titleFor(m, t, ctx, { site: "forum", lang: "en" }), "Inserts - Puerto Rico");
  // a template from before the forum (no forumTitlePattern) still gets the Polish default
  delete t.forumTitlePattern;
  delete t.i18n;
  assert.equal(titleFor(m, t, ctx, { site: "forum", lang: "pl" }), "Inserty - Puerto Rico PL");
  m.customTitle = true;
  m.title = "Own title";
  setTr(m, "title", "pl", "Własny tytuł");
  assert.equal(titleFor(m, t, ctx, { site: "printables", lang: "pl" }), "Własny tytuł");
});

test("untranslated lists what would go out in English, with editor keys", () => {
  const { t, m } = model();
  const ctx = { files: [], plans: [{ id: "p1", kind: "new", game: "Tinctura", text: "soon" }] };
  const keys = () => untranslated(m, t, ctx, { lang: "pl", site: "forum" }).map((x) => x.key);
  let k = keys();
  assert.ok(k.includes("heading:supports"));
  assert.ok(k.includes("item:supports:vertical"));
  assert.ok(k.includes("feat:f1:title"));
  assert.ok(k.includes("plan:p1"));
  assert.ok(k.includes("tvar:sleeves"));
  assert.ok(!k.includes("sec:forumIntro:text"), "default template has the Polish intro");
  assert.ok(!k.some((x) => x.startsWith("format:")), "formats without words need no translation");
  assert.ok(!k.includes("heading:intro"), "sections not on the forum are not checked");
  // a model override in English needs a model translation
  m.sections.supports = { overrides: { vertical: "**Vertical** my way" } };
  k = untranslated(m, t, ctx, { lang: "pl", site: "forum" });
  assert.equal(k.find((x) => x.key === "item:supports:vertical").scope, "model");
  setTrIn(m.sections.supports, "overrides", "vertical", "pl", "**Pionowo**");
  assert.ok(!keys().includes("item:supports:vertical"));
  assert.deepEqual(untranslated(m, t, ctx, { lang: "en", site: "forum" }), []);
});

test("upgradeModel moves a dropped item's translated override to the same custom position", () => {
  const { t, m } = model();
  m.sections.notes = { overrides: { lid: "No lid lift here" }, i18n: { pl: { overrides: { lid: "Bez lid liftu" } } } };
  const t2 = structuredClone(t);
  t2.version = 2;
  const notes = t2.sections.find((s) => s.id === "notes");
  notes.items = notes.items.filter((i) => i.id !== "lid");
  const up = upgradeModel(m, t2, t, { files: [] });
  assert.deepEqual(up.sections.notes.custom, ["No lid lift here"]);
  assert.deepEqual(up.sections.notes.i18n.pl.custom, ["Bez lid liftu"]);
  assert.equal(up.sections.notes.i18n.pl.overrides, undefined);
  assert.match(renderDescription(up, t2, { files: [] }, { lang: "pl" }), /Bez lid liftu/);
});

test("copyTranslations fills older versions where the English text is the same", () => {
  const t1 = defaultTemplate();
  const t2 = structuredClone(t1);
  t2.version = 2;
  const it2 = t2.sections.find((s) => s.id === "supports").items.find((i) => i.id === "vertical");
  setTr(it2, "text", "pl", "Pionowo");
  t2.sections.find((s) => s.id === "notes").items[0].text = "changed in v2";
  setTr(t2.sections.find((s) => s.id === "notes").items[0], "text", "pl", "zmienione");
  assert.ok(
    onlyTranslationsDiffer(
      t1,
      (() => {
        const x = structuredClone(t1);
        setTr(x, "titlePattern", "pl", "x");
        return x;
      })(),
    ),
  );
  assert.ok(!onlyTranslationsDiffer(t1, t2));
  assert.equal(copyTranslations(t2, t1), true);
  assert.equal(
    t1.sections.find((s) => s.id === "supports").items.find((i) => i.id === "vertical").i18n.pl.text,
    "Pionowo",
  );
  assert.equal(
    t1.sections.find((s) => s.id === "notes").items[0].i18n,
    undefined,
    "different English text: not copied",
  );
});

test("bbcode helpers and preview", () => {
  assert.equal(inlineBB("**a** and *b* [x](https://e.com)"), "[b]a[/b] and [i]b[/i] [url=https://e.com]x[/url]");
  assert.equal(listBB(["one", "two\n- sub"]), "[list]\n[*]one\n[*]two\n[list]\n[*]sub\n[/list]\n[/list]");
  const html = bbcodeToHtml("[b]x[/b]\n[spoiler]\n[list]\n[*]a\n[*]b\n[/list]\n[/spoiler]\n<script>");
  assert.match(
    html,
    /<strong>x<\/strong><br><details class="spoiler"><summary>Spoiler<\/summary><ul><li>a<\/li><li>b<\/li><\/ul><\/details>&lt;script&gt;/,
  );
});

test("forumSections ids don't clash with the default template's", () => {
  const ids = defaultTemplate().sections.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok([...forumSections().top, ...forumSections().bottom].every((s) => ids.includes(s.id)));
  assert.equal(plansFor({ filter: "new" }, { game: "A" }, [{ kind: "new", game: "a!" }]).length, 0);
  assert.equal(localizeTemplate(defaultTemplate(), "pl").sections.find((s) => s.id === "plansNew").heading, "Plany:");
  assert.equal(localizeModel({ game: "X", sections: {} }, "pl", { X: "Iks" }).game, "Iks");
  assert.ok(renderBlocks(model().m, model().t, { files: [] }, { site: "forum" }).length > 3);
});

test("print settings (a number field) can be translated, and its translation never leaks into the variables", () => {
  const { t, m } = model();
  setTr(m.stats, "printSettings", "pl", "infill 12% gyroid");
  assert.match(
    renderDescription(m, t, { files: [] }, { lang: "pl" }),
    /Moje ustawienia|My settings: infill 12% gyroid/,
  );
  assert.match(renderDescription(m, t, { files: [] }), /My settings: 12% gyroid\./);
  const keys = untranslated(m, t, { files: [] }, { lang: "pl", site: "printables" }).map((x) => x.key);
  assert.ok(!keys.includes("var:printSettings"));
  delete m.stats.i18n;
  assert.ok(
    untranslated(m, t, { files: [] }, { lang: "pl", site: "printables" }).some((x) => x.key === "var:printSettings"),
  );
});

test("languages come from Settings: English always first, bad or duplicate codes ignored", async () => {
  const { setLanguages, LANGS, langLabel } = await import("../extension/core/lang.js");
  setLanguages([
    { id: "pl", label: "Polski" },
    { id: "de" },
    { id: "en", label: "x" },
    { id: "pl" },
    { id: "Not a code" },
  ]);
  assert.deepEqual(
    LANGS.map((l) => l.id),
    ["en", "pl", "de"],
  );
  assert.equal(langLabel("de"), "Deutsch");
  assert.equal(LANGS[2].short, "DE");
  setLanguages([]);
  assert.deepEqual(
    LANGS.map((l) => l.id),
    ["en"],
  );
  setLanguages(); // back to the default (Polish) for the other tests
  assert.deepEqual(
    LANGS.map((l) => l.id),
    ["en", "pl"],
  );
});

test("expansions and upgrades render with their name in the language (ctx.itemNames)", () => {
  const t = defaultTemplate();
  const m = emptyModel("m", t);
  m.game = "X";
  m.expansions = { "Expansion I": true };
  m.upgrades = { "Metal coins": true };
  const ctx = { files: [], itemNames: { "Expansion I": "Dodatek I", "Metal coins": "Metalowe monety" } };
  const pl = renderBBCode(m, t, ctx, { lang: "pl" });
  assert.match(pl, /\[b\]Dodatek I\[\/b\]/);
  assert.match(pl, /\[b\]Metalowe monety\[\/b\]/);
  // English keeps the English names (the caller passes no map for English)
  assert.match(renderDescription(m, t, { files: [] }, { site: "printables" }), /Metal coins/);
});

test("templateTexts lists what's worth translating, by group, with the editors' keys", () => {
  const t = defaultTemplate();
  const groups = templateTexts(t);
  const keys = groups.flatMap((g) => g.rows.map((r) => r.key));
  assert.equal(groups[0].id, "@titles");
  assert.ok(keys.includes("pattern") && keys.includes("forumPattern"));
  assert.ok(keys.includes("heading:requirements"));
  assert.ok(keys.includes("item:instructions:joints"));
  // no words once variables and links are out: nothing to translate
  assert.ok(!keys.includes("format:links"));
  assert.ok(!groups.some((g) => g.rows.some((r) => r.obj[r.field] === "" || r.obj[r.field] === undefined)));
  // a row points at the object holding the English, so a translation is written next to it
  const row = groups.flatMap((g) => g.rows).find((r) => r.key === "heading:requirements");
  setTr(row.obj, row.field, "pl", "Wymagania");
  assert.equal(t.sections.find((s) => s.id === "requirements").i18n.pl.heading, "Wymagania");
});

test("new sections by kind; forum sections added once, with the forum title", () => {
  const t = defaultTemplate();
  assert.equal(newSection("links", "x").sites[0], "forum");
  assert.deepEqual(newSection("list", "x").items, [{ id: "@custom" }]);
  const id = freeSectionId(t);
  assert.ok(!t.sections.some((s) => s.id === id));
  t.sections = t.sections.filter((s) => !s.sites || s.sites.join() !== "forum");
  delete t.forumTitlePattern;
  assert.equal(hasForumSections(t), false);
  addForumSections(t);
  addForumSections(t);
  assert.equal(hasForumSections(t), true);
  assert.equal(t.sections.filter((s) => s.id === "links").length, 1);
  assert.ok(t.forumTitlePattern && t.i18n.pl.forumTitlePattern);
});

test("a plan's forum line lists its expansions (or ALL IN) and upgrades, and a plan kept out of posts isn't listed", () => {
  const sec = { itemFormat: "**{{game}}** – {{text}}" };
  const p = {
    kind: "new",
    game: "Everdell",
    text: "trays",
    expansions: { Pearlbrook: true, Spirecrest: true, Mistwood: false },
  };
  assert.equal(planLine(p, sec), "**Everdell + Pearlbrook, Spirecrest** – trays");
  assert.equal(
    planLine({ ...p, allIn: true, upgrades: { "Metal coins": true } }, sec),
    "**Everdell (ALL IN) · Metal coins** – trays",
  );
  // a format that places {{expansions}} itself keeps them out of the bold name
  assert.equal(
    planLine(p, { itemFormat: "**{{game}}**{{expansions}} – {{text}}" }),
    "**Everdell** + Pearlbrook, Spirecrest – trays",
  );
  assert.equal(
    planLine({ game: "Root", text: "x", i18n: { pl: { text: "y" } } }, sec, {
      lang: "pl",
      gameNames: { Root: "Korzenie" },
    }),
    "**Korzenie** – y",
  );
  assert.equal(plansFor({ filter: "new" }, {}, [p, { ...p, post: false }, { ...p, done: true }]).length, 1);
});
