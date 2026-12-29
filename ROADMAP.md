# Graal roadmap

What's planned, with the user's decisions (2026-12-28) and what was found out about each. A new session: read CLAUDE.md
first, then the README of the feature you work on (extension/features/<feature>/README.md). Remove an item here when
it's done; add notes under it as decisions are made. Only things to build belong here: testing and bug fixes don't.

## Next

### Games: sleeves and card counts

- Card counts and sizes for games, expansions and promos, gone through **per game**: a game's Card Sets page on BGG (the
  API doesn't have it) covers its expansions and promos too.
- **A guided reader**, started by the user: Graal opens the game's Card Sets page in a normal tab, ticks all its add-ons
  (Default Card Set › Add-ons › Update) and opens Detailed Overview. Its Card Totals list, per card size (some named, like
  "Organization Cards"), how many cards each item has, with notes ("including 19 cards for solo play").
- Each line is saved to the item with that name in the collection; notes are kept. Lines for items you don't have are left
  out; names that don't match are shown to pick by hand.
- **Going on**: when the page has the cards, Graal saves them and goes to the next game by itself. When it has none, or an
  item you have is missing from it, it stops: type the size and count, mark "no cards", or **Skip** (it comes back next
  time).
- One tab, a person's pace (at least 5 s between pages, robots.txt's crawl delay), never in the background, stopping at a
  bot check, carrying on later where it stopped; games already done aren't opened again. Only the page shown is read, never
  BGG's internal endpoints. (The user's decision, 2026-12-28: this is what a person would do, not the mass scraping BGG's
  terms are about.)
- Then a filter on the Games page: games without sleeves (none / partly / fully sleeved, no cards). What to buy is in
  Market: stock.

### Market: more automation in sales

- **Parcel size** worked out from the box (`boxOf`) plus room for packing, chosen in the offer's form: a new fact in
  sell/facts.js. The user can always change it; several boxes in one parcel are a suggestion only.
- **Generic, not InPost only**: carrier profiles, built in but editable, and your own (like portals.json): name, country,
  sizes (three sides, weight), prices. Built in, for Poland (sizes from the carriers' own pages):
  - InPost lockers: A / B / C, 8 / 19 / 41 × 38 × 64 cm, 25 kg.
  - DHL BOX 24/7: S / M / L, 8 / 19 / 41 × 38 × 64 cm, 25 kg.
  - DPD Pickup lockers: up to 50 × 44 × 59 cm, 20 kg (DPD gives only the largest).
- Next: a price suggested from today's new price (Price tracking), a reminder to lower an old offer.

### Market: stock

- Copies bought to resell, first: a mark and a number of copies on an order's line; an offer made from it carries the
  cost and takes copies out as they sell; profit per batch. Kept out of the collection's totals and statistics.
- Then sleeves: packs in from orders, out when a game is marked sleeved, and **what to buy**: the cards still without
  sleeves, by size, less the packs you have, in packs and money.
- Then printed inserts (a count per model). No filament stock: failed and test prints make it wrong.

### Price tracking

- **A price link per game**, pasted once for the games you follow; **Check prices** (started by you) opens each in turn, at
  a person's pace like the sleeve reader. Read by the inserts' shop reader:
  - **a PromoPlanszówki game page: one link covers about 20 shops**, grybezpradu, aleplanszowki and Allegro among them.
    The page's own data (JSON-LD) lists each shop's price, stock and shipping. To add: today the reader takes one price
    from such a list, not every shop's. Its robots.txt allows game pages (2 s between them), not `/idz-do/`, `/widget` or
    `/osadz`. It covers mostly base games, few expansions;
  - or the product's page in a shop, for what isn't there and for other countries.
- **BoardGamePrices** (free API, by BGG id, no link to paste) as a second source, best outside Poland: cached an hour, with
  a link back. Opt-in, since it tells another site which games you follow.
- Graal keeps its own history from the first check, a target price per game and an alert in the app.
- Not used: Allegro's API (closed for searching offers), Planszopedia (its terms protect the database).

### What your collection is worth: an estimate

After Price tracking, which it takes its prices from. The quick one of two (the other: Later, by real offers).

- Each owned game's lowest new price today × **a share you set** in Settings. It depends on how you treat your games: about
  80–90% when you take care of them, 40–60% when you don't; 70% to start with. A game can have its own share.
- Games without a tracked price: what you paid instead, marked as such, or left out. The total says how many games it's
  made of and how old the prices are.
- Shown as a total and per game, beside what you paid (gained / lost). Hidden by privacy, gone with Orders & prices off.
- Not the same as Settings › Prices' `sellShare` (60% of what you **paid**, a sell offer's suggested price); once this is
  there, that suggestion and Consider selling's money factor (features/sell/consider.js) should use today's value.

### Games: preorders (Gamefound)

Small, so no page of its own: a **Campaign** tab in an open preordered game on the Games page.

- The public API (help.gamefound.com/article/425) needs no key and returns a project by its name in the address, also years
  after its campaign. The order's link has that name, so there's nothing to set up.
- The tab: the campaign's dates and picture, the number of updates and comments ("2 new updates" since you last looked),
  links to the project, its updates and your pledge.
- **Refresh** (started by you) reads two pages in a tab, the way Recheck opens orders, for what the API doesn't give:
  - the project's updates page (public): each update's title, summary, date and number, so the tab lists the latest;
  - your pledge page: shipped or not, payment status, installments left.
- BackerKit: its order page shows the estimated delivery date, locked and shipped. Other pledge managers: an expected month
  you type.

### Market: campaigns that concern you (Gamefound)

- A **Campaigns** tab in the Market, beside Sell and Buy: active and upcoming campaigns from Gamefound's public API, only
  those that concern you:
  - by creators you backed (exact, from the orders' links);
  - by publishers in your collection (by name, confirmed once);
  - with a game of yours in the title (expansions, reprints).
- Not by author: the API doesn't give them. A reminder in the app at the start and before the end.
- The upcoming list is long (over 700) and few have a start date, so those say "announced". It answers in a normal browser
  but not to scripts: when the extension's request is refused, it's read from a Gamefound tab.

### Changelog of inserts and games

- Your inserts: on an update, a list of added, changed and removed files (from the published files' fingerprints), to
  edit before it goes into the post.
- Other people's inserts: what a refresh changed (files, description, profiles, photos), compared before
  `applyFetched` overwrites it.
- New expansions of your games: details are read again only after 180 days, so owned games need it more often. Promos can
  be hidden, as on Buy.

### Photo editing

- Before publishing and in offers: crop (to a site's ratio, one crop for several photos), rotate, straighten, resize,
  brightness, contrast, white balance. In the browser, no paid API. The original is never changed: the edit is saved as
  settings and applied when the photo is used. One shared component for models, offers and inserts.

### Filaments (SpoolmanDB)

- Pick the filaments you use from SpoolmanDB (free, no key: brand, name, colour, material, density, spool weight; no
  prices) into Settings › Materials, with your price.
- Which filaments a model was printed with, suggested from its 3MF: shown on the model and as a variable in the model
  template (brand, colour, material). Also better estimates: the filament's own density and price in a game's total.

### Better order capture and teaching

- **Suggestions when teaching starts**: the site profile opens with what the reader already found on the page (products,
  prices, shipping, date, total) marked and filled in; you only fix what's wrong. The same for a sale portal's form: its
  fields recognised by their labels.
- The reader, from the practice pages (`npm run orders:training-report <config folder>`; promote taught rules with
  `npm run orders:promote-rules`): shipping and dates are what it gets wrong most. First keep a product's name in the
  practice page when it's missing, so the report can say which one it means. Forum deals are conversations: old
  dates in them mislead the reader.
- **Check this page**: finds every field and says what's missing, without typing, clicking or uploading. A sale
  portal's teaching can already show or try one field; add checking all of them. The publish panel (Printables,
  MakerWorld, the forum) isn't taught – its steps are in code – so it gets its own check; choices behind menus show "not
  checked".

### Translation

- Texts: Chrome's built-in translator (free, on the computer, Polish included, Chrome 138+), as a suggestion you
  accept; never over your own words. Chrome allows it in extensions; the button hides where it's missing.
- Titles: never by themselves, only by a button, because published titles aren't translations (Wingspan is "Na
  skrzydłach"). The button offers known titles first (your edition's, BoardGamePrices'), then a machine translation.

### Models: which insert a tip came from

- A PayPal donation link can name what it's for: `…/donate/?hosted_button_id=<id>&item_name=<text>` (checked: the donation page
  shows that text as the purpose; `custom` and `item_number` showed nowhere on it). Graal makes the link by itself: you give
  yours once in Settings, and a variable in the model template (**Tip link**) adds the model's title, a short id and the
  site, like `Wingspan insert [k3f9-p]`. The donor sees it, so it reads as a normal title.
- Reading it back: PayPal's activity report (CSV) has an Item Title column; importing the file matches each tip by the id
  in brackets, the rest are "unknown". Only the amount, currency, date and that text are kept, never who paid.
- Models already published need an update to get their link. Revolut links can carry a note (undocumented); for
  buycoffee.to nothing was found: tips from both are typed in.

### Look

- **Light / dark / system switch** in Settings (today Graal follows the system).
- **Redesign**, page by page: about six font sizes and larger text, far fewer colours, less on the screen at once (less
  important things in menus), easier to read, working on small screens.

## Later

### What your collection is worth: by real offers

The precise version of the estimate (Next), from what second-hand copies really go for. Long to run, so it's semi-automatic
and done a few games at a time, like the sleeve reader.

- **Portals to look in**, yours to add and order: a search address or a search field, and what Graal reads on the results.
  Per run: **stop at the first portal that has the game**, or look in all of them and compare.
- **Teaching a portal**: where the game's name goes, and on the results an offer, its title, its price, its link. As in
  selling's teaching (features/sell/teaching.js, core/page/picker.js); first check how far reading the whole page without
  teaching gets (JSON-LD, repeated blocks with a price in them), so only the odd portal needs it.
- **Started by you**: the first game on the first portal opens in a normal tab; Graal preselects the likeliest offer (the
  title against the game's names in your languages, not an expansion or an insert, a price that isn't far off the others).
  You accept it, pick another, or **Skip** to the next portal; then the next game. It carries on later where it stopped.
- No second-hand offer on any portal: the lowest **new** price × your share, as in the estimate.
- Kept per game: the price, the portal, the date, new or used. A run can take only games without a value or with an old one.
- One tab, a person's pace, never in the background, stopping at a bot check; only the page shown is read.
- Asking prices, not what games sold for: the page says so.

### Game suggestions

- Possible, with a catalogue of our own: BGG's API can't search by mechanic or author, but the ranks file gives the ids and
  the API each game's mechanics, authors, weight, player counts and rating, 20 games a request. The top 2,000 is about 100
  requests, under 10 minutes at today's pace, refreshed rarely.
- Then: games with these mechanics, by these authors, without the ones you own, sorted by BGG's rating, to browse. No AI.
- BGG's data is for non-commercial use, with credit, and never for training AI.
- Photos: the API gives a cover (and the editions' covers), not the gallery; a link opens BGG's.

## Low priority

- **What to play**: a short survey (players, time, weight, mood) and suggestions from your own shelf, for games not played
  lately first.
- **Report a problem or an idea**: a report to copy (version, page, last error; no personal data) and a filled-in GitHub
  issue for those with an account.
- **Forum posts from the Sell page**: the forum's form filled without teaching (the publish panel's `#subject` and
  `#message`, BBCode); a changed list edits the old post.
- **Print queue**: planned prints with their filament and time added up. No spool stock.
- **More insert sites**: Thingiverse, then Thangs and Cults3D; publishing through the panel, never their APIs.
- **Phone app**: a new front end and its own way to share data; Graal's features plus logging plays (BGG documents no way
  to send plays), finding rulebooks and adding a game by its barcode (GameUPC: a barcode -> the BGG id; a key by email). A
  first step useful by itself: importing a BG Stats export.
- **IntelliJ plugin** for component templates: the very last one, as coding is done with Claude. A generated Web Types file
  would give most of it.
