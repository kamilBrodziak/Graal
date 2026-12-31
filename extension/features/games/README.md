# Games: your BGG collection and what you paid

```
bgg.js             bgg.json: the CSV export, merging (copies by collid), linking expansions, box size, search (pure)
bgg-xml.js         BGG's XML read: /collection (a row per copy: edition, private info, ratings), /thing (details,
                   statistics, polls, editions), /plays (pure)
bgg-api.js         the XML API client: collection (all, or modified since), details, plays; retries BGG's queue
plays.js           your plays in bgg.json: merging, each game's numplays / lastPlayed, a game's play numbers (pure)
play-results.js    who won: who's who across plays (username, else name), versus / together / solo, a game's wins and
                   scores per player (pure); BGG has no "cooperative" on a play: the game's mechanic and the winners say
collection.js      Sync's BGG step (normal / complete) and CSV import, BGG names for models / plans / games.json
sync-report.js     what a sync or CSV import changed, game by game: the rows of Sync's BGG step (pure)
costs.js           prices: gameCost / costStats (tiles), discounts, sleeves and filament, bundles
pieces.js          how many of a thing you bought, sold and have, which tab they count in, what the ones sold cost (pure)
family.js          a game's family: standalone games put under another (myBaseId on a game), each expansion's one
                   home game (pure)
rates.js           NBP exchange rates per purchase date (rates.json)
badges.js          status badges
validate.js        checkBgg: bgg.json's shape, checked before every save (errors stop it)
problems.js        dataProblems (the ⚠ Problems tab: entries the other tabs can't show, each with a fix) and
                   orderProblems (the Orders page)
sold.js            Previously owned: how each thing was sold (Market › Sales; earnings/book.js `saleOf`), for the row's total and
                   the Sale and Sold on filters
games-page.js      #/games: mounts <g-games-page> (the page is built from components: components/, below)
filters.js         the filters: their kinds, choices and presets, which rows pass (pure)
games-filters.js   the filters on your games: a row's facts, the open tab's choices (app/page-filters.js)
view.js            tabs, columns, inner tabs, the view state (reactive, kept while the app is open)
cards.js           card counts and sizes: the sleeve that fits, how much is sleeved, a BGG page's reading -> your items,
                   which pages to read (pure)
cards-sync.js      starting the card reader, and what it read -> bgg.json
cards/             the card reader's panel (an iframe on BGG's Card Sets page); page/cards.js: its page script
games-data.js      what the components share: which tab an item counts in, paid, materials, costs, tab figures, saving
components/        the page's components (docs/component-framework.md); games.css: styles several of them share
```

The page is components (docs/component-framework.md): `gamesPage` (toolbar, tabs, find bar) holds `gamesTiles`,
`gamesTable` (`gamesHead` + a `gameRow` per game) or `gamesProblems`. An open row is `gameDetail` with
the inner tabs `gameBought` (`paidCell`, `expansionLink`, `addExtra`), `gameAbout` (General), `gameMaterials`,
`gameInsert`, `gameNames` (`nameCell`), `gameStats` and `gameTotal`. They read the data through `rs` (app/reactive-state.js) and games-data.js, and re-render
when what they read changes: a handler changes the data (through the proxies) and calls `persist()`, nothing else.

## The table

- One row per game (`gameRow`): cover, game (your names, designer, publisher, how many items lack a price),
  status, the game's purchase date (its bundle's when it's in one), ✓ insert (`insertsFor`: your models and other people's inserts), total. A loose expansion
  (`l:` key) and a universal upgrade (`u:` key) use the same row.
- Columns, sorting and filters are in `view.js` (`COLUMNS`, `SORT_MENUS`: the Game column's ⋯ picks name / year /
  plays / designer, the Rating column's your rating / BGG's average): click a name to sort, the funnel to
  filter; filters combine (`view.filters`) and show as chips. A new column: add it to `COLUMNS`, give
  `.grow-row` a track (components/games.css), a sort key (gamesTable.js) and a cell in gameRow.html.
- An open row (`gameDetail`) has the inner tabs of `INNER`: Bought, General (BGG's facts, your copies, editions),
  Materials, Insert, Names, Stats (ratings, ranks, your plays, price per play), Total, each a component.
  `gameDetail.counts` lists the tabs a row has (with their counts); a new tab is an `INNER` entry, a count there and
  its component in gameDetail.html. Open rows and their tabs are kept in `view` while the app is open.
- The View menu holds the Sleeves / Inserts / Shipping switches (what the totals count).

## Pieces

- How many you have of your own entry: typed (⋯ › Set how many you have…, `extra.qty`), else its order's `paid.qty` or its
  bundle's. Of a game: BGG's copies, or what your orders say.
- A recorded sale is on what it took: `sold: { <sale>: { at, n } }`; an entry kept when its game was sold has `kept`. `piecesIn`:
  sold pieces are on Previously owned; the others go with their game, or are Owned on their own once a sale left them with you.
  Neither sold nor kept (no sale recorded): the entry goes with its game whatever its status. In a tab without its game it's a loose row.
- A thing bought more than once has every purchase (features/orders/README.md). `costsOf` goes through purchases and sales by
  day: a sale takes the average of what was held then. Bought again after a sale: only the new purchase's price.

## Filters

- `view.filters` holds every filter's value: a list, a range with its choices, a player count (core/filters.js; how the
  pages' filters work: core/README.md › Filters). `filters` (games-filters.js) is this page's: the **Filters** panel
  (`<g-filter-panel>`: by category, `GROUPS`; chips; saved filters) and the column menus of Status, Rating, Bought, Insert
  and Total (on Previously owned with Sale under it) change the same ones (the Rating column's: the rating it sorts by).
- A new filter: an entry in `FILTERS` and `GROUPS`, its test in `TESTS` (a list: `valuesOf`), the fact it needs in
  `gameFacts` (games-filters.js), and its words in games-filters.labels.json (`name_…`, `opt_<filter>_<choice>`).
- Bought's range is the game's own purchase date; Total's and Cost per play's are in the page's currency, of the total the
  row shows. "Over the tab's average" is the open tab's. A game never played has cost its whole total; "last played … up to" a
  date includes games never played. Plays count the standalone games put under the game too. Play time is BGG's longest.
- Only filters marked `own` (Bought, Total) apply to loose expansions and universal upgrades: any other one leaves the
  loose expansions out. Filters of a part that's off, or that the tab doesn't have, don't count (`usable`). With privacy
  on, amounts can't be seen or typed, but a filter that's on stays on.

## Problems tab and the no-insert filter

- **⚠ Problems** shows only when `dataProblems(db)` finds something: an upgrade whose game is gone, a bundle or order
  pointing at an item that doesn't exist, an item in two orders, a price whose order was deleted. Each has a fix
  (saved at once, logged; a backup from before it is in backups/).
- The Insert column's filter **No insert yet** lists games with no insert for them: no model of yours, no one else's (`insertsFor`).

## BGG

- The XML API (v1 and v2) returns 401 without a registered-app token (checked 2026-11-26). Don't probe BGG's
  undocumented internal endpoints. The token is in chrome.storage `bggToken`, never in the config folder.
- Without a token there's only the CSV export. `parseCollectionCsv` reads its `facts` (players, time, the polls, your
  edition's publishers) into the fields the details have, until details are read. Not in it: covers, plays one by one,
  designers, mechanics, categories, descriptions, box sizes, the first release's year, expansions not in the collection.
  What's built on those is hidden or explained in a line: `bggSync()` / `syncNote()` (app/bgg-sync.js).
- Years: `year` is your edition's (the collection / CSV give it; with a version chosen on BGG it's the version's), `yearFirst` the first release's (`/thing` details, never written to `year` unless it's empty). `yearText(it)` shows both. Items with details but no `yearFirst` are read again once (`needsDetails`).
- `paid.variant`: which version you have; ⑂ Variant in the capture panel / order editor. A CSV import or captured price never drops it.
- `mergeCollection` keeps one entry per BGG id; each collection entry of it (BGG lets a game be in your collection
  more than once: two editions, one owned and one previously owned) is a copy in `item.copies` (by `collid`: its
  statuses, edition with the box, private info, rating, comments). The item's `status` is any copy's, `rating` the
  highest, `paid` stays one price (the orders' item). Entries that leave the collection stay with `inCollection: false`.
- `fetchCollection`: games and expansions (`version=1&showprivate=1&stats=1`), retrying BGG's 202 queue; with
  `since` it adds `modifiedsince` (a day before the last API sync). BGG's "modified" is the status's: price, comment
  and rating edits, and removed games, only come with a complete sync (Sync's dialog: Normal / Complete;
  `merge…{ partial }` never removes). The automatic sync is a normal one. The first sync, and the first after
  `COLLECTION_VERSION` grows, is complete.
- Requests (`bgg-api.js` `paced`): one starts at least 5 s after the last one ended, whatever part of Sync they're from, as
  BGG suggests; 429, 500 and 503 (too busy) wait and try again, up to ten times.
- Credit, as BGG's API terms ask: its logo linked to it on the pages showing its data (app/components/bggCredit;
  icons/powered-by-bgg.svg and -reversed.svg, for the dark theme, are BGG's own files, unchanged: a new logo of theirs is
  put in by hand) and a line in sell offers with a fact BGG filled in (`credit.js`). Not in posts (the user's choice).
- `fetchDetails`: 20 ids per request, with `stats=1&versions=1`: weight, ranks, owners / wishing; the polls
  (best / recommended player counts – a count is best when Best has the most votes, recommended when Best +
  Recommended beat Not recommended –, suggested age, language dependence); mechanics; every edition – only the ones in
  the app's languages and your copies' are kept (`versions`), with all their languages in `languages`. A complete sync
  reads every game's details again; otherwise after 180 days, or when `DETAILS_VERSION` grows.
- Box size (`boxOf`): your copy's edition's (an owned one first), else the size most of the kept editions have. BGG
  gives inches and pounds: stored in mm and kg. It's the model template's `{{box}}` (features/models/context.js).
- Plays (`fetchPlays`, `plays.js`): 100 per page, newest first; a normal sync stops at the first page it already knows
  when the count matches BGG's total (else it reads on: a play logged with an old date, one deleted), a complete one
  reads all and drops deleted ones. Kept: date, game, quantity, length, location, the comment, whether you won and who
  played (name, username, score, colour, start position, rating, won, new) – only in bgg.json, never in posts or the
  Log. Plays kept before players were read (`lacksPlayers`) make the next normal sync read them all, once. With plays read, each game's `numplays` / `lastPlayed` come from them.
- Names: `name` is BGG's English name; your edition's name goes to `item.names[lang]`. `gameNames(lang)` (state.js)
  = BGG names overridden by games.json `names`. A BGG expansion's own name: `item.myNames[lang]`; your entry's
  `extra.names[lang]`; `itemNames(game, bggId, lang)` gives them to the description renderer.
- An expansion's game: `basesOf(it)` = your `myBaseId` (🔗 game…) else `baseIds`; use it instead of `baseIds`.
  `expansionsOf(db, id)` lists every expansion of a game (models, Buy, Sell: an expansion of two games is in both).
  What the Games page shows and counts uses family.js instead: `homeOf(db, e, here)` is the one game an expansion
  counts under (your link, else of BGG's bases the one in this tab, a game with its own row first, then the
  oldest), `countedExpansions` a game's; `otherBases` gives the **⇄ also for…** mark.
- Standalone games: ⋯ **Put under another game…** (Bought tab) sets `myBaseId` on a game; `parentOf` (one level:
  a parent can't be under another) / `standalonesOf` / `isUnder(db, g, here)`. While its parent counts in the same
  tab the game has no row (`tabGames` leaves it out, so the tab counts one game fewer); the parent's row lists it
  with its expansions indented under it, its bundles, materials and names; `gameCost` adds its parts (kind
  `standalone` for the game itself) and the Total tab's per play divides by both games' plays. In another tab it
  has its own row, with ⋯ **Back to its own row** (removes `myBaseId`). Stats counts it as an expansion and adds its
  cost and plays to its parent's (cost per play).
  CSV linking (`linkByName`): exact base-name prefix, else the one base of the series before ":"; two equally
  fitting games -> no link. Re-run at load (app/migrations.js).

## Card counts

- Kept per item, not per game: `item.cards = { at, from: "bgg" | "you", sets: [{ size, count, name?, note?, skip? }], set?,
note? }`. `sets: []`: no cards; no `cards`: not counted. `skip`: a size you don't sleeve. `set`: the BGG card set counted
  (the page's first: editions can differ). `item.sleeves` are the sleeves on it.
- BGG's API has no card counts: they're on a game's Card Sets page (`…/boardgame/<id>/<anything>/sleeves`, checked
  2026-12-29), which covers its expansions and promos. So the reader always opens the **game's** page, also for one new
  expansion, or for expansions whose game isn't on the lists read (`cardGroups`); an expansion without a game: its own.
- **Card counts…** (`gamesCards`: owned, preordered, previously owned, wishlist / want to buy, any
  together – `cardsFrom` in settings.json; the games with something not counted) or, with **Check the
  counted ones again**, all of them (the longest unchecked first: `item.cards.checked`, else `at`); or a game's Materials tab -> `startReading` -> background.js opens one tab and puts the panel in on each game's page.
  `page/cards.js` ticks the add-ons, presses Update, opens Detailed Overview and reads it (BGG lists the add-ons about half
  a second after the drawer opens, and adds them in after a
  moment: read until all are there); its one click (`press`) refuses anything but the card sets' buttons.
- The panel (`cards/cards-data.js`) shows what matches your items (BGG id, else name) and asks about wanted items the page
  lacks. What was counted before is compared in every reading (`matchReading`, `sameCards`): the same or not on the page
  (stays), or different: keep yours or take BGG's (picked at first: yours if you typed it, else BGG's). **Nothing is saved and no page opened without your click**: Save and open the next game writes both as
  `cardsRead:<time>`, which the app applies (`applyReadCards`); Skip saves nothing. The next page opens a random 5–10 (`PAGE_GAP`)
  seconds after the last one (robots.txt). What isn't saved stays uncounted: its game comes back next time, last.
- `sleeveFor`: never smaller than the card, the closest on the longer side, then the shorter. `sleevedState`: the Sleeves
  filter, over a game with its expansions and the games put under it (not your own entries).
- `item.noSleeves` (the Materials tab's tick: plastic cards) covers the game's expansions and the games put under it too,
  whenever they're added (`needsNoSleeves`, family.js): "nothing to sleeve" in the filter; the counts stay.

## Prices

- Read-only here: a purchase is edited on the Orders page (features/orders). `paid.date / url / currency / orderId` are
  copies of the item's order's (`syncPaid`, run on every save); "+ add to an order…" opens a new order with it.
- `item.paid = { price, currency, date, url?, discount?, orderId?, variant? }` on BGG items, your own entries
  `db.extras[id] = { id, baseId, name, kind: expansion | upgrade, paid }` and bundles
  `db.bundles[id] = { id, baseId, name, names, items: [{ kind, id }], paid }`. Prices are tax included.
  `effectivePrice(paid)` = price − discount − `orderDiscount` (its share of the order's discount, written by
  `syncPaid`); the Paid cell shows the full price crossed out. Shipping is the order's (features/orders/README.md).
- Tabs (`view.js TABS`): Owned / Preordered / Previously owned (exclusive; prices editable, tiles), Wishlist,
  Want to sell (overlaps Owned), Other, Universal upgrades (`extras` with `baseId: null`). Every item counts once, in
  its own status's tab; an expansion whose game is in another tab is "loose" (in the total, not the average).
- The Bought column shows the purchase date ("no date" without one); the Total column the total ("no prices yet").
  Their filters match: Bought – Without date / With date, Total – Without price / With price (and ranges: below). Without / With look at the game and everything bought for it (expansions, your entries, bundles);
  bundle members count as priced and dated (the bundle's). Both filters together find what lacks both.
- Bought tab rows: the name opens the item's BGG page (your own entries have none). The ⋯ menu: Move to another game…
  (an expansion under its game; "🔗 game…" shows only on an expansion without its game here), Back to BGG's game
  (after a move: "your link"), Set / Change the variant… (`paid.variant`, also set in the order editor / capture panel;
  empty removes it), Delete (your own entries; BGG items are never deleted – BGG decides) and Delete the bundle. Deleting
  asks in the app's dialog (`confirmModal`).
- A bundle's game (`baseId`) is the one you have that most of its items are of (family.js `gameOfBundle`; captured: the
  index lists an expansion's home first), never just BGG's first base game. One whose game isn't in your data is a
  problem, fixed by listing it under that game.
- Bundles: drag an item's grip (⠿) onto a bundle to put it in, out of one (onto another row or the header) to take it
  out; ↥ takes it out too, the bundle's + adds items not shown in this tab (shared `<g-menu-button>`).
- Materials (Settings › Materials, default currency): sleeve products (`DEFAULT_SLEEVES`: the user's Sloyca prices,
  26 Nov 2026) and filament per kg; `item.sleeves = [{ productId, count }]`; a game's insert (games-data.js
  `usedInsert`: the one picked on the Insert tab – `insertModel`, a model id or `ins:<id>` for someone else's – else
  your most recently changed model with filament, else the last of the others' printed or bought) = its filament
  grams × price per kg, or a bought one's price (what you paid, else the shop's: costs.js `materials.insertPrice`).
- Rates: NBP table A (api.nbp.pl, free, checked 2026-11-26), one request per up to 93 days; a price uses the rate of
  its purchase date (weekends / holidays: the last working day before); cached in rates.json; Settings rates
  (marked "≈") when unknown. Frankfurter (ECB) is the alternative if NBP goes away.
