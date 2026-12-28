# Stats: your games in numbers

```
tally.js         sums per key, per year (gaps filled up to now), per month (the last 12) (pure)
spending.js      purchases (every priced item: converted at its date, discount, its shipping and its order's share,
                 the order's shop), spendTotals, byShop / byKind / byCurrency, biggest (pure)
value.js         cost per play and per hour over owned games: valueTotals, valueRanking, toTarget, unplayed (pure)
play-figures.js  the plays as a whole: totals, h-index, most played, dusty, player counts, wins, places,
                 weekdays, new games per year, length against BGG's playing time (pure)
collection.js    counts, player-count fit, weight, ratings against BGG's, top categories / mechanics / designers /
                 publishers, decades, playing time, BGG ranks, insert coverage (pure)
stats-data.js    the tabs, the view state (tab, Customize, each card's mode), the cards turned off and the target per
                 play (settings.json), the figures once per data version and currency, small shapes for the cards
stats-page.js    #/stats: mounts <g-stats-page> (statsHead: the switch to Plays and Posts, features/posts)
plays-page.js    #/stats/plays (?game=<id>: only its plays): mounts <g-plays-page>
filters.js, plays-filters.js  the Plays page's filters (core/README.md › Filters) and the plays they leave, sorted
plays-data.js    the Plays page's view state (search, filters, sort, open rows) and its rows
components/      statsPage (title, ⚙ Customize, tabs), statsSpending / statsPlays / statsCollection (a tab each:
                 builds its cards), statCard (one statistic: tiles, columns, ranked lists, a value to type, its
                 switch while customizing); stats.css (the tabs' grid); playsPage (search, chips), playsTable (headers with
                 filters, rows, Show more), playRow, playDetail (an open play)
```

- Always there (games aren't a part of Graal you turn off); **Spending** only while Orders & prices is on (its tab
  goes: `TABS` in stats-data.js), the Sales card only with Selling, the Inserts card while either kind of insert is.
  Every amount goes through `priv()` (privacy).
- **A card** is an object a tab component builds in a getter, `{ id, heading, hint, note, empty, modes, mode, tiles,
cols, columns, lists, input, size }` (statCard.js says each); the words come from the tab's labels, the figures from
  the pure modules. A new statistic: a getter in its tab returning a card, listed in its `cards`; its id is what
  `statsHidden` keeps, so don't rename one.
- **Customize**: `settings.json` `statsHidden` (card ids turned off), saved at once (`saveSettings`); while
  customizing every card shows, a hidden one faded (`.card.off`). Modes (Years / Months, per play / hour…) are
  `view.modes`, kept while the app is open, not saved.
- **Costs**: a game's cost is the Games page's Total for an owned game – `gameCost` with Settings › Materials, the
  expansions you own and the Games page's Shipping switch – in your main currency. Spending's purchases count every
  price (any status: what you paid for a game you sold was spent) with their order's shipping share always.
  Sleeves and inserts are estimated from Settings › Materials, so they're in "What the money went on" only, not in
  the total.
- **Plays**: Sync's plays (`bgg.json` `plays`); before they're read, the counts come from the collection's
  `numplays` and only the h-index, Most played and Gathering dust show. Wins: plays with you among the players
  (`countsWin`: finished, and not left out of win statistics on BGG). BGG's playing time: the middle of its range (`bggMinutes`).
- **Collection**: growth by the purchase date (a bundle's when the item is in one); BGG's details (polls, weight,
  categories, ranks) only for games whose details Sync read (`detailsAt`): the cards say so.
- The game's own Stats tab (games/components/gameStats) shows the price per play and per hour and the plays to your
  target (`statsPlayTarget`).
