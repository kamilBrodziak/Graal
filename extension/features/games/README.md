# Games: your BGG collection and what you paid

```
bgg.js             bgg.json: parsing (XML / CSV), merging, linking expansions, search, the API client (pure)
collection.js      Sync's BGG step and CSV import, BGG names for models / plans / games.json
costs.js           prices: gameCost / costStats (tiles), discounts, sleeves and filament, bundles
rates.js           NBP exchange rates per purchase date (rates.json)
badges.js          status badges
validate.js        checkBgg: bgg.json's shape, checked before every save (errors stop it)
problems.js        dataProblems (the ⚠ Problems tab: entries the other tabs can't show, each with a fix) and
                   orderProblems (the Orders page)
games-page.js      #/games: mounts <g-games-page> (the page is built from components: components/, below)
view.js            tabs, columns, filters, inner tabs, the view state (reactive, kept while the app is open)
games-data.js      what the components share: which tab an item counts in, paid, materials, costs, tab figures, saving
components/        the page's components (docs/component-framework.md); games.css: styles several of them share
```

The page is components (docs/component-framework.md): `gamesPage` (toolbar, tabs, find bar) holds `gamesTiles`,
`gamesChips`, `gamesTable` (`gamesHead` + a `gameRow` per game) or `gamesProblems`. An open row is `gameDetail` with
the inner tabs `gameBought` (`paidCell`, `expansionLink`, `addExtra`), `gameMaterials`, `gameInsert`, `gameNames`
(`nameCell`) and `gameTotal`. They read the data through `rs` (app/reactive-state.js) and games-data.js, and re-render
when what they read changes: a handler changes the data (through the proxies) and calls `persist()`, nothing else.

## The table

- One row per game (`gameRow`): cover, game (your names, designer, publisher, how many items lack a price),
  status, the game's purchase date (its bundle's when it's in one), ✓ insert (`insertsFor`: your models and other people's inserts), total. A loose expansion
  (`l:` key) and a universal upgrade (`u:` key) use the same row.
- Columns, sorting and filters are in `view.js` (`COLUMNS`, `GAME_SORTS`, `FILTERS`): click a name to sort,
  the funnel to filter; filters combine (`view.filters`) and show as chips. A new column: add it to `COLUMNS`, give
  `.grow-row` a track (components/games.css), a sort key (gamesTable.js) and a cell in gameRow.html; a filter: an
  entry in `FILTERS` and its test in gamesTable.js `tableOf()`.
- An open row (`gameDetail`) has the inner tabs of `INNER`: Bought, Materials, Insert, Names, Total, each a component.
  `gameDetail.counts` lists the tabs a row has (with their counts); a new tab is an `INNER` entry, a count there and
  its component in gameDetail.html. Open rows and their tabs are kept in `view` while the app is open.
- The View menu holds the Sleeves / Inserts / Shipping switches (what the totals count).

## Problems tab and the no-insert filter

- **⚠ Problems** shows only when `dataProblems(db)` finds something: an upgrade whose game is gone, a bundle or order
  pointing at an item that doesn't exist, an item in two orders, a price whose order was deleted. Each has a fix
  (saved at once, logged; the file before it is in backups/).
- The Insert column's filter **No insert yet** lists games with no insert for them: no model of yours, no one else's (`insertsFor`).

## BGG

- The XML API (v1 and v2) returns 401 without a registered-app token (checked 2026-11-26). Don't probe BGG's
  undocumented internal endpoints. The token is in chrome.storage `bggToken`, never in the config folder.
- Years: `year` is your edition's (the collection / CSV give it; with a version chosen on BGG it's the version's), `yearFirst` the first release's (`/thing` details, never written to `year` unless it's empty). `yearText(it)` shows both. Items with details but no `yearFirst` are read again once (`needsDetails`).
- `paid.variant`: which version you have; ⑂ Variant in the capture panel / order editor. A CSV import or captured price never drops it.
- `mergeCollection` dedupes by BGG id; entries that leave the collection stay with `inCollection: false`.
  `fetchCollection`: games and expansions, retrying BGG's 202 queue; `fetchDetails`: 20 ids per request, 5 s apart.
- Names: `name` is BGG's English name; your edition's name goes to `item.names[lang]`. `gameNames(lang)` (state.js)
  = BGG names overridden by games.json `names`. A BGG expansion's own name: `item.myNames[lang]`; your entry's
  `extra.names[lang]`; `itemNames(game, bggId, lang)` gives them to the description renderer.
- An expansion's game: `basesOf(it)` = your `myBaseId` (🔗 game…) else `baseIds`; use it instead of `baseIds`.
  CSV linking (`linkByName`): exact base-name prefix, else the one base of the series before ":"; two equally
  fitting games -> no link. Re-run at load (app/migrations.js).

## Prices

- Read-only here: a purchase is edited on the Orders page (features/orders). `paid.date / url / currency / orderId` are
  copies of the item's order's (`syncPaid`, run on every save); "+ add to an order…" opens a new order with it.
- `item.paid = { price, currency, date, url?, discount?, orderId?, variant? }` on BGG items, your own entries
  `db.extras[id] = { id, baseId, name, kind: expansion | upgrade, paid }` and bundles
  `db.bundles[id] = { id, baseId, name, names, items: [{ kind, id }], paid }`. Prices are tax included.
  `effectivePrice(paid)` = price − discount. Shipping is the order's (features/orders/README.md).
- Tabs (`view.js TABS`): Owned / Preordered / Previously owned (exclusive; prices editable, tiles), Wishlist,
  Want to sell (overlaps Owned), Other, Universal upgrades (`extras` with `baseId: null`). Every item counts once, in
  its own status's tab; an expansion whose game is in another tab is "loose" (in the total, not the average).
- The Bought column shows the purchase date ("no date" without one); the Total column the total ("no prices yet").
  Their filters match: Bought – Without date / With date, Total – Without price / With price (and over / under the
  tab's average). Without / With look at the game and everything bought for it (expansions, your entries, bundles);
  bundle members count as priced and dated (the bundle's). Both filters together find what lacks both.
- Bought tab rows: the name opens the item's BGG page (your own entries have none). The ⋯ menu: Move to another game…
  (an expansion under its game; "🔗 game…" shows only on an expansion without its game here), Back to BGG's game
  (after a move: "your link"), Set / Change the variant… (`paid.variant`, also set in the order editor / capture panel;
  empty removes it), Delete (your own entries; BGG items are never deleted – BGG decides) and Delete the bundle. Deleting
  asks in the app's dialog (`confirmModal`).
- Bundles: drag an item's grip (⠿) onto a bundle to put it in, out of one (onto another row or the header) to take it
  out; ↥ takes it out too, the bundle's + adds items not shown in this tab (shared `<g-menu-button>`).
- Materials (Settings › Materials, default currency): sleeve products (`DEFAULT_SLEEVES`: the user's Sloyca prices,
  26 Nov 2026) and filament per kg; `item.sleeves = [{ productId, count }]`; a game's insert (games-data.js
  `usedInsert`: the one picked on the Insert tab – `insertModel`, a model id or `ins:<id>` for someone else's – else
  your most recently changed model with filament, else the last of the others' printed or bought) = its filament
  grams × price per kg, or a bought one's price (what you paid, else the shop's: costs.js `materials.insertPrice`). No API has sleeve sizes / counts per game: entered by hand.
- Rates: NBP table A (api.nbp.pl, free, checked 2026-11-26), one request per up to 93 days; a price uses the rate of
  its purchase date (weekends / holidays: the last working day before); cached in rates.json; Settings rates
  (marked "≈") when unknown. Frankfurter (ECB) is the alternative if NBP goes away.
