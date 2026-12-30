import { test } from "node:test";
import assert from "node:assert/strict";
import { titleOf, nameFromUrl } from "../extension/core/page-title.js";
import { linkAddress } from "../extension/core/ui/rich-links.js";

const page = (title, metas = "") => `<html><head>${metas}<title>${title}</title></head><body></body></html>`;

test("a page's title without the site's name", () => {
  const t = (title, url = "https://www.example.com/x", metas) => titleOf(page(title, metas), url);
  assert.equal(t("Test Game (board game) - Example"), "Test Game (board game)");
  assert.equal(t("Example.com | Test Game"), "Test Game");
  assert.equal(t("Test Game – the insert"), "Test Game – the insert", "other parts stay");
  assert.equal(t("Test &amp; Game &#8211; &quot;Two&quot;"), 'Test & Game – "Two"');
  const metas = `<meta content='Test Game' property="og:title"><meta property="og:site_name" content="The Shop">`;
  assert.equal(t("Buy now! | The Shop", undefined, metas), "Test Game", "og:title first");
  assert.equal(t("Test Game | The Shop", undefined, `<meta property="og:site_name" content="The Shop">`), "Test Game");
  assert.equal(t("Example"), "Example", "a front page is named by its site");
});

test("a long title is cut at a word", () => {
  const name = titleOf(page("word ".repeat(40)), "https://example.com");
  assert.ok(name.length <= 81 && name.endsWith("word…"), name);
});

test("a bot check or an error isn't the page's title", () => {
  for (const x of ["Just a moment...", "Attention Required! | Cloudflare", "Access denied", "404 Not Found", ""])
    assert.equal(titleOf(page(x), "https://example.com/a"), "", x);
});

test("a name from the address", () => {
  assert.equal(nameFromUrl("https://example.com/boardgame/224517/brass-birmingham"), "Brass Birmingham");
  assert.equal(nameFromUrl("https://example.com/model/123456-lords-of-the-lake?lang=en"), "Lords of the Lake");
  assert.equal(nameFromUrl("https://www.sklep.pl/gry/gra-planszowa-testowa.html"), "Gra planszowa testowa");
  assert.equal(nameFromUrl("https://example.com/gra/%C5%BC%C3%B3%C5%82ta-gra"), "Żółta Gra");
  assert.equal(nameFromUrl("https://example.com/boardgame/68448/7-wonders"), "7 Wonders", "a number in the name stays");
  // nothing in it says what it is: the site
  assert.equal(nameFromUrl("https://www.example.com/viewtopic.php?t=123"), "example.com");
  assert.equal(nameFromUrl("https://example.com/p/a1b2c3d4e5f6"), "example.com");
  assert.equal(nameFromUrl("https://example.com"), "example.com");
});

test("a link's address: http(s) or a template's variable, its brackets safe in BBCode", () => {
  assert.equal(linkAddress(" https://example.com/a[1] "), "https://example.com/a%5B1%5D");
  assert.equal(linkAddress("{{tipLink}}"), "{{tipLink}}");
  assert.equal(linkAddress("javascript:alert(1)"), "");
  // typed without https://: added
  assert.equal(linkAddress("test.com"), "https://test.com");
  assert.equal(linkAddress("www.test.com/a?b=1#c"), "https://www.test.com/a?b=1#c");
  assert.equal(linkAddress("//test.com:8080/a"), "https://test.com:8080/a");
  assert.equal(linkAddress("żółw.pl"), "https://żółw.pl");
  assert.equal(linkAddress("http://test.com"), "http://test.com", "http stays http");
  for (const x of ["seller123@example.com", "two words.com", "test", "", "mailto:seller123@example.com", "3.5"])
    assert.equal(linkAddress(x), "", x);
});
