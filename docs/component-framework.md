# The component framework (and the Games page on it)

Status: **built** (2026-11-30): the engine is in `extension/core/ui/component/`; the Games page
(`extension/features/games/components/`), the Models page, the model page and the template page
(`extension/features/models/components/`, 2026-12-01), the Orders page and the capture panel's review
(`extension/features/orders/components/`, 2026-12-02), Settings (`extension/features/settings/components/`,
2026-12-02), Plans (`extension/features/models/components/`) and the Log (`extension/features/log/components/`,
2026-12-02) are components; since 2026-12-06 everything else is too (import, sync, setup, prepare, the publish panel,
the site profile editor, the dialogs) – `h()` is gone. Shared components (`extension/components/`): `tabBar` (looks: boxed, underline, pills, rail),
`statTiles` (figures, a split bar or a spark line), `foldCard` (a card that opens: head, strips, content – Orders,
Plans, Log), `confirmBar` (asks before doing something, no dialog), `switchToggle`, `menuButton` (looks: add, button, primary, icon), `trField` (a text with translations;
field keys and core/ui/marks.js outlines), `richText` (HTML the app made), `langSwitch` (the language pills),
`findBox` (Find a setting, Ctrl+K), `previewBox` (a listing as a site shows it, with Copy), `helpTip` (a ? that shows a note on hover), `checkList` (things to fix
or translate, each a link), `colHead` (a table's sortable column headers with filter menus), `filterChips` (the
filters that are on), `filterPanel` (a page's Filters button, panel, chips and saved filters: core/README.md › Filters),
`suggestField` (a search field with suggestions; `meta` as badge data). Read this,
CLAUDE.md and `extension/features/games/README.md` before working on components.

## Why

The UI was built in JS with `h("div.card", …)`. What the user wanted (the good parts of Salesforce LWC, under our own
names): **each component a folder of `.html` + `.js` + `.css`**, templates with `{bindings}`, `g:if` / `g:elseif` /
`g:else`, `g:for`, re-render on property change – and one thing LWC doesn't do: **a child may change data it was
given, and every component showing that data (parent, child, sibling) updates by itself**, no events needed.

## Constraints (don't break these)

- **No build step.** Chrome loads `extension/` as it is. Plain ES modules.
- **MV3 CSP: no `eval` / `new Function`.** Templates are parsed into a plan of DOM steps + property-path lookups, never
  compiled to code. This is also why expressions are limited (below).
- **Saving stays as it is.** `JsonFile` (core/data/json-file.js) clones with `JSON.parse(JSON.stringify())` – proxies
  serialise fine, but `structuredClone` / `postMessage` / `chrome.storage` must get plain objects (`toRaw`). Loaded
  data is "held, never replaced" (core/README.md): reloads merge into the same raw objects.
- `npm run verify` and `npm run test:e2e` must pass. Playwright's CSS locators reach into open shadow roots, so class
  names in components keep working as selectors; `innerText` doesn't – the e2e test reads text with `deep_text()`.

## Names and files

```
extension/core/vendor/reactivity.js   @vue/reactivity 3.5.46 (unchanged, MIT; not formatted / linted / type-checked)
extension/core/ui/component/
  component.js   Component base class, load() (finds components by tag), fields -> reactive, the render effect
  template.js    an .html template -> a plan (pure: tests/component.test.js)
  bind.js        a plan -> DOM, patched on every render
  styles.js      the page's sheet + per-component sheets (constructable stylesheets)
extension/app/reactive-state.js        the app's data, reactive (rs.bgg, rs.settings), dataVersion / bumpData
extension/components/                  shared components any page uses (buttons, inputs…): knows no feature
extension/features/<feature>/components/<name>/<name>.{js,html,css}   a feature's components
```

- **Tags**: `g-` + the file name in kebab-case: `gameBought/gameBought.js` -> `<g-game-bought>`. Names are global to
  the page, so a feature's components start with what they're about (`games…`, `game…`).
- **Directives** are ours, in the `g:` namespace: `g:if`, `g:elseif`, `g:else`, `g:for`, `g:item`, `g:index`, `g:ref`,
  `g:switch`, `g:case`, `g:default`, `g:focus`, `g:select`, `g:html`, plus `key`.
- A component may not use an element's own names (`remove`, `click`, `focus`, `title`, `hidden`, `lang`…) for a method,
  getter, prop or field: loading it throws (a handler called `remove` broke taking the element out of the page).
- Formatting (`.prettierrc.json` overrides): the framework and components use 4 spaces, 200 columns, single quotes;
  their `.html` goes through js-beautify (`tools/prettier-plugin-beautify.cjs`, as in the optimize repo). The rest of
  the repo keeps its style.

## A component

```js
// features/games/components/gameRow/gameRow.js (+ gameRow.html, gameRow.css) -> <g-game-row>
import { Component, prop, track, format } from "../../../../core/ui/component/component.js";

export class GameRow extends Component {
  static sheets = ["../games.css"]; // stylesheets shared with other components (before its own .css)
  item = prop(); // a public prop: the parent's template sets it (item={g}, row-key={k} -> rowKey); re-renders on change
  kind = prop("game"); // …with a default
  draft = track({}); // deep-reactive (changes inside re-render); other fields are shallow (reassigning re-renders)
  open = false;

  get heading() {
    return format(this.labels.heading, { name: this.item.name }); // getters: derived values; labels: its text
  }

  toggle(e, locals) {
    this.open = !this.open; // handlers: onclick={toggle}; locals: the g:for names in scope ({ r, i })
  }
}
```

- **Nothing registers a component by hand.** A module exports the class named after its file. `load(url)`
  (component.js) imports it, fetches its `.html` / `.css` once, loads every component its template uses (by tag: a
  sibling folder `../gameDetail/gameDetail.js`, or `extension/components/<name>/` for a shared one listed in
  `components/index.js`; one of another feature only when the component names it: `static uses = { 'g-template-editor':
'../../../templates/components/templateEditor/templateEditor.js' }`) and registers it. A page module loads its top component once (`await load(…)` in games-page.js)
  and names it in its `page` export (`{ tag, open?, refresh? }`, app/app.js); the router creates the element; children
  never import each other.
- Order and spacing of a class's members: `.claude/skills/mygrail-conventions/SKILL.md`.
- **Props without decorators**: `@public item` is a syntax error in Chrome (no decorators, checked on Chromium 159), and
  with no build step and MV3's CSP (no eval, no blob: modules) nothing can rewrite the source. So a field's initializer
  marks it: `item = prop()` (`prop(default)`), `draft = track({})`. The engine sees the marks when the element is made.
  Mixins work as they are: a function `Base => class extends Base {…}`, used as `class X extends Mixin(Component)`.
- **Shadow DOM** (open). Each root adopts [the page's sheet (app.css, read once from the document), a base sheet
  (`:host { display: block }`), the shared `sheets`, its own `.css`]. CSS custom properties inherit through shadow
  roots. Events crossing a root are retargeted: "click elsewhere" handlers use `e.composedPath()`; inside a component,
  `document.activeElement` is the component (use `el.getRootNode().activeElement`).
- Tables: a custom element can't sit between `<table>` and `<tr>`: keep a table in one component and render its rows
  with `g:for` (cells may hold components: `<td><g-paid-cell …>`).
- Lifecycle: `connectedCallback` (fields have become reactive; the first render follows), `renderedCallback()` after
  every render, `disconnectedCallback`. A component moved by `g:for` keeps its render effect; one taken out stops it.
  Like LWC, `renderedCallback` runs once the components inside it have rendered too (at the end of the batch of
  renders, deepest first; for a page just mounted, once its whole tree is drawn), so the DOM under it is ready.
- **Reacting to a change** (not "what to show": that's a getter):
  - a prop the parent sets → an **accessor prop**, like LWC's `@api` setter: list it in `static api` and give it a
    getter and a setter over a field of its own (reactive, like every field). The setter runs when the parent passes a
    different value (and for the first one), before the component draws it – work that needs the DOM awaits
    `Promise.resolve()` first:
    ```js
    static api = ['current'];
    _current = '';
    get current() { return this._current; }
    set current(v) { this._current = v; this.followCurrent(); }
    ```
  - shared data (`mp.model`, `rs.bgg`, raw data through `dataVersion`), or changes inside an object prop →
    `this.watch(() => value, (value, old) => …, { now: true })` in `connectedCallback`: once per burst of changes,
    whether the template shows the value or not; stopped when the component leaves the page. `{ deep: true }` for
    changes inside it.
  - `renderedCallback` is for work on the drawn DOM only, not for spotting that a value changed.
- **Markup**: `g:html={x}` sets an element's innerHTML (LWC's `lwc:inner-html`) – only `<g-rich-text>` uses it
  (structure.test.js), for HTML the app made itself.
- **Waiting for the page to show a change**: renders run in one microtask, queued when the data changes; code that
  changes data and then needs the result on screen (scroll to it, flash it) does `await Promise.resolve()` first – no
  `requestAnimationFrame` / `setTimeout`.
- **Focus**: `g:focus={x}` focuses the element when `x` turns true, or when it appears with `x` true; a bare `g:focus`
  when it appears (a dialog's OK, an input inside a `g:if`). `g:select` the same, and selects its text (an edit
  field). No focus flags and `renderedCallback` for it.
- **Dropdowns**: `<g-popup>` (components/popup) keeps its own state, like `<details>`: its `slot="trigger"` button
  opens and closes it, the menu (its other children) shows while open; a click outside, Escape or a click on anything
  inside marked `data-close` closes it; `autofocus` inside gets the focus when it opens. No state, handlers or
  document listeners in the parent:
  `<g-popup><button slot="trigger">View</button><div class="menu">…<button data-close onclick={pick}>…</div></g-popup>`.
  From code: `this.refs.x.show()` / `hide()` / `toggle()`, `this.refs.x.open`. A parent that must know (the column
  menus: only the open one's options are worked out) binds `open={…}` and keeps it in step with `ontoggle`.
- **A child's methods**: a parent may call a child component's public methods through a ref (LWC's `@api` methods):
  `this.refs.field.focusField()`, `this.refs.add.hide()` – when asking is simpler than passing state and events.
- `this.refs.<name>` for elements with `g:ref="name"` – for imperative widgets (`suggestInput`) until they're
  components. `this.listen(target, type, fn)` – a listener on document / window while the component is on the page.
  `this.dispatch(name, detail)` – a real event (rarely needed with shared reactive data).
- Fields: own fields become accessors over a shallow-reactive store on first connect; a field added later
  (`this.x = 1` in a handler, never declared) is plain, not reactive. A field may hold a `computed(…)`: templates
  unwrap refs (`{table.rows}` for `table = computed(…)`), which caches work that several bindings read.

## Template syntax

```html
<p class="spinner" g:if="{loading}">Loading…</p>
<p class="error" g:elseif="{error}">{error}</p>
<template g:else>
  <h2>{title}</h2>
  <li g:for="{games}" g:item="g" g:index="i" key="{g.id}" onclick="{open}">
    {g.name} <span g:if="{!g.paid}">no price</span>
  </li>
</template>
<g-game-row item="{game}" row-key="{key}"></g-game-row>
```

- **Expressions**: a property path with an optional leading `!`: `{loading}`, `{!loading}`, `{game.paid.date}`.
  Nothing else (no `&&`, comparisons, calls) – use a getter. Paths resolve on `g:item` / `g:index` names in scope
  first, then on the component. A missing step gives `undefined`. An attribute that is one expression is written
  without quotes (`g:if={x}`, `title={labels.x}`); mixed text is quoted (`class="th {c.align}"`). structure.test.js
  checks it.
- **Text**: `{path}` anywhere in text (`"{n} games"`); `null` / `undefined` / `false` -> empty.
- **Attributes**: `attr={path}`; `false` / `null` / `undefined` removes it, `true` sets it empty. Mixed text works
  (`title="Edit the {l.label} name"`). `class={x}`: a string, `{ name: bool }` or an array (added to the static class).
  `style={x}`: a string or `{ prop: value }`. `value` / `checked` are set as properties and compared with the live
  value (what you typed stays until the data changes); `disabled` / `hidden` as properties; `data-x={x}` -> dataset.
  A `<select value={x}>` gets its value after its options.
- **Events**: `onclick={handler}` (any `on<event>`): a method, called with `this` = the component, the event and the
  `g:for` names in scope.
- **Conditions**: `g:if` / `g:elseif` / `g:else` on any element or `<template>`; a chain is consecutive siblings
  (whitespace / comments between them ignored). An `elseif` / `else` without an `if` before it throws when the
  template is parsed. The same branch still winning is patched in place (inputs keep focus); another one is rebuilt.
- **One value, several looks**: `g:switch={path}` on an element or `<template>` (a `<template>` adds nothing to the
  page); each child is `g:case="value"` (on while the path's value, as text, is that value) or one `g:default`, last.
  It's a `g:if` chain over that value, so it behaves the same, without a getter per case:
  `<template g:switch={pp.view}><p g:case="loading">…</p><template g:case="list">…</template></template>`. A case
  is a fixed value; a `g:if` / `g:for` goes on an element inside it.
- **Lists**: `g:for={list}` + `g:item="x"` (+ `g:index="i"`) + `key={x.id}` (required) on an element or `<template>`;
  a `g:if` on the same element applies per row. Rows are reused by key and moved, not rebuilt.
- **Child components**: a `g-*` tag; its attributes (kebab-case) set its props (`row-key={k}` -> `rowKey`), except
  `class`, `style`, `id`, `title`, `hidden`, `slot`, `role`, `data-*`, `aria-*`. A bare attribute sets its prop to
  `true` (`<g-item-picker row>`; `row=""` is the empty text). Props are passed **by reference**: a reactive object
  stays reactive in the child.
- **Whitespace** follows what the browser shows, so formatting can't change a page: indentation (whitespace with a line
  break) next to a block element or at an element's edges goes; between two inline elements it's one space; text at
  the edges of a `<template>` keeps its spaces (its content sits inline in the parent).

## Labels (the UI's text, translated)

- A component's text is in `<name>.labels.json` next to it: `{ "en": { "importCsv": "Import CSV…" }, "pl": {
"importCsv": "Importuj CSV…" } }`. English is complete; another language may leave keys out (English shows).
- The template reads `{labels.importCsv}`, the class `this.labels.importCsv`. The engine loads the file when either
  does – nothing to declare. Text with values: `format(this.labels.info, { shown, total })` for
  `"{shown} of {total} games"` (a getter); text around elements is a label per piece. A missing key shows as
  "[key]" (and warns). One or many: `{n|play|plays}` in a label is the word for that number (`"{n} {n|play|plays}"`
  -> "1 play"), so it needs no second label. For a label only some cases have, ask first – `` `field_${f}_${kind}` in this.labels ``.
- The language is Settings › App language (`settings.uiLanguage`, `setLanguage()` in core/ui/component/labels.js,
  `UI_LANGUAGES` lists the offered ones); changing it re-renders every component showing labels.
- Labels belong to their component (no global keys): two components showing the same words each have them.
- A module that isn't a component but makes text (a toast, a confirm, a thrown error, a progress line, a warning:
  app.js, model-actions.js, sync.js, bgg.js, problems.js…) has
  its own `<module>.labels.json` next to it, loaded at its top: `const labels = await moduleLabels(import.meta.url);`
  (core/ui/component/labels.js), then `labels.x` / `format(labels.x, { … })` – it follows the app language like a
  component's, as long as the label is read when the text is made (not kept in a constant). It's a JSON module
  import, so the unit tests load these modules too. structure.test.js fails on a `toast()` / `confirmModal()` with words written in the code.
- Pure modules return data, not words (`notes.rates = 'fetched'`, `kindKey()`, `converted().exact`); the component
  words it. Still English: BGG's status names (bgg.js), the ⚠ Problems texts (problems.js), the activity log.
- structure.test.js: templates hold no words of their own (titles, placeholders and text are labels), every label
  used exists in English, a translation has no key English lacks.

## Shared data

- `app/reactive-state.js`: `rs.bgg` / `rs.settings` are reactive proxies over the objects state.js holds. Components
  read and write through them (never `state.bgg`); writes change the same raw objects `JsonFile` saves. `live(x)`
  gives the proxy of an object, `plain(arr)` an array with raw items (an array built from a reactive one holds proxies:
  use it before assigning into the data).
- **Fine-grained**: a component re-renders only when something it read in its last render changes (one effect per
  component, batched to one render per microtask, parents before children).
- **Derived values** (costs, stats, problems, sorting) run on **raw** data (pure modules) and track nothing, so they
  read `dataVersion`: a deep `watch` over bgg + settings bumps it after any change made through the proxies;
  `bumpData()` after a change on raw data (a save's merge, `reloadBgg`, new rates, `setGameName` – games.json and
  `state.models` aren't reactive). games-data.js `raw()` reads it for you.
- One lookup index per batch of renders: `renderAround(run => indexed(state.bgg, run))` (features/games/lookup.js).
- **Pages and the router**: app/routes.js maps patterns like Next.js's folders (`"model/:id"`, `"settings/:tab?"`,
  core/ui/router.js) to page modules, each loaded the first time it's opened. A page module exports `page`: `tag`,
  `open({ params, query, redraw })` before it's drawn (may return `{ element }` instead of the tag, `{ after($view) }`
  once drawn), `refresh()` (optional). structure.test.js checks every route's `page`.
- Changes from outside the page (another tab, the capture panel, Sync) are shown in place: `bumpData()`, then
  `renderAll()` (core/ui/component/component.js: every component draws again, patched, so open rows, scroll and focus
  stay) and the page's `refresh()`. It waits while you're in a field.
- **Saving**: handlers call `persist()` (games-data.js: `saveBgg()`, then `bumpData()`), or a deep watch over the
  page's data does (model, template, plans): `autosave` (core/data/autosave.js, core/README.md) – saved a moment
  after the last change, and the sidebar's status line says how it went.

## Open questions (ask the user when they come up)

- Light DOM opt-in (`static renderMode = "light"`) for components that must sit inside tables / use page styles?
  Not needed for the Games page.
- Next pages to convert: the Import page, Prepare and setup (every other page is done).
