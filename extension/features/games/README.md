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
games-page.js      #/games: the table and its tabs; its parts in page/ (view, names, materials, prices, rows, table,
                   detail)
```

The page's parts are factories (`pricesPart(page)` …) that get the page's shared state and functions in `page`;
they're added in order (the table uses prices' totals). A part reads a value of another part only if it was made before.

## The table

- One row per game (`table.js row`): cover, game (your names, designer, publisher, how many items lack a price),
  status, the game's purchase date (its bundle's when it's in one), ✓ insert (`modelsFor`), total. A loose expansion
  (`l:` key) and a universal upgrade (`u:` key) use the same row.
- Columns, sorting and filters are in `page/view.js` (`COLUMNS`, `GAME_SORTS`, `FILTERS`): click a name to sort,
  the funnel to filter; filters combine (`view.filters`) and show as chips. A new column: add it to `COLUMNS`, give
  `.grow-row` a track (app.css), a sort key and a cell in `row()`; a filter: an entry in `FILTERS` and its test in
  `fillNow()`.
- An open row (`detail.js openArea`) has the inner tabs of `INNER`: Bought (rows.js), Materials (materials.js),
  Insert and Total (detail.js), Names (rows.js). A row passes only the tabs it has, each `[count, draw]`; a new tab
  is an `INNER` entry plus a draw function. Open rows and their tabs are kept in `view` while the app is open.
- The View menu holds the Sleeves / Inserts / Shipping switches (what the totals count).

## Problems tab and the no-insert filter

- **⚠ Problems** shows only when `dataProblems(db)` finds something: an upgrade whose game is gone, a bundle or order
  pointing at an item that doesn't exist, an item in two orders, a price whose order was deleted. Each has a fix
  (saved at once, logged; the file before it is in backups/).
- The Insert column's filter **No insert yet** lists games with no model for them (`modelsFor`).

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
- Tabs (`page/view.js TABS`): Owned / Preordered / Previously owned (exclusive; prices editable, tiles), Wishlist,
  Want to sell (overlaps Owned), Other, Universal upgrades (`extras` with `baseId: null`). Every item counts once, in
  its own status's tab; an expansion whose game is in another tab is "loose" (in the total, not the average).
- The Bought column's filter (the old Missing filter): a game shows when it or one of its items lacks its own price / date; bundle members count as
  priced (their price is the bundle's).
- Materials (Settings › Materials, default currency): sleeve products (`DEFAULT_SLEEVES`: the user's Sloyca prices,
  26 Nov 2026) and filament per kg; `item.sleeves = [{ productId, count }]`; a game's insert = its model's filament
  grams × price per kg. No API has sleeve sizes / counts per game: entered by hand.
- Rates: NBP table A (api.nbp.pl, free, checked 2026-11-26), one request per up to 93 days; a price uses the rate of
  its purchase date (weekends / holidays: the last working day before); cached in rates.json; Settings rates
  (marked "≈") when unknown. Frankfurter (ECB) is the alternative if NBP goes away.
