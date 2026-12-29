// Tips (features/models/tips.js): a model's code and the link its listings give, and links to a variable in templates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newTipCode, namesTips, tipLink } from "../extension/features/models/tips.js";
import { catalog, modelScope } from "../extension/features/models/sections/scope.js";
import { parse, varsIn } from "../extension/features/templates/engine/syntax.js";
import { fill } from "../extension/features/templates/engine/fill.js";
import { toBBCode, toHtml } from "../extension/features/templates/engine/output.js";
import { templateHtml, readBack } from "../extension/features/templates/engine/editor-html.js";
import { fromDom } from "../extension/features/forum-editor/from-dom.js";
import { dom } from "./helpers/tiny-dom.js";

const PAYPAL = "https://www.paypal.com/donate/?hosted_button_id=EXAMPLE";
const model = { id: "m", title: "Example Insert All-in", game: "Example Game", tipCode: "k3f9ab" };
const nameIn = (link) => new URL(link).searchParams.get("item_name");

test("a code has 6 letters and digits and is nobody else's", () => {
  const taken = new Set();
  for (let i = 0; i < 500; i++) {
    const code = newTipCode(taken);
    assert.match(code, /^[2-9a-z]{6}$/);
    assert.equal(taken.has(code), false);
    taken.add(code);
  }
});

test("a PayPal link says the model, the site and the code", () => {
  const link = tipLink(PAYPAL, model, "printables");
  assert.equal(nameIn(link), "Example Game insert (Printables, k3f9ab)");
  assert.equal(new URL(link).searchParams.get("hosted_button_id"), "EXAMPLE");
  // nothing in it ends a BBCode or markdown link early
  assert.doesNotMatch(link, /[\s()[\]+]/);
  assert.equal(nameIn(tipLink(PAYPAL, model, "makerworld")), "Example Game insert (MakerWorld, k3f9ab)");
  assert.equal(nameIn(tipLink(PAYPAL, { ...model, game: "" }, "forum")), "Example Insert All-in (Forum, k3f9ab)");
  assert.equal(nameIn(tipLink(PAYPAL, { ...model, game: "A & B + C" }, "forum")), "A & B + C insert (Forum, k3f9ab)");
  // a long name is cut, never the code
  const long = nameIn(tipLink(PAYPAL, { ...model, game: "x".repeat(300) }, "printables"));
  assert.equal(long.length, 127);
  assert.match(long, /\(Printables, k3f9ab\)$/);
});

test("another site's link goes as it is; no link or a wrong one: nothing", () => {
  assert.equal(tipLink("https://tips.example.com/me", model, "forum"), "https://tips.example.com/me");
  assert.equal(namesTips("https://notpaypal.com/donate"), false);
  assert.equal(namesTips("https://www.paypal.com/paypalme/me"), false);
  for (const x of ["", undefined, "not a link", "javascript:alert(1)"]) assert.equal(tipLink(x, model, "forum"), "");
});

test("the template's Tip link: behind words, for each site; the words alone without one", () => {
  const text = "Support me: [url={{tipLink}}]PayPal[/url]";
  const out = (tipUrl) => fill(parse(text), modelScope(model, {}, { tipUrl }, { site: "forum", lang: "en" }));
  assert.equal(toBBCode(out(PAYPAL)), `Support me: [url=${tipLink(PAYPAL, model, "forum")}]PayPal[/url]`);
  assert.match(toHtml(out(PAYPAL)), /item_name=Example%20Game%20insert%20%28Forum%2C%20k3f9ab%29" target/);
  assert.equal(toBBCode(out("")), "Support me: PayPal");
  assert.deepEqual(varsIn(parse(text)), ["tipLink"]);
});

test("the editor keeps a link to a variable, and offers the ones that are links", () => {
  const words = {
    name: (x) => x,
    field: (l, f) => f,
    item: "{list} {field}",
    groups: { model: "", inputs: "", item: "" },
  };
  const cat = { ...catalog({}, words), words: {} };
  const text = "[url={{tipLink}}]PayPal[/url]";
  assert.equal(readBack(fromDom(dom(templateHtml(text, cat)))), text);
  // as the browser makes one
  assert.equal(readBack(fromDom(dom('<a href="{{tipLink}}">PayPal</a>'))), text);
  assert.equal(readBack(fromDom(dom('<a href="javascript:x">PayPal</a>'))), "PayPal");
  assert.deepEqual(
    cat.links().map((c) => c.path),
    ["printablesUrl", "makerworldUrl", "tipLink"],
  );
});
