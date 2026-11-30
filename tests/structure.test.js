// The extension's files point at each other correctly: every relative import, HTML link / script, path string the
// extension loads (getURL, executeScript files) and manifest entry exists. Chrome only finds a broken path at runtime.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EXT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "extension");
const walk = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(EXT);
const rel = (p) => path.relative(EXT, p).replaceAll("\\", "/");
const exists = (p) => fs.existsSync(p.split(/[?#]/)[0]);

test("every relative import and HTML reference resolves", () => {
  const broken = [];
  for (const f of files) {
    const s = fs.readFileSync(f, "utf8");
    if (f.endsWith(".js"))
      for (const m of s.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g))
        if (!exists(path.join(path.dirname(f), m[1]))) broken.push(`${rel(f)} -> ${m[1]}`);
    if (f.endsWith(".html"))
      for (const m of s.matchAll(/(?:href|src)="([^"#:]+\.(?:js|css))"/g))
        if (!exists(path.join(path.dirname(f), m[1]))) broken.push(`${rel(f)} -> ${m[1]}`);
  }
  assert.deepEqual(broken, []);
});

test("paths the extension loads by name exist (getURL, executeScript, import(getURL))", () => {
  const broken = [];
  for (const f of files.filter((x) => x.endsWith(".js"))) {
    const s = fs.readFileSync(f, "utf8");
    for (const m of s.matchAll(/getURL\(\s*[`"']([^`"'$?#]+\.(?:html|js|css))/g))
      if (!exists(path.join(EXT, m[1]))) broken.push(`${rel(f)}: ${m[1]}`);
    for (const m of s.matchAll(/files:\s*\[([^\]]+)\]/g))
      for (const p of m[1].matchAll(/["']([^"']+\.js)["']/g))
        if (!exists(path.join(EXT, p[1]))) broken.push(`${rel(f)}: ${p[1]}`);
  }
  assert.deepEqual(broken, []);
});

test("the manifest's files exist", () => {
  const m = JSON.parse(fs.readFileSync(path.join(EXT, "manifest.json"), "utf8"));
  const paths = [m.background.service_worker, ...m.content_scripts.flatMap((c) => c.js)];
  for (const p of paths) assert.ok(exists(path.join(EXT, p)), p);
  for (const w of m.web_accessible_resources)
    for (const r of w.resources) {
      const base = r.replace(/\/?\*$/, "");
      assert.ok(exists(path.join(EXT, base)), `web_accessible_resources: ${r}`);
    }
});

// a name imported from a module it isn't exported from only fails in the browser ("does not provide an export")
test("every imported name is exported by its module", () => {
  const exportsOf = new Map();
  const namesOf = (file) => {
    if (exportsOf.has(file)) return exportsOf.get(file);
    const s = fs.readFileSync(file, "utf8");
    const names = new Set();
    for (const m of s.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/gm))
      names.add(m[1]);
    for (const m of s.matchAll(/^export\s*\{([^}]*)\}/gm))
      for (const n of m[1].split(","))
        if (n.trim())
          names.add(
            n
              .trim()
              .split(/\s+as\s+/)
              .pop()
              .trim(),
          );
    exportsOf.set(file, names);
    for (const m of s.matchAll(/^export\s*\*\s*from\s*["']([^"']+)["']/gm))
      for (const n of namesOf(path.join(path.dirname(file), m[1]))) names.add(n);
    return names;
  };
  const missing = [];
  for (const f of files.filter((x) => x.endsWith(".js"))) {
    const s = fs.readFileSync(f, "utf8");
    for (const m of s.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](\.{1,2}\/[^"']+\.js)["']/g)) {
      const target = path.join(path.dirname(f), m[2]);
      if (!fs.existsSync(target)) continue;
      const have = namesOf(target);
      for (const n of m[1]
        .split(",")
        .map((x) =>
          x
            .trim()
            .split(/\s+as\s+/)[0]
            .trim(),
        )
        .filter(Boolean))
        if (!have.has(n)) missing.push(`${rel(f)}: ${n} from ${m[2]}`);
    }
  }
  assert.deepEqual(missing, []);
});

// core/messages.js lists every command; the page scripts that handle them can't import it, so check by name
test("every listed message is handled where it goes", async () => {
  const { RUNTIME, PUBLISH_PANEL, CAPTURE_PANEL } = await import("../extension/core/messages.js");
  const src = (p) => fs.readFileSync(path.join(EXT, p), "utf8");
  // the publish page scripts, in the manifest's order
  const content = ["dom", "fill", "attach", "choose", "main"]
    .map((f) => src(`features/publish/page/${f}.js`))
    .join("\n");
  const shop = src("features/orders/page/shop.js");
  const bg = src("background.js");
  const missing = [
    ...Object.keys(RUNTIME)
      .filter((t) => !bg.includes(`msg?.type === "${t}"`))
      .map((t) => `background.js: ${t}`),
    ...Object.keys(PUBLISH_PANEL)
      .filter(
        (c) =>
          !content.includes(`cmd === "${c}"`) &&
          !new RegExp(String.raw`const COMMANDS = \{[^}]*\b${c}\b`).test(content),
      )
      .map((c) => `publish page scripts: ${c}`),
    ...Object.keys(CAPTURE_PANEL)
      .filter((c) => !shop.includes(`cmd === "${c}"`))
      .map((c) => `shop.js: ${c}`),
  ];
  assert.deepEqual(missing, []);
});

// big pages are a shell plus parts sharing a `page` object (games-page.js, editor.js, template-editor.js): a name
// read from `page` that nothing puts there only fails when that click happens, so check it here
test("every name a page part reads from `page` is put there", () => {
  const groups = [
    ["features/games/games-page.js", "features/games/page"],
    ["features/models/editor.js", "features/models/editor"],
    ["features/models/template-editor.js", "features/models/template-editor"],
  ];
  const missing = [];
  for (const [shell, dir] of groups) {
    const srcs = [shell, ...fs.readdirSync(path.join(EXT, dir)).map((f) => `${dir}/${f}`)].map((p) => [
      p,
      fs.readFileSync(path.join(EXT, p), "utf8"),
    ]);
    const put = new Set();
    const names = (list) =>
      list
        .split(",")
        .map((x) => x.trim().split(/\s*:\s*/)[0])
        .filter((x) => /^[\w$]+$/.test(x));
    for (const [, s] of srcs) {
      for (const m of s.matchAll(/Object\.assign\(page,\s*\{([^}]*)\}/g)) names(m[1]).forEach((n) => put.add(n));
      for (const m of s.matchAll(/^\s*return \{([^}]*)\};\s*\n\}\s*$/gm)) names(m[1]).forEach((n) => put.add(n));
      for (const m of s.matchAll(/\bpage\.([\w$]+)\s*=(?!=)/g)) put.add(m[1]);
      for (const m of s.matchAll(/const page = \{([^}]*)\}/g)) names(m[1]).forEach((n) => put.add(n));
    }
    for (const [p, s] of srcs) {
      // (not "games-page.js" in a comment)
      const read = new Set([...s.matchAll(/(?<![\w$.\-/])page\.([\w$]+)/g)].map((m) => m[1]));
      for (const m of s.matchAll(/const \{([^}]*)\} = page;/g)) names(m[1]).forEach((n) => read.add(n));
      for (const n of read) if (!put.has(n)) missing.push(`${p}: page.${n}`);
    }
  }
  assert.deepEqual(missing, []);
});

/** The modules `entry` loads (static and dynamic relative imports, transitively), as paths relative to extension/. */
function moduleGraph(entry) {
  const seen = new Set();
  const visit = (file) => {
    const r = rel(file);
    if (seen.has(r) || !fs.existsSync(file)) return;
    seen.add(r);
    const s = fs.readFileSync(file, "utf8");
    for (const m of s.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}\/[^"']+\.js)["']/g))
      visit(path.join(path.dirname(file), m[1]));
  };
  visit(path.join(EXT, entry));
  return seen;
}

// app/state.js is the MyGrail tab's singleton (it loads everything and does start-up work). Logic modules get
// the app or the data as an argument, and pages outside the tab (the site and capture panels) must never load it.
test("logic modules and the panels never load app/state.js", () => {
  const free = [
    "features/publish/panel.js",
    "features/publish/job.js",
    "features/publish/results.js",
    "features/orders/capture/capture.js",
    "features/orders/panel-sync.js",
    "features/games/collection.js",
    "features/models/context.js",
    "features/models/folders.js",
    "features/models/games-json.js",
    "features/games/lookup.js",
    "features/sync/sync-schedule.js",
    "background.js",
    "app/workspace.js",
    "app/settings.js",
    ...files.map(rel).filter((f) => f.startsWith("core/") && f.endsWith(".js")),
  ];
  const bad = free.filter((f) => moduleGraph(f).has("app/state.js"));
  assert.deepEqual(bad, []);
});

// web pages may load only what the page scripts load by URL: the panels' pages (their own scripts and styles load
// from the extension, not from the page) and the modules main.js imports (with everything those import)
test("web_accessible_resources are exactly what the page scripts load", () => {
  const m = JSON.parse(fs.readFileSync(path.join(EXT, "manifest.json"), "utf8"));
  const listed = new Set(m.web_accessible_resources.flatMap((w) => w.resources));
  const needed = new Set();
  for (const f of files.filter((x) => /[\\/]page[\\/][^\\/]+\.js$/.test(x))) {
    const s = fs.readFileSync(f, "utf8");
    for (const g of s.matchAll(/import\(\s*chrome\.runtime\.getURL\(\s*["']([^"']+\.js)["']/g))
      for (const x of moduleGraph(g[1])) needed.add(x);
    for (const g of s.matchAll(/getURL\(\s*[`"']([^`"'$?#]+\.html)/g)) needed.add(g[1]);
  }
  assert.deepEqual([...listed].sort(), [...needed].sort());
});

// Invisible characters (non-breaking spaces, combining marks…) belong in regexes as \u00a0-style escapes: written
// raw they can't be seen in a review, and some editing tools turn escapes into them (CLAUDE.md, Gotchas)
test("no raw invisible characters in the extension's code", () => {
  const bad = [];
  for (const f of files.filter((x) => x.endsWith(".js")))
    fs.readFileSync(f, "utf8")
      .split("\n")
      .forEach(
        (line, i) => /[\u0300-\u036f\u00a0\u200b\u2007\u202f\ufeff]/.test(line) && bad.push(`${rel(f)}:${i + 1}`),
      );
  assert.deepEqual(bad, []);
});

// every chrome.storage key the code uses is listed in core/messages.js STORAGE ("purchase:<time>" covers a prefix)
test("every chrome.storage key is listed in core/messages.js", async () => {
  const { STORAGE } = await import("../extension/core/messages.js");
  const listed = Object.keys(STORAGE).map((k) => k.replace(/<[^>]+>.*$/, ""));
  const known = (k) => listed.some((l) => (l.endsWith(":") ? k.startsWith(l) : k === l));
  /** the keys of an object literal starting at `at` ("{"), top level only */
  const keysOf = (s, at) => {
    const out = [];
    let depth = 0;
    for (let i = at; i < s.length; i++) {
      const c = s[i];
      if (c === "{" || c === "(" || c === "[") depth++;
      else if (c === "}" || c === ")" || c === "]") {
        if (--depth === 0) break;
      } else if (depth === 1 && (i === at + 1 || /[{,]\s*$/.test(s.slice(at, i)))) {
        // key: value, "key": value, or [`prefix:${…}`]: value
        const m = s.slice(i).match(/^\s*(?:\[\s*`(\w+:)|(?:([A-Za-z_$][\w$]*)|["'](\w+)["'])\s*:)/);
        if (m) out.push(m[1] || m[2] || m[3]);
      }
    }
    return out;
  };
  const used = new Set();
  for (const f of files.filter((x) => x.endsWith(".js"))) {
    const s = fs.readFileSync(f, "utf8");
    for (const m of s.matchAll(/chrome\.storage\.local\.set\(\s*\{/g))
      keysOf(s, m.index + m[0].length - 1).forEach((k) => used.add(k));
    for (const m of s.matchAll(/chrome\.storage\.local\.(?:get|remove)\(\s*\[?\s*[`"']([\w]+:?)/g)) used.add(m[1]);
  }
  assert.ok(used.size > 8, "the scan finds the keys");
  assert.deepEqual([...used].filter((k) => !known(k)).sort(), []);
});

// the rule "never press the site's final button", in code: the publish page scripts' only click is choose.js
// press(), and press() refuses the site's final buttons (dom.js finalButton)
test("the publish page scripts never press the site's final button", () => {
  const src = (p) => fs.readFileSync(path.join(EXT, p), "utf8");
  const pages = ["dom", "fill", "attach", "choose", "main"].map((f) => [f, src(`features/publish/page/${f}.js`)]);
  const clicks = pages.flatMap(([f, s]) => [...s.matchAll(/\.click\(\)/g)].map(() => f));
  assert.deepEqual(clicks, ["choose"]);
  const choose = src("features/publish/page/choose.js");
  const press = choose.slice(choose.indexOf("function press("), choose.indexOf(".click()"));
  assert.match(press, /if \(MG\.finalButton\(el\)\)\s*throw/);
  assert.match(src("features/publish/page/dom.js"), /FINAL_BUTTON =\s*\/\^\(publish\|/);
});
