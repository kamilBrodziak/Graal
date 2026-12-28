# Buy: what's missing from your collection

```
missing.js     missingExpansions (owned games -> the expansions you don't have), isPromo, findMissing (the search) (pure)
promos.json    the words that make an expansion a promo
buy-data.js    the tabs, the view state (tab, search, open rows, kept while the app is open), the rows per data version
buy-page.js    #/buy: mounts <g-buy-page>
components/    buyPage (the Market's head and its Buy | Sell switch: features/sell marketHead; tabs, find bar, the rows), buyRow (a game; open: its missing expansions)
```

- A part of Graal (Settings › Features: **Buying**, `settings.features.buy`), **off** until turned on – it came after
  the switches, so settings saved before them don't turn it on (app/features.js `FEATURE_DEFAULTS`).
- Tabs like the Games page's (`TABS` in buy-data.js, labels `tab_<id>` in buyPage.labels.json): Missing expansions, and
  Want to buy (your wishlist as a post: features/posts).

## Missing expansions

- Games: BGG items of type game with `status.own` (preordered or previously owned games aren't yours yet / any more).
- Their expansions: `expansionsOf(db, id)` (games/bgg.js) – the game's BGG details (`expansionLinks`, read by ↻ Sync's
  details step) plus the collection's expansions linked to it (`basesOf`: your 🔗 link wins, so an expansion moved to
  another game shows there). Missing = not owned and not preordered (`isOwned`); one in your collection (wishlist,
  previously owned) shows its status badges.
- **Hide promos** (settings.json `buyHidePromos`): leaves out expansions with a word of `promos.json` in their name
  (`isPromo`: "Promo", "Promos", "Promotional", the Polish ones). BGG's links carry only an id and a name, so the
  name is all there is to go by; a new word goes in promos.json.
- An owned game whose details weren't read yet (`detailsAt` empty) has no known expansions: the page says how many.
- Nothing is fetched here: what's listed is what bgg.json already holds.
