# Plan: an LWC-style component framework (and the Games page converted to it)

Status: **agreed, not started** (2026-11-30). Read this, CLAUDE.md and `extension/features/games/README.md` before
starting. Nothing here is built yet; the Games page still uses `h()` (core/ui/dom.js) and page parts.

## Why

The UI is built in JS with `h("div.card", …)`. The user wants what they like in Salesforce LWC: **each component a
folder of `.html` + `.js` + `.css`**, templates with `{bindings}`, `lwc:if` / `lwc:elseif` / `lwc:else`, `for:each`,
re-render on property change – and one thing LWC doesn't do: **a child may change data it was given, and every
component showing that data (parent, child, sibling) updates by itself**, no events needed.

## Constraints (don't break these)

- **No build step.** Chrome loads `extension/` as it is. Plain ES modules.
- **MV3 CSP: no `eval` / `new Function`.** Templates are parsed into a DOM-walk + property-path lookups, never
  compiled to code. This is also why expressions are limited (below).
- **Saving stays as it is.** `JsonFile` (core/data/json-file.js) clones with `JSON.parse(JSON.stringify())` – Proxies
  serialise fine, but `structuredClone` / `postMessage` / `chrome.storage` must get plain objects (`toRaw`). Loaded
  data is "held, never replaced" (core/README.md): reloads merge into the same raw objects.
- `npm run verify` and `npm run test:e2e` must pass. e2e selectors on the Games page must keep working (they use
  `.ftabs`, `.gtable .grow-row`, `.gopen`, `.itabs`, `.ptable`, `.materials`, `.viewmenu label.switch`, `.addextra`,
  `.stat-tiles`, `.glist`, `.gcell`, `.gtotal`, `.badge.warn`, `[data-key^='l:']`). Playwright CSS locators pierce
  open shadow roots, so keep the class names; check `page.evaluate` code doesn't `document.querySelector` into them.
- structure.test.js checks every relative import resolves and every imported name is exported, and checks the
  page-part `page.x` convention for games-page.js – update that test when the parts go away.

## Decisions

### 1. Reactivity: vendor `@vue/reactivity`

- Copy `dist/reactivity.esm-browser.prod.js` from `@vue/reactivity` **3.5.x** (3.5.46 was checked: ~20 KB, no
  `eval` / `new Function`, MIT; it inlines `@vue/shared`) to `extension/core/vendor/reactivity.js`, with a header
  comment naming the version and licence. Exclude `core/vendor/` from Prettier / ESLint / tsc.
- Use only `reactive`, `shallowReactive`, `ref`, `computed`, `effect` / `ReactiveEffect`, `effectScope`, `toRaw`,
  `markRaw`, `watch` (with a scheduler – in this package `watch` runs synchronously by default).
- Vue stores raw values on set (`toRaw(value)`), so raw data under a reactive proxy stays plain – but arrays built
  from reactive arrays (`filter`, spread) can hold proxies of their items; JSON is fine with that, structuredClone isn't.

### 2. Components: custom elements, folder per component

```
extension/core/ui/component/
  component.js     Component base class (extends HTMLElement), define(), the render effect, props, refs
  template.js      parse an .html template once -> a reusable "plan" (bindings, directives, chains, lists)
  bind.js          instantiate a plan for a component; patch on re-render
  styles.js        shared app sheet + per-component sheets (constructable stylesheets)
extension/features/games/components/<name>/<name>.{html,js,css}
```

A component module:

```js
import { Component, define } from "../../../../core/ui/component/component.js";
export default define(
  import.meta.url,
  class GameRow extends Component {
    static api = ["game", "rowKey"]; // public props (LWC @api); parent sets them, re-render on change
    static track = ["draft"]; // deep-reactive own fields (LWC @track); other fields are shallow
    open = false; // plain field: reassigning re-renders
    get title() {
      return this.game.name;
    } // getters are how templates get derived values
    toggle() {
      this.open = !this.open;
    }
  },
);
```

- `define(import.meta.url, Class)` derives the tag (`mg-<file name>`) and loads `<name>.html` / `<name>.css` next to
  the module (fetch once, cache; top-level `await` in the module is fine). Tags are prefixed `mg-`.
- **Shadow DOM** (open), like LWC: each root adopts `[appSheet, componentSheet]`. `appSheet` is `app/app.css` built
  once as a `CSSStyleSheet` and shared by every root, so buttons / badges / tabs / cards look the same; the Games
  page's own styles (app.css "games page" section, ~line 1310 to the end of the Total tab block) move into the
  component `.css` files. CSS custom properties inherit through shadow roots.
  - Events crossing a shadow root are retargeted: document-level "click elsewhere closes the menu" handlers use
    `e.composedPath()`, not `e.target.closest()`.
  - Tables: a custom element can't sit between `<table>` and `<tr>`. Keep each table inside one component and render
    its rows with `for:each`; or use CSS grid rows.
- Lifecycle: `connectedCallback` (first render, then fields become reactive), `disconnectedCallback` (stop the render
  effect / effect scope), optional `renderedCallback()`.
- Fields: after the constructor, own enumerable fields are turned into accessors backed by `shallowRef`s (class
  fields are defined after `super()` returns, so do it on first connect). Names in `static track` use `reactive`.
- `this.refs.<name>` for elements with `lwc:ref="name"` – the escape hatch for imperative widgets (`suggestInput`,
  modal, file input) until those become components.
- `this.dispatch(name, detail)` for real events (rarely needed with shared reactive data).

### 3. Template syntax (an LWC subset, plus what the user asked for)

```html
<p class="spinner" lwc:if="{loading}">Loading…</p>
<p class="error" lwc:elseif="{error}">{error}</p>
<template lwc:else>
  <h2>{title}</h2>
  <ul>
    <li for:each="{games}" for:item="g" for:index="i" key="{g.id}" onclick="{open}" data-id="{g.id}">
      {g.name} <span lwc:if="{!g.paid}">no price</span>
    </li>
  </ul>
</template>
<mg-game-row game="{game}" row-key="{key}"></mg-game-row>
```

- **Expressions**: a property path with an optional leading `!`: `{loading}`, `{!loading}`, `{game.paid.date}`,
  `{g.name}`. Nothing else (no `&&`, comparisons, calls) – use a getter. Paths resolve on the component, or on
  `for:item` / `for:index` names in scope.
- **Text**: `{path}` anywhere in a text node (mixed text allowed: `"{n} games"`). `null` / `undefined` -> empty.
- **Attributes**: `attr={path}`; `false` / `null` / `undefined` removes it, `true` sets it empty. `class={path}`
  takes a string or `{ name: bool }`. `value` / `checked` / `disabled` / `hidden` set the property.
  `data-x={path}` -> dataset.
- **Events**: `onclick={handler}` (any `on<event>`), `handler` is a method name; called with `this` = the component
  and the event. Inside `for:each`, read the row from `event.currentTarget.dataset` or use a child component.
- **Conditions**: `lwc:if={x}` / `lwc:elseif={y}` / `lwc:else` on **any element or `<template>`**; a chain is
  consecutive siblings (whitespace / comments between them ignored). An `elseif` / `else` without an `if` before it
  throws when the template is parsed (message names the file). Same branch still winning -> patched in place
  (inputs keep focus / text); another branch -> old one removed, new one built.
- **Lists**: `for:each={list}` + `for:item="x"` (+ `for:index="i"`) on an element or `<template>`; `key={x.id}` is
  required (error at parse time without it). Rows are reused by key and moved, not rebuilt.
- **Child components**: an `mg-*` tag; attributes in kebab-case map to its `static api` camelCase props
  (`row-key={k}` -> `rowKey`). Props are passed **by reference** – a reactive object stays reactive in the child.
- `lwc:ref="name"`; `<slot>` works natively (shadow DOM).

### 4. Shared data: one reactive view of the app's data

- `extension/app/reactive-state.js` (Games page first): `bgg = reactive(state.bgg)`, `settings =
reactive(state.settings)`, the page view state (`reactive(view)` in games/page/view.js). Components import these,
  never `state.bgg` directly. Writes through them change the same raw objects `JsonFile` saves.
- **Fine-grained**: a component re-renders only when a property it read during its last render changes (`effect`
  per component, batched to one render per microtask, parents before children).
- **Totals, filters, stats** (costStats / gameCost / dataProblems / sorting) run on **raw** data inside
  `indexed(toRaw(db), …)` (features/games/lookup.js – its Symbol is set on the raw object; never set it through
  the proxy or every reader re-renders forever). They depend on a `dataVersion` ref: a `watch(bgg, …, { deep: true
})` with a microtask scheduler bumps it on any change, and `bumpData()` bumps it after a change made on raw data
  (`reloadBgg`, an order captured in another tab). Cost getters read `dataVersion.value` so they recompute then.
- Changes from outside the page (another tab, the capture panel, Sync) keep working as today: app.js re-routes, which
  remounts the page. Later: call `bumpData()` instead of remounting.
- `state.models`, `state.games` (games.json names via `setGameName`) are not reactive yet: after `setGameName`,
  bump a field or `dataVersion`. Don't make them reactive in state.js as part of this work.
- **Saving**: keep `persist()` (debounced `saveBgg()`), called from handlers after a change. Optional later: a deep
  `watch` that saves on any change (replaces the manual calls).

### 5. Converting the Games page

Replace `games-page.js` + `page/{names,materials,prices,rows,table,detail}.js` with components; keep the pure
modules (`bgg.js`, `costs.js`, `problems.js`, `rates.js`, `validate.js`, `lookup.js`, `collection.js`, `badges.js`
logic) and `page/view.js`'s constants (TABS, COLUMNS, FILTERS, INNER, GAME_SORTS, helpers). Read the current files
first – they changed recently with the new design. Suggested split:

| Component                        | From                        | What                                                                         |
| -------------------------------- | --------------------------- | ---------------------------------------------------------------------------- |
| `mg-games-page`                  | games-page.js               | toolbar (View menu, currency, CSV import), tabs, find bar, info; empty state |
| `mg-games-tiles`                 | prices.js tiles             | cost tiles (normal tabs and Universal)                                       |
| `mg-games-table`                 | games-page.js fillNow       | header + rows of a tab, orphans section, empty row                           |
| `mg-games-head`                  | table.js headRow / menu     | column headers, sort, filter menus; `mg-games-chips` for chips               |
| `mg-game-row`                    | table.js row                | a closed row; renders `mg-game-detail` when open                             |
| `mg-game-detail`                 | detail.js openArea          | cover, facts, inner tabs                                                     |
| `mg-game-bought`                 | rows.js boughtTab           | items, bundles (one table), `mg-add-extra`                                   |
| `mg-game-materials`              | materials.js                | sleeves rows, insert filament                                                |
| `mg-game-insert`                 | detail.js insertTab         | model picture, filament, cost, other models                                  |
| `mg-game-names` / `mg-name-cell` | rows.js namesTab / nameCell | names table, inline edit                                                     |
| `mg-game-total`                  | detail.js totalTab          | breakdown bar and table                                                      |
| `mg-expansion-link`              | names.js linkLine           | "🔗 game…" (hosts `suggestInput` via `lwc:ref`)                              |
| `mg-games-problems`              | games-page.js fillProblems  | ⚠ Problems list with fixes                                                  |
| `mg-add-extra`                   | rows.js addExtra            | add your own expansion / upgrade / bundle / universal upgrade                |

`renderGames($view)` stays as the router's entry: it mounts `<mg-games-page>` into `$view`.

## Order of work

1. Vendor reactivity; `core/ui/component/` (template parser, binder, base class, styles) with **unit tests**
   (`tests/component.test.js`). The parser / plan / expression parts are pure – test them in Node. Binding needs a DOM:
   if Node has none, keep DOM-touching code small and cover it in the e2e test.
2. A tiny demo component to settle the API, then the Games page, part by part, keeping the e2e test green.
3. Move the games CSS out of app.css; update `features/games/README.md`, `core/README.md` (ui/component), CLAUDE.md
   (layout + "how code is organised": new UI uses components), structure.test.js.
4. `npm run verify` + `npm run test:e2e` (set `PYTHONIOENCODING=utf-8` when redirecting its output to a file).

## Open questions (ask the user when they come up)

- Light DOM opt-in (`static renderMode = "light"`, like LWC) for components that must sit inside tables / use page
  styles? Default stays shadow.
- After the Games page: convert the other pages (Orders, editor…) or only new UI?
