import { test } from "node:test";
import assert from "node:assert/strict";
import { slashQuery, matching } from "../extension/features/forum-editor/slash.js";

test('"/" asks for the list at a line\'s start or after a space, not inside your text', () => {
  assert.equal(slashQuery("/"), "");
  assert.equal(slashQuery("/sp"), "sp");
  assert.equal(slashQuery("Look: /img"), "img");
  assert.equal(slashQuery("something / "), null, "a space closes it");
  for (const x of [
    "something/else",
    "something/",
    "something / else",
    "https://",
    "https://example.com/a",
    "1/2",
    "//",
    "",
  ])
    assert.equal(slashQuery(x), null, x);
});

test("commands by the start of any of their words, accents aside; the ones named by it first", () => {
  const all = [
    { name: "Wgraj obrazki", words: "Wgraj obrazki plik upload" },
    { name: "Obrazek", words: "Obrazek zdjęcie img" },
    { name: "Podkreślenie", words: "Podkreślenie u" },
    { name: "[user]", words: "user" },
  ];
  const names = (q) => matching(all, q).map((c) => c.name);
  assert.deepEqual(
    names(""),
    all.map((c) => c.name),
  );
  assert.deepEqual(names("obr"), ["Obrazek", "Wgraj obrazki"]);
  assert.deepEqual(names("zdjecie"), ["Obrazek"]);
  assert.deepEqual(names("PODKRES"), ["Podkreślenie"]);
  assert.deepEqual(names("us"), ["[user]"]);
  assert.deepEqual(names("etc"), []);
});
