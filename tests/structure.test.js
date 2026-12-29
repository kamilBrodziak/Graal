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
    for (const m of s.matchAll(/(?:getURL\(|src:)\s*[`"']([^`"'$?#]+\.(?:html|js|css))(?=[`"'?#])/g))
      if (!exists(path.join(EXT, m[1]))) broken.push(`${rel(f)}: ${m[1]}`);
    for (const m of s.matchAll(/files:\s*\[([^\]]+)\]/g))
      for (const p of m[1].matchAll(/["']([^"']+\.js)["']/g))
        if (!exists(path.join(EXT, p[1]))) broken.push(`${rel(f)}: ${p[1]}`);
  }
  assert.deepEqual(broken, []);
});

test("the page scripts injected for a panel exist (core/messages.js PAGE_SCRIPTS)", async () => {
  const { PAGE_SCRIPTS } = await import("../extension/core/messages.js");
  const missing = Object.values(PAGE_SCRIPTS)
    .flat()
    .filter((p) => !exists(path.join(EXT, p)));
  assert.deepEqual(missing, []);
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
    // (also a minified "…}export{a as b}" on one line: core/vendor)
    for (const m of s.matchAll(/(?:^|[;}])\s*export\s*\{([^}]*)\}/gm))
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
  const { RUNTIME, PUBLISH_PANEL, CAPTURE_PANEL, TEACH_PANEL, CARDS_PANEL, FORUM_EDITOR } = await import(
    "../extension/core/messages.js"
  );
  const src = (p) => fs.readFileSync(path.join(EXT, p), "utf8");
  // the publish page scripts, in the manifest's order
  const content = ["dom", "fill", "attach", "choose", "main"]
    .map((f) => src(`features/publish/page/${f}.js`))
    .join("\n");
  // the panels' frame (core/page/panel-frame.js) handles close / drag / resize; the page script the rest
  const frame = src("core/page/panel-frame.js");
  const shop = src("features/orders/page/shop.js") + frame;
  const teach = src("features/sell/page/teach.js") + frame;
  const cards = src("features/games/page/cards.js") + frame;
  const forum = src("features/forum-editor/page/editor.js");
  const bg = src("background.js");
  // a command in the script's `const COMMANDS = { … }` or compared by name
  const commands = (s) => {
    const at = s.indexOf("const COMMANDS = {");
    return at < 0 ? "" : s.slice(at, s.indexOf("\n  };", at));
  };
  const handles = (s, c) => s.includes(`cmd === "${c}"`) || new RegExp(String.raw`\b${c}\b`).test(commands(s));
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
      .filter((c) => !handles(shop, c))
      .map((c) => `shop.js: ${c}`),
    ...Object.keys(TEACH_PANEL)
      .filter((c) => !handles(teach, c))
      .map((c) => `sell/page/teach.js: ${c}`),
    ...Object.keys(CARDS_PANEL)
      .filter((c) => !handles(cards, c))
      .map((c) => `games/page/cards.js: ${c}`),
    ...Object.keys(FORUM_EDITOR)
      .filter((c) => !handles(forum, c))
      .map((c) => `forum-editor/page/editor.js: ${c}`),
  ];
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

// app/state.js is the Graal tab's singleton (it loads everything and does start-up work). Logic modules get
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

// Chrome doesn't start a background worker whose modules wait at their top level (labels read as they load): the
// right-click items and the capture shortcut would be gone
test("nothing the background worker loads waits at a module's top level", () => {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(rel(file))) return;
    seen.add(rel(file));
    for (const m of fs
      .readFileSync(file, "utf8")
      .matchAll(/^(?:import|export)\b[^;]*?["'](\.{1,2}\/[^"']+\.js)["'];/gm))
      visit(path.join(path.dirname(file), m[1]));
  };
  visit(path.join(EXT, "background.js"));
  assert.ok(seen.has("core/data/backups.js") && seen.has("core/zip.js"), "the imports are followed");
  const waits = (f) =>
    /^(?:(?:export\s+)?(?:const|let)\s[^\n]*=\s*)?await\b/m.test(fs.readFileSync(path.join(EXT, f), "utf8"));
  assert.deepEqual([...seen].filter(waits), []);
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
    // a panel's page: chrome.runtime.getURL("…html"), `src:` given to core/page/panel-frame.js, or a `…_PAGE` constant
    for (const g of s.matchAll(/(?:getURL\(|src:|_PAGE =)\s*[`"']([^`"'$?#]+\.html)/g)) needed.add(g[1]);
  }
  assert.deepEqual([...listed].sort(), [...needed].sort());
});

// Invisible characters (non-breaking spaces, combining marks, a backspace from a Python edit…) belong in regexes as \u00a0-style escapes: written
// raw they can't be seen in a review, and some editing tools turn escapes into them (CLAUDE.md, Gotchas)
test("no raw invisible characters in the extension's code", () => {
  const bad = [];
  for (const f of files.filter((x) => x.endsWith(".js")))
    fs.readFileSync(f, "utf8")
      .split("\n")
      .forEach(
        (line, i) => /[\u0300-\u036f\u00a0\u200b\u2007\u202f\ufeff\b]/.test(line) && bad.push(`${rel(f)}:${i + 1}`),
      );
  assert.deepEqual(bad, []);
});

// light / dark (Settings › Look) is on every page before it's drawn, and no style goes by the system alone
test("every page has the theme, every style follows it", () => {
  const all = fs.readdirSync(EXT, { recursive: true }).map(String);
  const bad = [];
  for (const f of all.filter((x) => x.endsWith(".html"))) {
    const s = fs.readFileSync(path.join(EXT, f), "utf8");
    if (!/<!doctype/i.test(s)) continue;
    const at = s.match(/<script src="([^"]*core\/ui\/theme\.js)"><\/script>\s*<link rel="stylesheet"/)?.[1];
    if (!at || !fs.existsSync(path.join(EXT, path.dirname(f), at))) bad.push(`${f}: no theme.js before its styles`);
  }
  for (const f of all.filter((x) => x.endsWith(".css")))
    if (fs.readFileSync(path.join(EXT, f), "utf8").includes("prefers-color-scheme")) bad.push(`${f}: use light-dark()`);
  assert.deepEqual(bad, []);
});

// every chrome.storage key the code uses is listed in core/messages.js STORAGE ("purchase:<time>" covers a prefix)
// docs/design-tokens.md: a colour, font size, space, corner or layer that isn't a token is one more shade nobody asked for
test("styles use the design tokens (app/tokens.css); every token used exists", () => {
  const css = files.filter((f) => f.endsWith(".css"));
  const read = (f) => fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  const tokens = new Set([...read(path.join(EXT, "app/tokens.css")).matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]));
  // an indent may add up its row's columns: calc(var(--space-4) + 18px + …)
  const calc = /\bcalc\((?:[^()]|\([^()]*\))*\)/g;
  const literal = [
    [/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\blight-dark\(|\bcolor-mix\(/i, () => true],
    [/\d(px|rem|pt)/, (p) => /^font(-size)?$/.test(p)],
    [/(^|\s)[1-9]\d*(px|rem)/, (p) => /^(padding|margin|(row-|column-)?gap)/.test(p)],
    [/\d(px|rem|%)/, (p) => /radius$/.test(p)],
    [/^\d/, (p) => p === "z-index"],
  ];
  const bad = [];
  for (const f of css) {
    const s = read(f);
    const line = (i) => s.slice(0, i).split("\n").length;
    if (rel(f) !== "app/tokens.css")
      for (const m of s.matchAll(/(?<=[\s{;])(-{0,2}[a-z][\w-]*)\s*:\s*([^;{}]+);/gi))
        for (const [pattern, at] of literal)
          if (at(m[1]) && pattern.test(m[2].replace(calc, "")))
            bad.push(`${rel(f)}:${line(m.index)} ${m[1]}: ${m[2].trim()}`);
  }
  for (const f of [...css, ...files.filter((x) => x.endsWith(".js") && !x.includes("vendor"))])
    for (const m of fs
      .readFileSync(f, "utf8")
      .matchAll(/var\((--(?:color|site|font|line-height|space|control|radius|shadow|z|opacity)[\w-]*)\)/g))
      if (!tokens.has(m[1])) bad.push(`${rel(f)}: no token ${m[1]}`);
  assert.deepEqual(bad, []);
});

// 4.5:1 is what small text needs (WCAG AA)
test("warnings and the text on filled buttons are readable in both themes", () => {
  const css = fs.readFileSync(path.join(EXT, "app/tokens.css"), "utf8");
  const themes = (name) => {
    const [, value] = css.match(new RegExp(String.raw`--color-${name}: ([^;]+);`));
    const hex = value.match(/#[0-9a-f]+/g).map((h) => (h.length === 4 ? h.replace(/[0-9a-f]/g, "$&$&") : h));
    return [hex[0], hex.at(-1)]; // one colour: the same in both
  };
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const lin = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const low = [];
  const pairs = [
    ...["bg", "surface", "surface-alt", "surface-selected", "surface-soft", "warning-soft"].map((b) => ["warning", b]),
    ["on-fill", "accent-fill"],
    ["on-fill", "critical-fill"],
  ];
  for (const [text, back] of pairs)
    for (const i of [0, 1]) {
      const [a, b] = [themes(text)[i], themes(back)[i]].map(light).sort((x, y) => x - y);
      const ratio = (b + 0.05) / (a + 0.05);
      if (ratio < 4.5) low.push(`${text} on ${back} (${["light", "dark"][i]}): ${ratio.toFixed(2)}`);
    }
  assert.deepEqual(low, []);
});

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

// the card reader on BGG clicks only the card sets' own buttons and boxes, never a link (Submit a Card Set…)
test("the card reader's only click refuses anything but the card sets' buttons", () => {
  const s = fs.readFileSync(path.join(EXT, "features/games/page/cards.js"), "utf8");
  assert.equal(s.match(/\.click\(|\.submit\(|requestSubmit|dispatchEvent/g)?.length, 1);
  const press = s.slice(s.indexOf("function press("), s.indexOf(".click()"));
  assert.match(press, /if \(!ours \|\| !el\.matches\("button, input\[type=checkbox\]"\)\) throw/);
  assert.equal(/fetch\(|XMLHttpRequest/.test(s), false);
});

// the forum editor on a forum's pages never clicks or submits anything (the forum's Send stays yours), and the
// requests it makes for the editor refuse an action that posts
test("the forum editor's page script never clicks or submits", () => {
  const s = fs.readFileSync(path.join(EXT, "features/forum-editor/page/editor.js"), "utf8");
  assert.deepEqual(s.match(/\.click\(|\.submit\(|requestSubmit|dispatchEvent\(new (?:Mouse|Pointer)Event/g) || [], []);
  assert.match(s, /const FORBIDDEN = \["post", "submit", "save"/);
  assert.match(s, /FORBIDDEN\.includes\(k\)\)\) return \{ __error/);
});

// teaching a sale portal: the shared page scripts never click; teach.js's only click is its press(), which refuses a
// button that looks like the form's final one (and presses nothing without the final words to check against)
test("the teaching page script never presses the form's final button", () => {
  const src = (p) => fs.readFileSync(path.join(EXT, p), "utf8");
  const clicks = (s) => [
    ...s.matchAll(/\.click\(\)|dispatchEvent\(new (Mouse|Pointer)Event\(["'](click|mousedown|pointerdown)/g),
  ];
  for (const f of ["core/page/panel-frame.js", "core/page/picker.js"]) assert.deepEqual(clicks(src(f)), [], f);
  const teach = src("features/sell/page/teach.js");
  assert.equal(clicks(teach).length, 1, "one click in teach.js");
  const press = teach.slice(teach.indexOf("function press("), teach.indexOf(".click()"));
  assert.match(press, /if \(!finalWords \|\| finalWords\.test\(text\)\) throw/);
});

// a component (core/ui/component) is a folder: name/name.js exporting class Name extends Component, name.html next
// to it (and name.css unless `static css = false`); a tag its template uses is a sibling folder or a shared
// component (extension/components/, listed in its index.js – the loader finds them by that rule)
const componentFiles = (ext) =>
  files.map(rel).filter((f) => new RegExp(String.raw`(^|/)components/([^/]+)/\2\.${ext}$`).test(f));
test("every component has its files, and every tag it uses is found", async () => {
  const comps = componentFiles("js");
  assert.ok(comps.length > 10, "the scan finds the components");
  const { SHARED } = await import("../extension/components/index.js");
  const sharedDirs = fs
    .readdirSync(path.join(EXT, "components"), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
  assert.deepEqual([...SHARED].sort(), sharedDirs.sort(), "components/index.js lists the shared components");
  const nameOf = (tag) => tag.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  const bad = [];
  for (const f of comps) {
    const base = f.slice(0, -3);
    const name = path.basename(f, ".js");
    const js = fs.readFileSync(path.join(EXT, f), "utf8");
    const cls = name[0].toUpperCase() + name.slice(1);
    if (!new RegExp(String.raw`^export class ${cls} extends (?:\w+\()?Component\)? \{`, "m").test(js))
      bad.push(`${f}: no "export class ${cls} extends Component"`);
    if (!/static css = false/.test(js) && !exists(path.join(EXT, `${base}.css`))) bad.push(`${base}.css missing`);
    if (!exists(path.join(EXT, `${base}.html`))) {
      bad.push(`${base}.html missing`);
      continue;
    }
    // static uses = { "g-tag": "../path.js" }: a component of another feature, named by the component
    const uses = Object.fromEntries(
      [
        ...(js.match(/static uses = \{([^}]*)\}/)?.[1] || "").matchAll(/["'](g-[a-z-]+)["']\s*:\s*["']([^"']+)["']/g),
      ].map((x) => [x[1], x[2]]),
    );
    for (const [tag, p] of Object.entries(uses))
      if (!exists(path.join(EXT, path.dirname(f), p)) || !p.endsWith(`/${nameOf(tag)}.js`))
        bad.push(`${f}: uses ${tag} from ${p}: no such component`);
    for (const m of fs.readFileSync(path.join(EXT, `${base}.html`), "utf8").matchAll(/<(g-[a-z-]+)/g)) {
      const n = nameOf(m[1]);
      if (uses[m[1]]) continue;
      const at = SHARED.includes(n)
        ? path.join(EXT, "components", n, `${n}.js`)
        : path.join(EXT, path.dirname(f), "..", n, `${n}.js`);
      if (!exists(at)) bad.push(`${base}.html: <${m[1]}> isn't a sibling or shared component`);
    }
    for (const m of js.matchAll(/static sheets = \[([^\]]*)\]/g))
      for (const p of m[1].matchAll(/["']([^"']+)["']/g))
        if (!exists(path.join(EXT, path.dirname(f), p[1]))) bad.push(`${f}: sheet ${p[1]} missing`);
  }
  assert.deepEqual(bad, []);
});

// a template that doesn't parse (an g:else without an g:if, a g:for without a key…) fails when the page
// opens, not before: parse them all here
test("every component template parses", async () => {
  const { planOf } = await import("../extension/core/ui/component/template.js");
  const bad = [];
  for (const f of componentFiles("html"))
    try {
      planOf(fs.readFileSync(path.join(EXT, f), "utf8"), f);
    } catch (e) {
      bad.push(e.message);
    }
  assert.deepEqual(bad, []);
});

// app/routes.js: every route's module exports `page` with the tag of a component that exists (what Next.js's
// file-based routing guarantees by itself)
test("every route's module exports a page with a real component's tag", () => {
  const src = fs.readFileSync(path.join(EXT, "app/routes.js"), "utf8");
  const mods = [...src.matchAll(/import\("([^"]+)"\)/g)].map((m) => path.join(EXT, "app", m[1]));
  assert.ok(mods.length >= 9, "the table is read");
  const tags = new Set(
    componentFiles("js").map((f) => `g-${path.basename(f, ".js").replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`),
  );
  const bad = [];
  for (const m of mods) {
    const js = fs.readFileSync(m, "utf8");
    const tag = /export const page = \{\s*tag: "([^"]+)"/.exec(js)?.[1];
    if (!tag) bad.push(`${rel(m)}: no \`export const page = { tag: "g-…", … }\``);
    else if (!tags.has(tag)) bad.push(`${rel(m)}: <${tag}> isn't a component`);
  }
  assert.deepEqual(bad, []);
});

// g:html puts markup on the page as it is: only <g-rich-text> does that (HTML the app made itself), so what may go
// in is decided in one place
test("only <g-rich-text> uses g:html", () => {
  const using = componentFiles("html").filter((f) => /\bg:html=/.test(fs.readFileSync(path.join(EXT, f), "utf8")));
  assert.deepEqual(using, ["components/richText/richText.html"]);
});

// UI text lives in the components' labels files (core/ui/component/labels.js), so it can be translated: templates
// hold no words of their own, every label used exists in English, and translations only translate English's keys
test("component templates have no text of their own; every label used exists", async () => {
  const { planOf } = await import("../extension/core/ui/component/template.js");
  const words = /[A-Za-z]{2,}/;
  const bad = [];
  for (const f of componentFiles("html")) {
    const src = fs.readFileSync(path.join(EXT, f), "utf8");
    const base = f.slice(0, -5);
    const visit = (nodes) => {
      for (const n of nodes) {
        if (n.k === "text" && words.test(n.value)) bad.push(`${f}: text "${n.value.trim()}" (a label)`);
        if (n.k === "tpl")
          for (const p of n.parts)
            if (typeof p === "string" && words.test(p)) bad.push(`${f}: text "${p.trim()}" (a label)`);
        for (const [a, v] of n.attrs || [])
          if (/^(title|placeholder|alt|aria-label)$/.test(a) && words.test(v)) bad.push(`${f}: ${a}="${v}" (a label)`);
        for (const b of n.binds || [])
          if (/^(title|placeholder)$/.test(b.name) && b.parts.some((p) => typeof p === "string" && words.test(p)))
            bad.push(`${f}: ${b.name} with text (a getter with a label)`);
        if (n.kids) visit(n.kids);
        if (n.branches) visit(n.branches.map((b) => b.node));
        if (n.node) visit([n.node]);
      }
    };
    visit(planOf(src, f));
    // one expression as an attribute's whole value is written without quotes: attr={x}
    for (const m of src.matchAll(/\s([\w:-]+)="(\{!?[\w$.]+\})"/g))
      bad.push(`${f}: ${m[1]}="${m[2]}" (write ${m[1]}=${m[2]})`);
    const js = fs.readFileSync(path.join(EXT, `${base}.js`), "utf8");
    const used = new Set(
      [...src.matchAll(/\{!?labels\.(\w+)/g), ...js.matchAll(/this\.labels\.(\w+)/g)].map((m) => m[1]),
    );
    const file = path.join(EXT, `${base}.labels.json`);
    if (!used.size && !/this\.labels\b/.test(js)) continue;
    if (!fs.existsSync(file)) {
      bad.push(`${base}.labels.json missing (the component uses labels)`);
      continue;
    }
    const labels = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const k of used) if (!(k in (labels.en || {}))) bad.push(`${base}.labels.json: no English "${k}"`);
    for (const [lang, set] of Object.entries(labels))
      for (const k of Object.keys(set))
        if (!(k in labels.en)) bad.push(`${base}.labels.json: ${lang} "${k}" isn't in English`);
  }
  assert.deepEqual(bad, []);
});

// Modules outside components show text through their own labels (moduleLabels: <module>.labels.json): no toast or
// confirm with English written in the code, and every label a module uses exists in English
test("modules' toasts and confirms use labels; every module label used exists", () => {
  const bad = [];
  const isComponent = (f) => /(^|\/)components\/([^/]+)\/\2\.js$/.test(f);
  // page scripts run on the sites (no app language there)
  const scripts = files
    .map(rel)
    .filter((f) => f.endsWith(".js") && !isComponent(f) && !f.includes("/page/") && !f.includes("vendor/"));
  for (const f of scripts) {
    const js = fs.readFileSync(path.join(EXT, f), "utf8");
    for (const m of js.matchAll(/\b(toast|confirmModal)\(\s*[`"'][^`"']*[A-Za-z]{2}/g))
      bad.push(`${f}: ${m[1]}() with text written in the code (a label: moduleLabels)`);
    // (labels.js itself shows the call in its doc)
    if (f === "core/ui/component/labels.js" || !/=\s*await moduleLabels\(import\.meta\.url\)/.test(js)) continue;
    const file = path.join(EXT, f.replace(/\.js$/, ".labels.json"));
    if (!fs.existsSync(file)) {
      bad.push(`${f}: moduleLabels without ${path.basename(file)}`);
      continue;
    }
    const labels = JSON.parse(fs.readFileSync(file, "utf8"));
    // (not "app.labels.json" in a comment)
    for (const m of js.matchAll(/(?<![\w./])labels\.(\w+)/g))
      if (!(m[1] in (labels.en || {}))) bad.push(`${f}: no English "${m[1]}" in ${path.basename(file)}`);
    for (const [lang, set] of Object.entries(labels))
      for (const k of Object.keys(set))
        if (!(k in labels.en)) bad.push(`${path.basename(file)}: ${lang} "${k}" isn't in English`);
  }
  assert.deepEqual(bad, []);
});
