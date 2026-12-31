# Graal roadmap

What's planned, with the user's decisions (2026-12-28) and what was found out about each. A new session: read CLAUDE.md
first, then the README of the feature you work on (extension/features/<feature>/README.md). Remove an item here when
it's done; add notes under it as decisions are made. Only things to build belong here: testing and bug fixes don't.

## Next

### BGG updates

- **Graal's own token, through a proxy**: nobody has to register an application on BGG and paste a token to use Graal. A small
  server of ours holds one token for everyone, keeps answers for a while and limits requests. Wanted in the near future.
  - Where: a **Cloudflare Worker** on its free plan (100,000 requests a day, then it stops rather than bills), the token its
    secret. Not Vercel's free plan: non-commercial only, and tips may count. Not the token inside the extension: the repository
    and the ZIP are public.
  - **No domain for now** (decided 2026-12-31): a request the Worker refuses still counts, so a flood can pause Sync until
    00:00 UTC. A domain lets Cloudflare stop it before the Worker: only if refused requests regularly take half of the day's.
  - A pass, got by itself at the first Sync with a BGG username: Cloudflare's bot check (Turnstile) on a page of the Worker's,
    shown inside Graal if that works, else in a tab that closes itself. Signed, renewed while it's used, for one username's
    collection and plays and any game's details; a few new ones a day for an address.
  - Limits, as the Worker's settings (changed without updating Graal): one request to BGG every 5 seconds for everyone together
    and 15,000 a day to start with (BGG publishes no numbers: ask in the application), 300 a day for a pass. Sync says when it
    waits its turn, or when it works again.
  - Only Graal's three reads (`/collection`, `/thing`, `/plays`), no logs of them. Game details are kept for a week, someone's
    collection or plays never. (Cloudflare's Cache API does nothing on a free workers.dev address.)
  - Your own token stays as a choice, without the proxy. No BGG password or cookies go through it.
  - Order: the application on BGG; a test Worker (the bot check inside Graal, the queue and counters on the free plan); the
    Worker; Graal's side. Tested with a made-up BGG only.
  - README's "no server" and the token field in Settings › Accounts change with it.

### Market: more automation in sales

- Carriers are in Settings › Delivery (features/sell/README.md). Left: the parcel size as a fact for a portal's form
  (sell/facts.js), FedEx's prices (its calculator needs an account).
- Next: a price suggested from today's new price (Price tracking), a reminder to lower an old offer.

### Setup: your country

- **Why**: someone in another country shouldn't get what only makes sense in Poland (its portals, carriers, currency).
- Setup asks which country you're in and fills in Graal's defaults from it. The answer itself isn't saved: only the settings it
  filled in are, and each can be changed later.
- Poland: the Polish portals (OLX, Allegro Lokalnie, gry-planszowe.pl) and what goes with them on, PLN, the Polish carriers and
  their prices, 23% tax on shipping. Another country: those off, its own currency, tax and date order.
- **The language is asked apart, never taken from the country**: someone Polish living in England may want Graal in Polish. It sets
  the app's language and the languages of your texts; the country sets the rest.
- More languages for the app itself, besides English and Polish: a few popular ones (German, French, Spanish first?), each a set of
  labels (<name>.labels.json; a text missing in one shows in English), and the default templates' texts in them.
- What goes by country gets it in the built-in lists (portals, carriers, shops), so adding a country is data, not code.
- For popular countries: carriers with sizes and prices, and whatever else is easy to find.
- No migration: everyone using Graal right now is in Poland, so what they have stays as it is.

### Market: selling a bundle

- One sale (and one offer) of several games, each with any of its expansions, upgrades, insert and sleeves, with **one price for
  all**. Today a sale is of one game and what goes with it.
- **The price is split in proportion to what each game cost you** with the things that went with it: one that cost 800 PLN and
  one that cost 200 PLN, sold together for 800 PLN, sold for 800 / 1000 × 800 = 640 PLN and 200 / 1000 × 800 = 160 PLN. The
  shares add up to the price (the rounding goes to the largest).
- So each game has its own sale price and gain or loss on Market › Sales and on Games › Previously owned.
- To decide: a game whose cost isn't known (no share to work out: type its part of the price, or leave its gain unknown).

### Market: stock

- Copies bought to resell, first: a mark and a number of copies on an order's line; an offer made from it carries the
  cost and takes copies out as they sell; profit per batch. Kept out of the collection's totals and statistics.
- Then sleeves: packs in from orders, out when a game is marked sleeved. A **Sleeves** view of its own (maybe a tab in Stock)
  shows, from the card counts and the sleeves in Settings › Materials:
  - **What needs sleeving**: the games, expansions and promos with cards not sleeved yet, or only partly, by card size, and
    whether the sleeves you have are enough for each. Games marked No sleeves needed and sizes you don't sleeve are left out;
    ones whose cards aren't counted yet are listed apart, so the totals don't look complete when they aren't.
  - **What's missing**: the sleeves to buy for those games, by size: the cards less the sleeves you have, in packs and money.
  - **What's running low**: the sleeves you have little of, with a switch **before / after sleeving**: what you have now, or
    what would be left once everything that needs sleeving is sleeved.
  - **Preordered games too** (a tick): whether what you have is enough for them as well, and what to buy before they come.
  - To decide: what counts as low (one number, or one per size), and which games get the sleeves first when there aren't
    enough for all.
- Then printed inserts (a count per model). No filament stock: failed and test prints make it wrong.

### Other people's inserts: what your own have

- **The same filament figures**: grams by filament from their 3MF (the estimate `~`, then **Slice**), and **Update presets** for them.
  Today an insert's 3MF is read for an estimate only; slicing and presets work on your models (features/slicing, features/presets
  take models: `files.threeMf`, `modelDir`). An insert's files are in the inserts folder: the same two need its folder and record.
- **Their presets aren't yours**: a downloaded 3MF names its author's printer and presets, so an update there means picking yours
  for each (presetMap by insert, or "always my …"), and another bed size has to be handled: today such a file keeps its printer.
- **Fetch as much as can be had**, to investigate: per site, what its API or its page (the reader, started by you) gives of the files,
  print profiles, filament and time. Downloading: only what the site lets a signed-in user download, with your click.
- **A 3MF made from STL / STEP files**, to investigate, for inserts that come without one: the slicers installed can do it
  without a window (load STLs, arrange, your presets, save a 3MF), so no code of ours has to lay out plates. To find out: STEP
  in each slicer's command line, how many of each part (`x4` in names), which way up.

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

### Stats: earnings

- What you earned in one place, on the Stats page: sales (Market › Sales) and tips (Models › Tips) together, over time and against
  what you spent.
- Posts' **Sold** part has only your offers' sales: the ones recorded without an offer too.

### Translation

- Texts: Chrome's built-in translator (free, on the computer, Polish included, Chrome 138+), as a suggestion you
  accept; never over your own words. Chrome allows it in extensions; the button hides where it's missing.
- Titles: never by themselves, only by a button, because published titles aren't translations (Wingspan is "Na
  skrzydłach"). The button offers known titles first (your edition's, BoardGamePrices'), then a machine translation.

### Look

- **Redesign**, page by page: less on the screen at once (less important things in menus), easier to read, working on
  small screens. The shared colours, font sizes and spaces are done (docs/design-tokens.md).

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
- **A photo a site refuses**: when an upload fails or a photo is over a site's limit (format, file size, dimensions), a
  suggestion with a button: send it as WebP, smaller or in lower quality, for this upload only. Your files stay as they
  are. The sites' limits have to be found out first.
- **Print queue**: planned prints with their filament and time added up. No spool stock.
- **More insert sites**: Thingiverse, then Thangs and Cults3D; publishing through the panel, never their APIs.
- **Phone app**: a new front end and its own way to share data; Graal's features plus logging plays (BGG documents no way
  to send plays), finding rulebooks and adding a game by its barcode (GameUPC: a barcode -> the BGG id; a key by email). A
  first step useful by itself: importing a BG Stats export.
- **IntelliJ plugin** for component templates: the very last one, as coding is done with Claude. A generated Web Types file
  would give most of it.
