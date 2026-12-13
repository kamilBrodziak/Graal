# Graal roadmap

What's planned next, with the user's decisions (2026-11-30). A new session: read CLAUDE.md first, then the README of
the feature you work on (extension/features/<feature>/README.md). Remove an item here when it's done; add notes
under it as decisions are made.

## Next features (agreed)

### Spending statistics (Games page or a Stats page)

- Spending over time: per month / year; per shop; per currency (converted with the NBP rates already used).
- Cost per play: what a game (with its expansions / upgrades / inserts / sleeves) cost ÷ its BGG plays (`numplays`
  is already in bgg.json).
- Sold games (see Selling): how much was "lost" – paid minus sold for.
- Not now: "preorders still to pay" (no API; captured data goes stale – installments change, items get added).

### Selling

- Done (2026-12-10): the Sell page – offers written in Graal first (from the collection: the game, the expansions
  you own, upgrades, sleeves, your insert model, BGG facts), photos from a folder, listings per portal, sold, the list
  post of the offers still for sale.
- Done (2026-12-11): translated expansion / upgrade names, a photo cover, the game's blurb from BGG (on Sync; the
  collection CSV has none), a trash for offers, a price suggested from what you paid (Settings › Prices: the share),
  sold offers' figures (paid vs sold for), and putting an offer – or the list post – up on a portal: the fill panel
  fills its taught form screen by screen (photos included, starting over, never OLX's "Zamienię", never the final
  button), and the listing's address is recorded when the tab reaches the portal's listing page.
- Done (2026-12-12): offer types with their own sections – a game, an expansion alone (BGG's or your own), accessories,
  an insert (what it holds and its sleeves from the insert model); the sell template's sections and phrases per type
  (**For offers:**), templates from before upgraded once; copies (or unlimited), made to order, a sale per copy; the
  portal's category taught per type.
- Next: try the fill on the real portals' forms (each one's teaching first) and adjust what a form does differently;
  "Put up on…" for the forum's reply form may want the publish panel's forum steps (BBCode) instead.
- Sold offers (recorded: `sold: { at, price }`) in the statistics: paid minus sold for.

### Listing performance (Printables / MakerWorld)

- Done (2026-12-01): Sync keeps each model's totals per site (and the previous Sync's): the Models page's cards and
  Statistics tab, the model page's strip and Statistics tab. The sites give no history, so there's no chart over time
  (the user chose not to Sync daily). Printables' count field names were read off the site, not confirmed against the
  live API: if Sync reports no numbers for Printables, check them (sources.js PRINTABLES_COUNTS).
- A view of the latest comments on your models (check whether the APIs expose them first; MakerWorld's listing has
  commentCount).

## Later / maybe

- Collection export (CSV / PDF with what you paid; for insurance or selling).
- Preorder tracker – only with an API (pledge managers change installments, items and delivery dates).
- Print queue, filament spool stock – not now (too much tracking for the benefit).

### Games page: range filters

The Bought and Total filters are Without / With (date, price) today. Next: a date picker and a price picker in those
column menus, to find games bought before / after / between dates, and with a total over / under / between amounts
(in the page currency), e.g. "price > 200 zł, bought before 2024". The average-based choices become a preset of that.

### IntelliJ plugin for components (a separate project)

Component templates (docs/component-framework.md) are plain .html to the IDE. A small IntelliJ plugin (Kotlin) would:

- complete and document the `g:` directives (`g:if`, `g:elseif`, `g:else`, `g:for` / `g:item` / `g:index`, `g:ref`,
  `key`) and the `<g-…>` tags with their props (`item = prop()` fields);
- resolve `{path}` in templates to the component's getters, fields and methods (Ctrl+click, find usages, rename),
  `g:item` names to their `g:for`, `{labels.x}` to the component's labels file;
- flag what the engine rejects when the page opens: an unknown tag or prop, a `g:else` without a `g:if`, a `g:for`
  without a `key`, a member using an element's own name.

A first step without a plugin: a generated Web Types file (`"web-types"` in package.json) gives the directive and tag
completion and Ctrl+click from a tag to its class, not `{path}` navigation.

## Waiting on something

- Sleeve sizes / counts per game: an API is coming soon; until then sleeves are entered by hand (Games page).
- BGG API token: once registered, Sync fetches the collection without the CSV export.

## Open items from the 2026-11-30 work

- Saving from the capture panel (features/orders/capture/direct-save.js) works in the browser test; in the user's
  Chrome, folder access from inside a shop's page may be blocked (storage partitioning / permission) – then it falls
  back to the queue (the status line's tooltip says why). Check after the first real captures.
- Practice pages (training/ in the config folder) start accumulating with the next captures: run
  `npm run orders:training-report <config folder>` now and then; promote taught rules with
  `npm run orders:promote-rules`.
- The browser test (e2e/smoke.py) is one long run; split it into scenarios if it gets flaky.
- Publish steps are only tested against stub pages; a "check this page" dry run for the sites' forms was considered
  and not done (each step would need a find-only mode).
