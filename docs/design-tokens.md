# Design tokens

Every colour, font size, space, corner, shadow and layer is a custom property in `extension/app/tokens.css`. app.css
imports it, so the tokens are there on every page and panel and inside every component. Styles never write their own
value (`tests/structure.test.js` checks it); a component's own dimensions (a cover's width, a table's columns) and
1–3px lines stay in px.

## Which one

| You need                                          | Use                                                                                       |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Secondary text: hints, labels, dates, notes       | `--color-text-muted` – the one grey text; never a lower opacity                           |
| A line around something / between a table's rows  | `--color-border` / `--color-border-soft`                                                  |
| A card, menu, field                               | `--color-surface`                                                                         |
| A row under the pointer, an opened row's panel    | `--color-surface-alt`                                                                     |
| The opened row itself, a bundle's row             | `--color-surface-selected`                                                                |
| A badge, tab bar, table header, empty photo place | `--color-surface-soft`                                                                    |
| The main button, a link, what's selected          | `--color-accent`, `--color-accent-soft`, `--color-accent-border`                          |
| Done, matched, owned                              | `--color-success…`                                                                        |
| Wants a look, missing, not translated             | `--color-warning…`                                                                        |
| Failed, invalid, removing                         | `--color-critical…`                                                                       |
| Neutral news: new, forum                          | `--color-info…`                                                                           |
| A filled button, a chosen tab, a switch that's on | `--color-accent-fill`, `--color-critical-fill` (removing), `--color-on-fill` for the text |
| Text or a mark on a photo, a switch's knob        | `--color-on-fill`                                                                         |

The four meanings each have a base (text, icons), `-soft` (background) and `-border` (frame). `--color-printables`,
`--color-makerworld` and `--color-chart-…` are for charts, dots and site badges. `--site-…` are the listing previews
only: they copy each site's look, not Graal's.

| Font size         | px  | For                                              |
| ----------------- | --- | ------------------------------------------------ |
| `--font-size-xs`  | 12  | badges, counts (nothing is smaller)              |
| `--font-size-sm`  | 13  | hints, labels, column headers                    |
| `--font-size-md`  | 14  | everything you read or type (the page's default) |
| `--font-size-lg`  | 16  | section and card titles                          |
| `--font-size-xl`  | 20  | page titles, figures                             |
| `--font-size-2xl` | 28  | a model's or template's name, the big total      |

Spaces are `--space-half` (2), then `--space-1` … `--space-8` in steps of 4px (1 = 4, 2 = 8, 3 = 12, 4 = 16, 5 = 20,
6 = 24, 8 = 32): 1–2 inside a control or a row, 2–3 between things that belong together, 4 and up between blocks.
Corners: `sm` marks and bars, `md` buttons and fields, `lg` cards and menus, `pill` badges and circles.

Sizes are in rem, so text and spaces follow the browser's font size.

## Exceptions

What page scripts draw straight on other sites' pages (core/page, features/\*/page) can't see the tokens: their colours
are written out there, the accent as `#1f6f5c`. The forum editor's colour swatches are data (what BBCode gets).

## Adding one

Only when two places need it and nothing above fits: with a `light-dark(light, dark)` value and a comment saying what
it's for.
