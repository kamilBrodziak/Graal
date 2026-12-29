---
name: mygrail-conventions
description: Graal's coding conventions and UI design principles – code style, class structure of components, templates, styles (tokens, shared components), naming. ALWAYS use this skill before writing, reviewing or changing code in the Graal extension (components, their .html / .css / .js, the component framework, features, core), and when the user asks about code style, formatting, structure or naming here.
---

# Graal conventions

How code in this repo is written. CLAUDE.md says how the code is organised (where things live, saving data, locks,
messages); docs/component-framework.md how components work. This file is the house style on top of both. `npm run
verify` checks what can be checked (Prettier, ESLint, structure.test.js); the rest is on you and the reviewer.

## Two styles, by area

|                        | Components and their framework                                                                                                                                                            | The rest (older code)                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Where                  | `extension/core/ui/component/`, `extension/components/`, `extension/features/*/components/`, `app/reactive-state.js`, `features/games/games-data.js`, `tests/component.test.js`, `tools/` | everything else                                    |
| Indent, width          | 4 spaces, 200 columns (.html: 140)                                                                                                                                                        | 2 spaces, 120 columns                              |
| Quotes, commas, arrows | `'single'`, trailing commas where ES5 allows, `x => x`                                                                                                                                    | `"double"`, trailing commas everywhere, `(x) => x` |
| .html                  | js-beautify (several attributes per line, wrapped aligned)                                                                                                                                | Prettier                                           |

`.prettierrc.json` holds both (overrides by path): never format by hand, run `npm run format`. New files in a
component area get its style automatically; a file that moves into one is reformatted once. Don't reformat files you
don't otherwise touch.

## Code style (both)

- **Braces**: Prettier decides. A one-line `if (x) return y;` without braces is fine; anything longer gets braces.
- **Return early** instead of nesting: `if (!f) return;` first, the main path unindented.
- **Comments say why or what something means for the user**, never what the next line does. Every module starts
  with a comment saying what it is (a component: its tag and what it shows). JSDoc on exported functions whose
  arguments or result aren't obvious. Wording: plain sentences, the user's words ("your games", "the order"), no
  "simply", no marketing.
- **Names**: `camelCase` for variables and functions, `PascalCase` for classes, `SCREAMING_SNAKE` for module
  constants (`PARTS`, `TABS`). A handler says what it does (`removeBundle`, `pickTab`), not `handleClick`.
- **No dead code, no commented-out code, no `console.log`** (console.error for a failure the user can't see
  otherwise is fine).
- Invisible characters in strings and regexes are escapes (` `), never raw (structure.test.js).

## Classes: blank lines

- **No blank line between fields** (static or not): they read as one block.
- **One blank line around every getter, setter, constructor and method.**
- ESLint (`lines-between-class-members`) checks it in the component areas; `npx eslint --fix` puts them right.

```js
export class GameRow extends Component {
    static sheets = ['../games.css'];
    item = prop();
    rowKey = prop();
    editing = false;

    get open() {
        return view.open.has(this.rowKey);
    }

    get year() {
        return this.item.year || this.item.yearFirst;
    }

    toggle(e) {
        ...
    }
}
```

## Component class structure

In this order (module constants and helper functions above the class):

1. **Static configuration**: `static sheets`, `static css`.
2. **Fields** – public props first (`item = prop()`), then tracked ones (`draft = track({})`), then its own state
   (`editing = false`). Declare every field the component writes; one assigned later without a declaration isn't
   reactive.
3. **Getters and setters** – the ones about public props first; a setter right after its getter.
4. **Constructor and lifecycle hooks**: `constructor`, `connectedCallback`, `renderedCallback`, `disconnectedCallback`.
5. **Event handlers** – the methods the template binds (`onclick={pickTab}`), in the order the template uses them.
6. **Other methods** – helpers for the getters and handlers.

## Templates

- **An attribute that is one expression has no quotes**: `g:if={x}`, `onclick={pick}`, `title={labels.x}`; quotes
  only around mixed text (`class="th {c.align}"`). structure.test.js checks it.
- **Logic lives in the class.** A template reads paths (`{row.name}`, `{!editing}`) – anything more is a getter
  with a name that says what it is (`boughtWarn`, `hasInsert`).
- `g:if` / `g:elseif` / `g:else` instead of hiding with CSS; `hidden={x}` only where the element must stay (a menu
  that keeps its scroll, an input that keeps its text).
- What shows by one value (a section's kind, a screen's state) is `g:switch={x}` with `g:case="value"` children, not
  a chain of `isText` / `isList` getters comparing it.
- Reacting to a change: a prop from the parent → an accessor prop (`static api`, get / set, like LWC's `@api`);
  shared data → `this.watch()` in `connectedCallback`. Not a "last seen" field compared in `renderedCallback`.
- Focus is `g:focus` / `g:select` in the template, not a flag plus `renderedCallback`. Code that needs a change on
  screen first awaits `Promise.resolve()`, never `requestAnimationFrame` / `setTimeout`.
- A dropdown (a menu, a picker that opens) is a `<g-popup>` with a `slot="trigger"` button; it keeps its own state
  (`data-close` on items that close it). No `listen(document, 'click')` of its own.
- Every `g:for` has a `key` from the data (`{x.id}`), never the index unless the rows have no identity (sleeve rows).
- A table stays in one component; its rows are `g:for` over row objects the class builds (`rows` getter), each with
  a `key` and what the row shows.
- Handlers get the row through the second argument (`removeRow(e, { r })`), not through `data-*` attributes.
- No element's own names for members (`remove`, `click`, `focus`, `title`, `hidden`, `lang`…): loading the component throws.
- **No words in templates**: every text, title and placeholder is a label – `{labels.x}`, or a getter using
  `this.labels` and `format()` for text with values (docs/component-framework.md › Labels). Add the key to the
  component's `<name>.labels.json` in English and Polish. Keys are camelCase and say what the text is (`noInsert`,
  `importCsvTitle`); a family of keys shares a prefix (`tab_own`, `opt_total_over`). Pure modules return data and
  the component words it. A module outside components that makes text itself (a toast, a confirm, an error it throws, a progress line, a
  warning) has `<module>.labels.json` and `const labels = await moduleLabels(import.meta.url)`; read a label when
  the text is made, not into a constant at load (the language can change). Modules the sites' page scripts load
  (models/published.js, sync/similar.js) stay without labels. structure.test.js checks templates, keys and toasts.

## Data in components

- Read and write the data through `rs` (app/reactive-state.js) or what a parent passed: proxies, so a change shows
  everywhere. Never `state.bgg` in a component.
- Pure logic stays in pure modules (`costs.js`, `bgg.js`…) and runs on raw data; a getter that calls it reads
  `dataVersion` (games-data.js `raw()` does). After a change on raw data, `bumpData()`.
- An array built from reactive data (`filter`, spread) holds proxies: `plain(arr)` before assigning it into the data.
- Save with the feature's `persist()` after a change; nothing else (no events to tell other components). A
  feature's `persist` is an `autosave` (core/data/autosave.js); `<g-save-status>` says how it went, so a page passes
  no "Saved" / "Couldn't save" words to its data module.

## Styles

- **Tokens**: every colour, font size, space, corner, shadow and layer is a custom property in app/tokens.css
  (`--color-text-muted`, `--font-size-sm`, `--space-2`, `--radius-md`…), which reach every shadow root; which one is for
  what: docs/design-tokens.md. Never a literal colour, a `color-mix`, a px font size or padding in a component's .css
  (structure.test.js), and no lower opacity to make text quieter. A new token only when nothing fits
  (`light-dark(light, dark)`: never a `prefers-color-scheme` rule, which misses the choice in Settings › Look).
- **A component's styles are in its .css** (shadow DOM keeps them in). What several components of a feature share is
  one sheet (`static sheets = ['../games.css']`); what every page uses (buttons, badges, cards, tabs, toolbar; the
  component pages' shell – `.mhd`, `.msub`, `.lay` – and form sections – `.sec`, `.fld`, `.lab`, `.f2`, `.f3`, `.k2`) is
  in app.css.
- **Restyling a shared component**: give it a styling hook – a custom property it reads with today's look as the
  default, `var(--gBadgeSize, var(--font-size-xs))`, named `--g` + component + property – and set the hook where needed. Don't copy
  its CSS into the page.
- Class names are short and stay stable: the e2e test and Playwright locators use them.

## Shared components first

Build from what's in `extension/components/` (listed in its index.js) and from the app's classes (`.card`, `.badge`,
`.ftabs`, `.toolbar`, `button.link`). Something a second feature needs moves there instead of being copied; behaviour
every user of a shared component would want becomes its default, not a prop one of them sets.

## Tests

- Pure logic: a unit test next to its kind in `tests/` (Node's runner, no DOM).
- Test data is made up or placeholders, never anything about the user or a real person (CLAUDE.md › Rules: no
  personal data in the repository).
- A component: what it shows and does is covered by the browser test (e2e/smoke.py); a new tab, menu or form gets a
  step there. Template parsing and the component files are checked by structure.test.js.
