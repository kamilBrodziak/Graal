// The rich editor for phpBB forums (extension/features/forum-editor): BBCode <-> tree, the editor's HTML and back,
// the preview request (never the action that posts), the request limits, Teach these, the forum profiles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, serialize, unknownTags, openingTags, knownTags } from "../extension/features/forum-editor/tree.js";
import { editorHtml, previewHtml, argValue, youtubeId } from "../extension/features/forum-editor/render.js";
import { spoilerLongQuotes } from "../extension/features/forum-editor/quote-reply.js";
import { fromDom, hexColor } from "../extension/features/forum-editor/from-dom.js";
import { samePieces } from "../extension/features/forum-editor/editor/preview-scroll.js";
import { dom } from "./helpers/tiny-dom.js";
import {
  previewBody,
  postsSomething,
  waitFor,
  noteRequest,
  answerKind,
  tagTestMessage,
  tagTestResult,
  tagLooks,
  mentionChoices,
  emptyLog,
} from "../extension/features/forum-editor/requests.js";
import {
  mergeForums,
  addForum,
  removeForum,
  teachForum,
  activeForums,
  forumMatches,
  looksPhpbb,
} from "../extension/features/forum-editor/profiles.js";

const PAGE = { tags: ["b", "i", "u", "quote", "code", "list", "list=", "img", "url", "size", "s", "spoiler", "user"] };
const known = knownTags({ tags: PAGE.tags.map((t) => t.replace(/=$/, "")) });
const round = (bb) => serialize(parse(bb, { known }));

test("BBCode -> tree -> the same BBCode", () => {
  for (const bb of [
    "plain text, no tags",
    "[b]bold[/b] and [i]italic [u]both[/u][/i]",
    '[quote="Jan Kowalski" post_id=5 time=1 user_id=2]quoted[/quote]\nafter',
    "[list]\n[*]one\n[*]two [b]bold[/b]\n[/list]",
    "[list=1]\n[*]a\n[*]b\n[list]\n[*]nested\n[/list]\n[/list]",
    "[code][b]not a tag[/b] <html>[/code]",
    "[color=#FF0000]red[/color] [size=85]small[/size] [url=https://example.com]link[/url] [url]https://example.com[/url]",
    "[img]https://example.com/a.jpg[/img]",
    "[spoiler]hidden[/spoiler] [user]seller123[/user]",
    "an [unknown=x]tag[/unknown] and [foo]bar[/foo] kept",
    "brackets [1] and [b unclosed and [/i] stray",
    "[smention u=12]seller123[/smention] hi :D",
    "[attachment=0]photo.jpg[/attachment]",
  ])
    assert.equal(round(bb), bb, bb);
});

test("tags the forum doesn't know stay locked pieces; known custom tags are editable", () => {
  const tree = parse("[foo]a[/foo] [user]x[/user] [bar=1]b[/bar] [foo]c[/foo] [smention u=1]n[/smention]", { known });
  assert.deepEqual(
    tree.filter((n) => n.t === "raw").map((n) => n.name),
    ["foo", "bar", "foo", "smention"],
  );
  assert.equal(tree.find((n) => n.t === "tag")?.name, "user");
  assert.deepEqual(unknownTags(tree), ["foo", "bar"]);
  assert.deepEqual(unknownTags(tree, ["bar"]), ["foo"]);
  assert.deepEqual(openingTags(tree, ["bar"]), { bar: "[bar=1]" });
  // taught as working: editable from then on
  const taught = knownTags({ tags: ["b"] }, { foo: true, bar: false });
  assert.ok(taught.has("foo") && !taught.has("bar"));
  // what the page turns off ([img] in a signature) isn't known
  assert.ok(!knownTags({ tags: [], img: false }).has("img"));
});

const smilies = [{ code: ":D", src: "https://forum.example/images/smilies/icon_biggrin.gif", title: "Very Happy" }];
const viaEditor = (bb) => serialize(fromDom(dom(editorHtml(parse(bb, { known }), { smilies }))));

test("the editor's HTML reads back as the same BBCode", () => {
  for (const bb of [
    "[b]bold[/b] [i]it[/i] [u]u[/u] [s]s[/s]",
    "line one\nline two\n\nafter a blank line",
    "[color=#ff0000]red[/color] [size=85]small[/size]",
    "[url=https://example.com/a?b=1&c=2]link[/url] [url]https://example.com[/url]",
    "[img]https://example.com/a.jpg[/img]",
    '[quote="Jan Kowalski"]quoted [b]text[/b][/quote]\nafter',
    "before\n[list]\n[*]one\n[*]two\n[/list]\nafter",
    "[list=1]\n[*]a\n[*]b\n[/list]",
    "[code]x < y && [b]raw[/b][/code]",
    "[spoiler]hidden[/spoiler]\n[user]seller123[/user]",
    "an [unknown=x]locked[/unknown] piece and :D a smiley",
    "[smention u=12]seller123[/smention] hello",
  ])
    assert.equal(viaEditor(bb), bb, bb);
});

test("what the browser makes while you type is read as BBCode", () => {
  const read = (html) => serialize(fromDom(dom(html)));
  assert.equal(
    read("<b>bold</b> <strong>also</strong> <em>it</em> <strike>gone</strike>"),
    "[b]bold[/b] [b]also[/b] [i]it[/i] [s]gone[/s]",
  );
  assert.equal(read("first<div>second</div><div>third</div>"), "first\nsecond\nthird");
  assert.equal(read('<font color="#00ff00">green</font>'), "[color=#00ff00]green[/color]");
  assert.equal(read('<a href="https://example.com">https://example.com</a>'), "[url]https://example.com[/url]");
  assert.equal(read('<a href="javascript:alert(1)">x</a>'), "x");
  assert.equal(read("<ul><li>a</li><li>b</li></ul>"), "[list]\n[*]a\n[*]b\n[/list]");
  assert.equal(read("a&nbsp;b".replace("&nbsp;", "\u00a0")), "a b");
  assert.equal(hexColor("rgb(255, 0, 16)"), "#ff0010");
});

test("the editor's HTML never runs what the post holds", () => {
  const html = editorHtml(
    parse(
      "[url=javascript:alert(1)]x[/url] [img]javascript:1[/img] <script>x</script> [color=red;background:url(x)]c[/color]",
      { known },
    ),
  );
  // (the BBCode is kept in data attributes, escaped: it's written back as it was)
  assert.doesNotMatch(html, /(?:href|src)="javascript:|<script/);
  assert.doesNotMatch(html, /style="[^"]*background/);
  assert.equal(argValue('="Jan" post_id=5'), "Jan");
  assert.equal(argValue("=red"), "red");
});

test("the As you type preview is phpBB's markup", () => {
  const p = (bb) =>
    previewHtml(parse(bb, { known }), {
      smilies,
      words: {
        wrote: "{who} pisze:",
        code: "Kod:",
        selectAll: "Zaznacz cały",
        image: "Obrazek",
        spoiler: "Spoiler:",
        show: "Pokaż",
      },
    });
  assert.equal(p("[b]x[/b]"), '<strong class="text-strong">x</strong>');
  assert.match(p('[quote="Jan"]q[/quote]'), /<blockquote><div><cite>Jan pisze:<\/cite>q<\/div><\/blockquote>/);
  assert.match(p("[quote]q[/quote]"), /<blockquote class="uncited"><div>q<\/div><\/blockquote>/);
  // a quoted post: the author's profile, a link up to the post, its date (the name unquoted, as the forum writes it)
  const quoted = p("[quote=seller123 post_id=15 time=1700000000 user_id=7]q[/quote]");
  assert.match(
    quoted,
    /<cite><a href="\.\/memberlist\.php\?mode=viewprofile&amp;u=7">seller123<\/a> pisze: <a href="\.\/viewtopic\.php\?p=15#p15"/,
  );
  assert.match(quoted, /<span class="responsive-hide">\d\d \S+ 2023, \d\d:\d\d<\/span><\/cite>q/);
  // the line breaks the forum leaves out: one before a block, up to two after (one after a spoiler)
  assert.equal(p("a\n[list]\n[*]x\n[/list]\n\nb"), "a<ul><li>x</li></ul>b");
  assert.equal(p("a\n\n[quote]q[/quote]\n\n\nb"), 'a<br><blockquote class="uncited"><div>q</div></blockquote><br>b');
  assert.match(p("[spoiler]s[/spoiler]\n\nb"), /<\/div><\/div><br>b$/);
  // a link the forum keeps as it is (relative), never a script
  assert.match(p("[url=LINK]x[/url]"), /<a href="LINK" class="postlink">x<\/a>/);
  assert.equal(p("[url=javascript:alert(1)]x[/url]"), "x");
  assert.match(p("[img]https://example.com/a.png[/img]"), /class="postimage" alt="Obrazek"/);
  assert.match(p("[list]\n[*]a\n[/list]\nafter"), /<ul><li>a<\/li><\/ul>after/);
  assert.match(p("hi :D"), /hi <img class="smilies"/);
  assert.match(
    p("[spoiler]s[/spoiler]"),
    /<b>Spoiler:<\/b> <input type="button" value="Pokaż".*<div class="quotecontent" style="display: none;">s<\/div>/,
  );
  assert.match(
    p("[code]a<b[/code]"),
    /<div class="codebox"><p>Kod: <a href="#">Zaznacz cały<\/a><\/p><pre><code>a&lt;b<\/code><\/pre><\/div>/,
  );
});

test("the preview's words are the forum's, in its language; line breaks inside a quote dropped as the forum does", () => {
  const p = (bb, lang) => previewHtml(parse(bb, { known }), { smilies, lang });
  assert.match(p('[quote="Jan"]q[/quote]', "pl"), /Jan pisze:/);
  assert.match(p('[quote="Jan"]q[/quote]', "en-GB"), /Jan wrote:/);
  assert.match(p("[spoiler]s[/spoiler]", "xx"), /value="Show"/);
  assert.match(p("[quote]\ntext\n[/quote]", "pl"), /<div>text<\/div>/);
});

test("replying with a quote: a long quoted post goes into a spoiler inside the quote", () => {
  const k = new Set(["quote", "spoiler", "b"]);
  const long = "word ".repeat(40).trim();
  const quoted = `[quote="Jan" post_id=1 time=2 user_id=3]\n[b]${long}[/b]\n[/quote]\n`;
  const out = spoilerLongQuotes(quoted, { over: 150, known: k });
  assert.equal(out, `[quote="Jan" post_id=1 time=2 user_id=3][spoiler][b]${long}[/b][/spoiler][/quote]\n`);
  // counted without the tags; at most the setting stays as it is; done once
  assert.equal(spoilerLongQuotes(quoted, { over: long.length, known: k }), quoted);
  assert.equal(spoilerLongQuotes(out, { over: 150, known: k }), out);
  // a forum without spoilers, or a setting under 100: nothing changes
  assert.equal(spoilerLongQuotes(quoted, { over: 150, known: new Set(["quote"]) }), quoted);
  assert.equal(spoilerLongQuotes(quoted, { over: 50, known: k }), quoted);
});

test("Teach these keeps what the forum makes of a tag; As you type draws it so", () => {
  const tags = [
    { name: "user", open: "[user]" },
    { name: "x", open: "[x]" },
  ];
  const html =
    'GRAAL0AX <a href="memberlist.php?mode=viewprofile&amp;un=test0" onclick="evil()">test0</a> GRAAL0BX<br>GRAAL1AX [x]test1[/x] GRAAL1BX';
  const looks = tagLooks(tags, html);
  assert.deepEqual(looks, { user: '<a href="memberlist.php?mode=viewprofile&amp;un={content}">{content}</a>' });
  const k = new Set([...known, "user"]);
  assert.equal(
    previewHtml(parse("[user]Jan & co[/user]", { known: k }), { looks }),
    '<a href="memberlist.php?mode=viewprofile&amp;un=Jan &amp; co">Jan &amp; co</a>',
  );
});

test("[media] with a YouTube address is the forum's embed; other addresses stay links", () => {
  for (const u of [
    "https://www.youtube.com/watch?v=abcdefghijk",
    "https://youtu.be/abcdefghijk",
    "https://youtube.com/shorts/abcdefghijk?x=1",
  ])
    assert.equal(youtubeId(u), "abcdefghijk", u);
  assert.equal(youtubeId("https://example.com/watch?v=abcdefghijk"), "");
  const k = new Set([...known, "media"]);
  const html = previewHtml(parse("[media]https://www.youtube.com/watch?v=abcdefghijk[/media]", { known: k }));
  assert.match(
    html,
    /^<span data-s9e-mediaembed="youtube"[^>]*><span[^>]*padding-bottom:56\.25%"><iframe [^>]*src="https:\/\/www\.youtube\.com\/embed\/abcdefghijk"/,
  );
  assert.match(html, /i\.ytimg\.com\/vi\/abcdefghijk\/hqdefault\.jpg/);
  assert.match(
    previewHtml(parse("[media]https://example.com/v[/media]", { known: k })),
    /<a href="https:\/\/example\.com\/v" class="postlink">/,
  );
});

test("a preview request never posts, sends or saves", () => {
  const form = [
    ["subject", ""],
    ["message", "old text"],
    ["form_token", "abc"],
    ["creation_time", "123"],
    ["post", "Wyślij"],
    ["submit", "Wyślij"],
    ["save", "Zapisz"],
    ["load", "Wczytaj"],
    ["attach_sig", "on"],
  ];
  const body = previewBody(form, { text: "new text", subject: "Podgląd" });
  assert.deepEqual(body, [
    ["subject", "Podgląd"],
    ["message", "new text"],
    ["form_token", "abc"],
    ["creation_time", "123"],
    ["attach_sig", "on"],
    ["preview", "1"],
  ]);
  assert.equal(postsSomething(body), false);
  assert.equal(postsSomething(form), true);
  // a signature's box has its own name
  assert.deepEqual(previewBody([["signature", "x"]], { text: "y", textName: "signature" }), [
    ["signature", "y"],
    ["preview", "1"],
  ]);
});

test("requests wait: one gap, a cap per minute, longer after refusals", () => {
  const limits = {
    preview: { gapMs: 4000, perMinute: 3 },
    lookup: { gapMs: 500, perMinute: 30 },
    backoffMs: [30000, 120000],
  };
  let log = emptyLog();
  assert.deepEqual(waitFor(log, "preview", 1000, limits), { wait: 0, why: "" });
  log = noteRequest(log, 1000, "ok", limits);
  assert.deepEqual(waitFor(log, "preview", 2000, limits), { wait: 3000, why: "gap" });
  assert.deepEqual(waitFor(log, "lookup", 2000, limits), { wait: 0, why: "" });
  log = noteRequest(log, 6000, "ok", limits);
  log = noteRequest(log, 11000, "ok", limits);
  assert.deepEqual(waitFor(log, "preview", 16000, limits), { wait: 45000, why: "minute" });
  assert.equal(waitFor(log, "preview", 62000, limits).wait, 0);
  log = noteRequest(log, 70000, "refused", limits);
  assert.deepEqual(waitFor(log, "preview", 71000, limits), { wait: 29000, why: "backoff" });
  log = noteRequest(log, 100000, "refused", limits);
  assert.equal(log.backoffUntil, 220000);
  log = noteRequest(log, 300000, "refused", limits);
  assert.equal(log.backoffUntil, 420000, "the last wait repeats");
  log = noteRequest(log, 500000, "ok", limits);
  assert.equal(log.strikes, 0);
});

test("a forum's answer: fine, a refusal to wait on, or a failure", () => {
  assert.equal(answerKind(200, "<html>preview</html>"), "ok");
  assert.equal(answerKind(429, ""), "refused");
  assert.equal(answerKind(403, "<title>Just a moment...</title>"), "refused");
  assert.equal(answerKind(200, '<p class="error">Nie możesz pisać tak szybko</p>'), "refused");
  assert.equal(answerKind(500, "oops"), "failed");
  assert.equal(answerKind(0, ""), "failed");
});

test("Teach these: all the tags in one preview, each decided by its markers", () => {
  const tags = [
    { name: "foo", open: "[foo]" },
    { name: "bar", open: "[bar=1]" },
    { name: "baz", open: "[baz]" },
  ];
  const msg = tagTestMessage(tags);
  assert.equal(msg.split("\n").length, 3);
  assert.match(msg, /\[bar=1\]test1\[\/bar\]/);
  // the forum drew [foo], left [bar] as text, and the [baz] line went missing
  const html = 'GRAAL0AX <span class="x">test0</span> GRAAL0BX<br>GRAAL1AX [bar=1]test1[/bar] GRAAL1BX';
  assert.deepEqual(tagTestResult(tags, html), { foo: true, bar: false });
});

test("@mentions: the forum's names -> the BBCode its own editor puts in", () => {
  const got = mentionChoices([
    { type: "user", value: "seller123", user_id: 12 },
    { type: "group", value: "Moderators", group_id: 4, cnt: 7 },
    { type: "user", value: "no id" },
  ]);
  assert.deepEqual(
    got.map((c) => c.bb),
    ["[smention u=12]seller123[/smention]", "[smention g=4]Moderators[/smention]"],
  );
  assert.equal(got[1].count, 7);
  assert.deepEqual(mentionChoices({ error: 1 }), []);
  // the forum answers up to 50 names: the ones starting with what you typed come first
  const ranked = mentionChoices(
    [
      { type: "user", value: "Nowak_kowa", user_id: "3" },
      { type: "user", value: "abc", user_id: "4" },
      { type: "user", value: "Kowalczyk", user_id: "5" },
    ],
    "kowa",
  );
  assert.deepEqual(
    ranked.map((c) => c.name),
    ["Kowalczyk", "Nowak_kowa", "abc"],
  );
});

test("forum profiles: added, taught, taken off, merged by the latest change", () => {
  let all = addForum(
    {},
    { origin: "https://forum.example", host: "forum.example", name: "Forum" },
    "2026-01-01T00:00:00Z",
  );
  all = teachForum(all, "forum.example", { foo: true }, "2026-01-02T00:00:00Z");
  assert.deepEqual(all["forum.example"].taught, { foo: true });
  assert.deepEqual(forumMatches(all), ["https://forum.example/*"]);
  // recognised again: what was taught stays
  all = addForum(all, { origin: "https://forum.example", host: "forum.example" }, "2026-01-03T00:00:00Z");
  assert.deepEqual(all["forum.example"].taught, { foo: true });
  const removed = removeForum(all, "forum.example", "2026-01-04T00:00:00Z");
  assert.deepEqual(activeForums(removed), []);
  // the older copy doesn't bring it back
  assert.equal(mergeForums(all, removed)["forum.example"].removed, true);
  assert.equal(mergeForums(removed, all)["forum.example"].removed, true);
});

test("a phpBB page is recognised by two of its signs", () => {
  assert.ok(looksPhpbb({ bodyId: "phpbb", links: ["./viewtopic.php?t=1"] }));
  assert.ok(looksPhpbb({ generator: "phpBB" }));
  assert.ok(!looksPhpbb({ links: ["/viewtopic.php?t=1"] }));
  assert.ok(!looksPhpbb({ bodyId: "main", links: ["/blog/post"], scripts: ["/app.js"] }));
});

test("the forum's page script and the editor agree on its version (an older copy on the page is reported)", async () => {
  const { readFile } = await import("node:fs/promises");
  const script = await readFile(new URL("../extension/features/forum-editor/page/editor.js", import.meta.url), "utf8");
  const data = await readFile(
    new URL("../extension/features/forum-editor/editor/editor-data.js", import.meta.url),
    "utf8",
  );
  const v = Number(/const VERSION = (\d+);/.exec(script)?.[1]);
  assert.ok(v > 0);
  assert.equal(v, Number(/export const PAGE_SCRIPT = (\d+);/.exec(data)?.[1]));
});

test("a quote's first and last line break (the forum leaves them out) aren't empty lines in the editor, and stay in the BBCode", () => {
  const known = ["quote", "spoiler", "b"];
  const html = editorHtml(parse('[quote="Jan" post_id=1]\nI teraz\n[/quote]', { known }));
  assert.match(html, /<blockquote [^>]*data-lead="" data-trail=""[^>]*>I teraz<\/blockquote>/);
  for (const bb of [
    '[quote="Jan" post_id=1]\nI teraz\n[/quote]',
    "[quote]\n\ntwo\n[/quote]",
    "[spoiler]\ns\n[/spoiler]",
    "[quote]q[/quote]",
  ])
    assert.equal(serialize(fromDom(dom(editorHtml(parse(bb, { known }))))), bb);
});

test("the preview's scrolling: the same pieces found in order, repeated ones with the nearest, others passed over", () => {
  const editor = ["One", "More:", "a", "b", "Two", "More:", "a", "[odd]", "End"];
  // the forum's own words (a spoiler's title), and a tag it draws otherwise
  const preview = ["One", "More:", "Spoiler:", "a", "b", "Two", "More:", "Spoiler:", "a", "drawn", "End"];
  assert.deepEqual(
    samePieces(editor, preview).map(([i, j]) => [editor[i], j]),
    [
      ["One", 0],
      ["More:", 1],
      ["a", 3],
      ["b", 4],
      ["Two", 5],
      ["More:", 6],
      ["a", 8],
      ["End", 10],
    ],
  );
  assert.deepEqual(samePieces(["x"], []), []);
});
