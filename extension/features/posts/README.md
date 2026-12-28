# Posts: your games as a post to copy

A month or a year (what you bought, sold, played; what you're waiting for) on Stats › Posts (`#/stats/posts`), and what
you want to buy on Market › Buy › Want to buy. A post is written from your data each time it's shown: nothing of it is
saved and it can't be edited in Graal – change its template, or the text where you post it.

```
period.js      a month ("2026-03") or a year ("2026"): the one before, the usual one, the ones to pick, the parts each can have (pure)
figures.js     what happened: boughtIn, soldIn, playedIn, waitingFor, wanted (pure)
scope.js       the templates' variables (MONTH_VARS, YEAR_VARS, WANT_VARS) and their values in a language: periodScope, wantScope (pure)
words.js       the words Graal puts in itself (the parts in a title, the want list's groups), in the post's language
defaults.js    the templates they start with (month, year, want), English with a Polish version
render.js      PLACES (forum: BBCode, Facebook: plain text, BGG: its own markup), renderPost (pure)
samples.js     the made-up collection the template page previews
posts-data.js  the view state, what's kept in settings.json (`postParts`, `postPrices`, `postLangs`), the post
posts-page.js  #/stats/posts: mounts <g-posts-page>
components/    postsPage (month or year, what's in it, prices), postView (a post for a place: preview, code, Copy; also on the Buy page)
```

- **Templates** are section templates (features/templates: `#/templates/month`, `/year`, `/want`), saved to
  `templates/sections/<kind>.json` with your first change; until then the default is used. They have no inputs.
- **A part not ticked** (or with nothing in it) has empty variables: its section, its lines and its word in the title go
  by themselves (engine/fill.js tidy-up rules). So one tick makes a post about one thing; there's no template per part.
- **Bought** goes by the day you paid (a bundle's for its items). A **preorder** is an item in your collection neither
  owned nor previously owned; your own upgrades follow their game. A bundle's price is only in the total.
- **Waiting for**: preordered, or paid for and not here yet. It's about now, so only this year's post and the next
  year's (where it's all there is) can have it.
- **Sold**: the sales noted on your offers (Sell). BGG has no date for "previously owned".
- **Played**: BGG's plays; a game is new when its first play ever is in the period. Players and places aren't in posts.
- **Want to buy**: BGG's Wishlist and Want to buy, grouped by priority, without "Don't buy this" and what you own, owned
  or preordered. `note` is the wishlist comment (public on BGG); the private comment is never read.
- **Prices** are off until you turn them on, and gone with privacy. Bought needs Orders & prices on, Sold needs Selling.
- **BGG**: only markup that's sure to work – bold, italic, underline, `[url]`, `[thing=id]`; lists are lines with a
  bullet, and `<` is replaced (BGG drops the text after it).
