# Graal

A Chrome extension for board game insert makers and collectors. Write your insert listings once and publish them on
Printables, MakerWorld and the gry-planszowe.pl forum. Keep your BoardGameGeek collection with what you paid for it,
and sell games on sale portals. Everything stays on your computer: no server, no account.

**Contents:** [Setup](#setup) · [Features](#features) · [Your data](#your-data) · [Safety](#safety) ·
[Troubleshooting](#troubleshooting) · [License](#license)

## Setup

1. Download the newest `Graal-<version>.zip` from the repository's **Releases** page and unzip it (or clone the
   repository with git).
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the unzipped folder
   (in a git clone: the **`extension`** folder inside it, not the clone itself).
3. Click the Graal icon in the toolbar. The app opens in a tab.
4. Pick a **Graal folder** (where Graal keeps your data), create a **profile** (its name), choose what you'll use
   (orders and prices, selling, models) and your **models folder** (where your model folders are; Graal writes there only when you edit or convert photos).
5. Optional, in **Settings**:
   - **Your profiles**: your Printables, MakerWorld and forum names, so Graal finds your listings.
   - **BoardGameGeek**: your username and an API token for the full collection (or import BGG's CSV export
     instead: no covers, plays one by one, designers, mechanics, descriptions, box sizes or missing expansions).
   - **Languages**, **Currencies**, **Materials** (sleeves, your filaments and their prices), **Portals** (where you sell), **Delivery** (how you send, sizes and prices).
6. Click **Sync** in the sidebar to bring in your games and published listings.

To update, use **Settings › Update to <version>** (see [Updates](#updates)); in a git clone, `git pull` on `main`,
then click ↻ on Graal's card in `chrome://extensions`.

## Features

### The menu

- Every page in the sidebar has an icon; the arrow beside **Graal** collapses the menu to icons only, and back. In a
  small window it's collapsed by itself.
- **Models** holds your models, other people's and the statistics; **Market** holds **Buy** and **Sell**.

### Games (BoardGameGeek)

- Your collection in tabs (Owned, Preordered, Wishlist, Want to play…), with search, sorting and filters; the
  **Rating** column shows your rating and BGG's average (its ⋯ sorts by either). Tables keep their column headers
  in view as you scroll.
- **Filters** (beside the search) narrows the list: price, cost per play, purchase date, your and BGG's rating, plays and
  when you last played, player count (can be played, recommended, best), play time, weight, inserts, sleeves, expansions,
  mechanic, category, designer, publisher and your edition's language. Filters combine; each shows as a chip to drop.
- **Save filters…** (in **Filters**, also on Models, Orders and Plays) keeps the filters that are on under a name; **Saved
  filters** lists them, each with **Apply**. "Last year" in a saved one is always the last year.
- An open game's **General** tab: BGG's facts (players and the counts it's best with, time, age, weight,
  categories, language dependence, box size), your copies (each, when a game is in your collection more than once)
  and its editions in your languages; **Stats**: ratings, ranks and your plays, with the price per play and per hour, average time and score,
  wins and highest scores per player (won or lost together for cooperative games).
- What you paid for each game, expansion, upgrade and bundle, with totals per game. An expansion of several of your
  games counts in one game's total only, marked **⇄ also for…**.
- A standalone game (one that's also an expansion, like a game's standalone sequel) can go under its base game: ⋯
  **Put under another game…** in its **Bought** tab. It then shows in that game's row with its own expansions under
  it, counts in that game's total and as one game fewer (Stats too); ⋯ **Back to its own row** undoes it.
- **Card counts…** reads how many cards your games, expansions and promos have, and their sizes, from BGG, one game's page
  at a time, for the games you own, preordered, had or want to buy (any of them together): you check them, fill in what BGG
  doesn't have, and click to save and open the next. New expansions are picked up next time. There's a small risk that BGG
  could block an account for it, though it goes at about the speed of doing it by hand.
- It also shows what you saved before and where BGG differs now, to keep yours or take BGG's; **Check the counted ones
  again** goes through all your games that way.
- A game's **Materials** tab lists its cards by size and suggests the sleeves that fit (from **Settings › Materials**);
  **Mark as sleeved** adds them all; **No sleeves needed** is for games with plastic cards. The **Sleeves** filter finds games not sleeved, partly or fully.
- Sleeves and your insert (your model's filament, or someone else's insert printed or bought) count in a game's
  total; the **Insert** tab picks which one.
- Prices in other currencies are converted at the NBP rate of the purchase date.

### Models (your insert listings)

- One tile per model, with sorting and **Filters**: where it's published, changed since the last update, dates, downloads,
  likes, makes, game.
- A form with a live preview of each site: game, title, files, photos, numbers, description, tags.
- **Basics** reads like your listing: click the title, game or summary to change it; the title writes itself until you type
  your own (**⋯** has MakerWorld's shorter one and ALL IN).
- Expansions and upgrades are chips: click one to add a note, leave it out of this model or remove it.
- **✎** on a photo edits it: crop, rotate, straighten, brightness, contrast, warmth; the saved photo is smaller too.
- **Settings › Publishing** says what's kept: the original and a copy (same format or WebP), or WebP only, in place of
  the original.
- **Convert to WebP** (a WebP choice in Settings) does all of a model's photos, or all models', at once; sale offers have
  it too (their choice: **Settings › Portals**).
- **Tags** (end of Basics): the game and insert ones come first, then yours, as MakerWorld takes only 10 (Printables gets them
  all); remove one to let the next in.
- The line at the top says how the model stands on each site: up to date, behind your edits, or what's left to fix.
- **⋯ › Add a note** keeps a private note under the model's name; it's never published.
- Reads your model folder: print bed size, parts, plates, filament, print settings.
- Graal reads from the 3MF whether it prints with supports, and offers to fix a description that says none are needed.
- Filament marked **~** is an estimate from the 3MF, usually within a few percent.
- **Slicing and presets** (turn it on in **Settings › Features**, under My models): **Slice for exact numbers** (on a model;
  **Slice** on the Models page does all that changed) has your own Bambu Studio, OrcaSlicer or PrusaSlicer count it, on
  copies of your files. Off, filament is estimated again; what was sliced is kept. Windows only; the slicer you prefer is in **Settings › Materials**.
- Slicing runs a small script on your computer that only starts your slicers: Graal explains it first, and shows its code.
  **Settings › Materials** can keep it in your Graal folder instead of saving it for each run.
- What couldn't be sliced is listed with the slicer's reason, and **Copy**.
- **Update presets** (Models page) puts your slicer's presets, as they are now, into your 3MFs: you see what changes in each and
  untick what should stay. A summary shows the filament before and after, with **Restore**.
- **Settings › Materials** picks the printer and print settings for all of them, another filament in one's place (colours
  stay), and whether a copy of each 3MF is kept first (it is, unless you
  turn it off). **Remove backups…** there deletes all those copies.
- **Printed with**: each filament a model's 3MF prints with (with its grams) gets the closest of yours
  suggested, your preferred brand's first. Its price counts in the
  insert's cost, and the model template can name it.
- Your filaments (**Settings › Materials**) are found by name in the free SpoolmanDB list, with your price for each.
- **Duplicate** starts a new model from an existing one.
- Changes save by themselves.
- **Tips** (turn it on in **Settings › Features**, under My models): which model and site your tips came from. **Import from
  PayPal…** links to PayPal's reports, says which dates to pick and reads the downloaded file; **Add a tip…** is for the
  ones from elsewhere.

### Plans

- **Plans** (at the top of the Models page): planned updates and new inserts, posted on the forum with your models.

### Other people's models (Models › Other people's)

- Paste a link from Printables, MakerWorld or a shop on the **Other people's** tab: Graal reads its title, description,
  photos, files and print profiles (filament, time), or the shop's price.
- On a shop that doesn't let Graal in (Etsy and others), right-click the product's page › **Graal: add this insert**.
- The game and its expansions are picked from the title (change them on the insert's page); mark it **To print** /
  **Printed** or **To buy** / **Ordered** / **Have**.
- A printed insert's filament, or what a bought one cost, counts in its game's total on the **Games** page.
- **Save photos** and **Add files…** keep them in the inserts folder (**Settings › Folders**); MakerWorld's 3MF
  downloads with your MakerWorld login; **Analyze** reads the filament from the files.
- **Sync** reads the Printables and MakerWorld ones again.

### Publishing

- **Publish to…** checks that nothing is missing, opens the site's upload page, and a panel fills in the text,
  tags and files step by step.
- **Tip link** (yours goes in **Settings › Publishing**; put it in the model template with **Link**): a PayPal donation
  link says which model and site a tip came from.
- **Update on…** uploads only the files that changed and lists what to remove from the site.
- Graal never presses the site's final Publish button: you check and publish yourself.
- While you just browse a site, Graal shows only a small round button in the corner; the panel opens by itself only
  after **Publish to…** or **Update on…** (or when you click that button).

### Stats

- Your games in numbers, in three tabs: **Spending** (per year, month, shop, kind and currency; cost per play and per
  hour, best and worst value, the unplayed shelf, sales), **Plays** (over time, h-index, most played, gathering dust,
  player counts, wins, weekdays, places, length against BGG) and **Collection** (growth, player-count fit, weight,
  ratings against BGG, categories / mechanics / designers, decades, playing time, BGG ranks, inserts).
- **⚙ Customize** turns each statistic on or off; **Show all** brings them back.
- **Plays to your target**: type what a play may cost you, and see how many more plays each game needs.
- Spending shows only with **Orders & prices** on; amounts hide with privacy.
- **Plays** (the switch at the top): every play in a table to search, sort and filter (game, date, time, place, result, players…);
  open one for its players, scores and comment.
- **Posts** (the switch at the top): a month or a year as a post to copy – tick **Bought**, **Sold**, **Played** (one alone
  makes its own post), **Prices** if you want them, and for this year and the next **Waiting for** (your preorders).
- Every post comes for the forum (BBCode), Facebook (plain text) and BGG, each in the language you pick.

### Orders

- **Capture an order:** on a shop's order page, right-click → **Graal: capture this order** (or Alt+Shift+M).
  A panel reads the products and prices and matches them to your collection; check them and save.
- Bundles, discounts, shipping, tax on top and mixed currencies are handled.
- **Order discount:** items keep their full price, crossed out next to what each really cost (the discount is shared by price).
- **⊘ Exclude…** (the panel's **⋯** menu) leaves out a part of the page that isn't your order; the site profile lists what's
  left out, to show or take back. **↻** reads the page again.
- **Not completed:** tick it when something is still to be paid or added, with a note; the order waits in the **Not
  completed** tab until you **Mark as completed**.
- **Teach the reader** when a shop isn't read right, or teach a whole site's layout.
- Bought the same thing again? Tick **bought once more** on its line and both purchases are kept.
- The **Orders** page lists your orders: edit, merge, move items, paste an invoice's text, recheck all orders.
- **Settings › Prices** says how to read dates like 04/11/25 (day or month first) when a shop's page doesn't show it.

### Market: Buy

- Turn it on in **Settings › Features** (**Buying**).
- **Missing expansions**: each game you own, with the expansions BGG lists for it that you don't have yet; click a
  game to see them (a link to each on BGG, and its status when it's on your wishlist). **Hide promos** leaves out
  promo cards and packs.
- **Want to buy**: your BGG wishlist as a post to copy, grouped by priority, with your wishlist comments.

### Market: Sell

- Write an offer from your collection: a game (with its expansions, upgrades, sleeves and insert), an expansion on its
  own, one of your upgrades, or one of your insert models (what it holds and its sleeves come from the model).
- The offer follows your collection until it sells: the game's facts, your edition's language, its sleeves and how many times
  you played it; what you type yourself stays (**↺** goes back).
- **Condition** says the exact number of plays, a few, or new in shrink; without plays logged it asks you.
- An offer's **Offer** tab has it all: the price, what it sells (click a part for its language, note or price, or to leave it out),
  the condition, delivery, copies and exchange, and what's still open **Before you put it up**.
- **Description**: type straight in the finished text; what you change belongs to this offer, and **Back to the template** drops it.
- **Delivery** suggests each carrier's parcel size from the game's box, with its price; **Settings › Delivery** has the carriers you
  use (InPost, Orlen, DPD, DHL, GLS, UPS, FedEx, or your own), their sizes and prices.
- Copies: how many you sell, **Unlimited** when you can get or make more, **Made to order** with the days it takes.
- Where it's listed is on top of the offer; **Record a sale…** (there and in the list) notes how many sold and for how much, and
  can end the offer, and **Correct** changes or removes a sale.
- A preview for each portal (OLX, Allegro Lokalnie, Vinted, the forum…) with **Copy**.
- **Teach** a portal's "new offer" form once, then **Put up on…** fills it in for you.
- A **list post** with all your offers in one post.
- **Consider selling**: your games scored by how much speaks for selling them – how long since you played (at your own
  pace), your rating, the money in them, the player counts you play – and why. **⚙ What counts** sets how much each one
  matters and which games are never suggested; **Keep** hides a game for a year.

### Market: Sales

- What your sales brought and what you gained or lost against what you paid, per year. Copies your offers sold are there by
  themselves; **Record a sale…** adds one without an offer, also of a game you previously owned
  (the ones without a sale yet are suggested first).
- Say what went with it and how many: untick what you kept (the insert or the sleeves too), sell one of
  your three sets of coins.
- Your own upgrades and expansions move to **Previously owned** on the Games page when they're sold (BGG does it for its
  games).
- **Games › Previously owned** shows under a game's total what it sold for and what you gained or lost; **Filters › Sale**
  finds the ones sold at a gain, at a loss or without a sale recorded.
- What it cost you comes from your orders: copies you had at once at their average price, a game bought again after its
  sale at its new one. The insert and sleeves add theirs (**Settings › Materials**).

### Templates

- **Model template**: the description of your listings as sections of rich text – a variable is a pill with its
  name (**+ Variable**), **↻ Repeat** and **? Only if** are boxes you set in their header, and a site can get **its own
  version** of a section (the forum's in Polish). **Titles** sets the listing's and the forum post's title (e.g.
  `Inserts by <your name> - {{game}}`); **Inputs** are what you fill in on each model (on its Description tab).
- `{{box}}` is the game's box size from BGG (your edition's); a line using it is left out when BGG has none.
- On a model's Description tab each section is its finished text, ready to type in: your own lines, features and values
  are kept as yours, **+ Line** puts back a template's line you took out, and **⋯ › Show the fields** lists them one by one.
- Reword the template's own text and the section is marked **edited**: it's this model's from then on (on that site, when
  the site has its own version), and **↺ Back to the template** undoes it.
- Models made with the old, versioned template were moved to it when Graal updated; a copy of them is in the profile's
  `backups/before-section-templates/`.
- **Sell template** and **List post template**: what your sale offers say, and several offers in one post – sections
  of rich text like the model template's, each with a **Polish version** and a portal's own; **For offers** picks the
  kinds of offer (game, expansion, accessories, insert) a section is for; **Portals** sets their text style and titles.
- An offer with the game's facts or description from BGG ends with a line naming BoardGameGeek as the source.
- Delivery in both is the carriers of **Settings › Delivery**, so a new price needs no change in the template.
- **Month summary**, **Year summary** and **Want to buy** templates: what those posts say, in each language.
- Sell templates and offers from before were moved when Graal updated; a copy is in the profile's
  `backups/before-sell-section-templates/`.

### Languages

- Write in English, add translations (Polish to start with) for any text.
- Each site gets its own language (e.g. the forum in Polish).

### Profiles

- Each **profile** has its own collection, models, offers, settings and models folder, kept in its own folder inside
  the Graal folder (`profiles/<name>`); the exchange rates are shared.
- The sidebar's last button, with the profile's name, opens another profile, or **New profile…** (it starts empty, as on the first
  start). Graal opens on the **Games** page of the profile you used last.
- **Settings › Folders** renames the profile (its folder too), deletes it (its folder goes to the Graal folder's
  `trash/`, from where you can move it back) or changes the Graal folder.

### Look

- **Settings › Look**: light, dark or as your system – for Graal's panels on other sites and the forum editor too.

### Parts of Graal and privacy

- **Settings › Features** (the first tab) turns off what you don't use: **Orders & prices**, **Selling**, **My
  models** (inserts you design: publishing, plans) and **Other people's inserts** (ones you print or buy) – each on its
  own –, and turns on **Buying** and **Tips** (off at first). Its pages, settings and columns go away; nothing is deleted, and turning it on again
  brings everything back.
- **Privacy** (there, or the button with an eye in the sidebar) hides what you paid, the totals and your orders, e.g.
  when you share your screen. Your data doesn't change.

### Rich editor on forums

- Turn it on in **Settings › Features**, then right-click a forum page › **Graal: use the rich editor on this forum**:
  its message boxes (new topics, replies, private messages, your signature) get a rich text editor instead of the
  BBCode buttons. Only phpBB forums are supported for now.
- Beside it, your post **As you type** or **As on the forum** (the forum's own preview).
- Only the forum's own tags, sizes and smilies are offered; typing **@** suggests names to mention.
- What's used less (pictures, media, lists, code, the forum's own tags) is under **More**.
- Typing **/** at a line's start or after a space lists what the toolbar has (**/sp** for a spoiler); a "/" inside your text
  stays text.
- Word-processor keys: Ctrl+B / I / U (on the word the caret is in), Ctrl+K for a link, Tab / Shift+Tab in a list;
  `1. ` or `- ` at a line's start makes a list, and a typed `:D` becomes the forum's smiley.
- With the caret in a link, a small box under it opens, changes or removes it, and can name it after its page's title
  (also in Graal's own text editors). A click on a picture opens the same box: open, change its address or link, remove.
- **Picture** takes an address or, on forums with the Postimages button, files from your computer (in Postimages' own
  window); they go where your cursor is. A picture's box can replace it with another file.
- Pasting keeps bold, italic, links and lists; copying gives other editors the formatting and plain boxes the BBCode.
- A click on a quote's, spoiler's or code's heading selects all of it, to copy, cut or delete it whole; the arrows put
  the caret beside one that's first or last: type there, Enter adds an empty line, Backspace / Delete take one away.
- The preview scrolls along with the editor.
- **Forum editor** brings back the forum's own BBCode box and buttons; **← Graal's editor** above them returns.
- Typing inside a tag that names a member (such as `[user]`) offers the forum's names, as **@** does.
- In the previews a video shows as its picture with a play button (click it to watch).
- Replying with a quote puts a long quoted post in a spoiler inside the quote (Settings › Features: over how many characters, 1500 at first).
- Tags it doesn't know stay as written; **Teach these** checks them with the forum.

### Sync and Log

- **Sync** updates your BGG collection and plays, your listings' links and dates and the other people's inserts you
  added; it can run by itself weekly or monthly.
- Reading BGG needs your username and an API token; without them it asks for your collection's CSV export.
- With them it asks first: **Normal sync** (only what changed on BGG – quick) or **Complete sync** (everything again, including
  games you removed on BGG and price or comment edits).
- When it's done, click a step (such as **BoardGameGeek collection**) to see exactly what was synced.
- Point at **Sync** in the sidebar to see when it last ran.
- **Log** (at the bottom of **Settings**' tabs) shows what Graal did on its own; items that need a look are counted on
  **Settings** in the sidebar.
- **Tip** (above **Sync**): if Graal saves you time, leave its author a tip through buycoffee.to (BLIK), Revolut
  or PayPal.

### Updates

- **Settings** shows Graal's version (top right) and looks for a newer release once a day.
- **Update to <version>** shows what's new and installs it; Graal starts again on the page you were on. The
  first time, pick Graal's folder (the one you loaded in `chrome://extensions`).
- After an update, **What's new** lists the changes; anything you need to do is also listed in the **Log**.

## Your data

- Everything is stored as plain files in your Graal folder, a folder per profile: back it up, or move it to another
  computer or a synced folder (change it in **Settings › Folders**).
- Graal backs up all your data by itself, a ZIP file each time: **Settings › Backups** lists them, **Restore** puts one
  back (what you have now is backed up first), **Back up now** makes one. Photos and 3D files aren't in them.
- Changes made elsewhere (another tab, an edit by hand, a sync) are merged, never lost.
- Game data comes from BoardGameGeek: **Powered by BGG** at the foot of the pages that show it.
- Your BGG token stays in the browser (one per profile), never in the folder.
- Updating Graal never touches your Graal folder.

## Safety

- Graal never presses a site's final Publish / Submit button; the forum editor only asks the forum for previews,
  a few at a time.
- Naming a link after its page reads that one page, without your sign-in there, only when you click for it.
- On shops it only reads products (names, descriptions, photos, prices) and order dates: never your address, and it
  clicks nothing.
- What it does on its own (a scheduled Sync, applying captured orders, data clean-ups) is listed in the **Log**.
- Updates come only from the project's GitHub releases; looking for one sends nothing about you.

## Troubleshooting

- **"Manifest file is missing"**: you picked the Graal folder; choose the `extension` folder inside it.
- **"Allow access" after a restart**: Chrome asks again for your folders; click it (or pick _Allow on every
  visit_).
- **Graal asks for a profile when it opens**: the profile's folder was moved or renamed outside Graal; open one of
  the profiles listed, or rename it back.
- **A shop isn't read right**: fix it in the capture panel and teach the reader; **Why?** shows how it read the
  page.
- **A game you removed or a price you changed on BGG still shows**: run **Sync** and pick **Complete sync**.
- **Slicing doesn't start**: reload Graal in `chrome://extensions` if it says so; if Chrome asks whether to keep `graal-slice.bat`, choose **Keep**; it's Graal's own small
  script, removed when it's done.
- **A publish step can't find its field**: the site changed; fill that field by hand.
- **Update says the folder isn't Graal's**: pick the folder you loaded in `chrome://extensions` (the one with
  `manifest.json`).
- **Orders, Market or Models (or one of its tabs) is gone from the sidebar**: its part is turned off; turn it on in **Settings ›
  Features**.
- **Prices show •••**: privacy is on; click **Privacy** in the sidebar.
- **The forum editor isn't there**: turn it on in **Settings › Features** and recognise the forum again (right-click
  its page); **Forum editor** shows the text as the forum gets it.
- **Something in the forum editor doesn't work**: **Forum editor** gives you the forum's own box back for that post.
- **Updating a git clone**: run `git pull` on `main` instead of **Update to…** (it would overwrite the clone's
  files).
- **Something else is wrong, or you have an idea**: open an issue on GitHub (it's public: leave out personal details).

## For developers

Pull requests are welcome: see [CONTRIBUTING.md](.github/CONTRIBUTING.md), [CLAUDE.md](CLAUDE.md) and the README in each `extension/features/<feature>/` folder.

## License

Personal use only: you may use and modify Graal for yourself; distributing, publishing or selling it (or a
modified version) isn't allowed without permission. See [LICENSE](LICENSE).
