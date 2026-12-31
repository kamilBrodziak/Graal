# Changelog

What changed in each version of Graal. Written from extension/releases.json (`npm run changelog`): edit that, not this.

## 2.1 – 2026-12-31

### ⚠ Action needed

- Check the condition in the offers you have up: "Complete, components counted" is off until you tick it
- Check Settings › Delivery: which carriers you use, and their prices

### New

- Settings › Delivery: carriers with their parcel sizes and prices, and your own; an offer gets the size its box needs
- Orders: mark one as Not completed when something is still to be paid or added; it has its own tab
- Capture panel: Exclude… leaves out a part of the page that isn't your order, and ↻ reads the page again
- Settings › Currencies: how to read dates like 04/11/25, day or month first

### Changed

- A simpler offer page with three tabs: Offer, Description (type straight in the finished text) and Photos
- Offers follow your collection until they sell: the game's facts, language, sleeves and number of plays; what you type yourself stays
- An order's discount belongs to the order: items keep their full price, and each one's share goes by what it cost
- Powered by BGG is shown on the pages with BoardGameGeek's data, and an offer with its facts names it as the source
- Sync asks BGG at a calmer pace, so it can take a little longer

### Fixed

- Orders from planszove.pl, Shopify shops, Rebel, Libristo, PledgeManager and BackerKit are read right: prices, discounts, delivery and dates
- Order lines match your games better, and recommendations on a page aren't taken for products
- Sync waits and tries again when BGG is too busy (error 500) instead of stopping

## 2.0 – 2026-12-31

### ⚠ Action needed

- Look over your templates, models and sale offers: they move to the new section templates by themselves (a copy stays in your profile's backups folder), and the old template versions and Upgrade are gone
- The first ↻ Sync reads all your plays again, now with players, scores and comments, so it takes longer
- No BGG token? Import your collection's CSV again: Graal reads more from it now

### New

- A Filters panel on Games, Orders, Plays and Models: price, dates, ratings, plays, players, time, weight, sleeves and more, with sets of filters you can save
- Card counts…: how many cards your games have and their sizes, read from BGG page by page, with the sleeves that fit
- Stats › Plays: every play in a table with search and filters; a game's Stats tab shows wins and scores per player
- Posts from your data: a month, a year and what you want to buy, for the forum, Facebook and BGG
- Market › Sell › Consider selling: which of your games to think about selling, and why
- Market › Sales: what each sale brought, and what you gained or lost, also for games sold without an offer
- Forum editor: a box under links and pictures to open, change or remove them; a link can be named after its page
- Forum editor: pictures from your computer through the forum's Postimages window go where your cursor is, and can be replaced
- Forum editor: type / at a line's start or after a space for a list of what you can insert
- Forum editor: a click on the heading of a quote, spoiler or code selects all of it
- Templates are sections of rich text, with variables as pills and a site's own version of a section; a model or offer can have its own text
- Photos: crop, rotate, straighten and adjust them, and convert them to WebP
- Settings › Materials: the filaments you print with, counted in every cost and estimate
- Slicing and presets (Windows; turn it on in Settings › Features): exact grams from Bambu Studio, OrcaSlicer or PrusaSlicer, and presets updated in your 3MFs. Graal's new permissions for downloads, processor and memory are only for this
- Models › Tips (turn it on in Settings › Features): which model and site a tip came from
- Backups are one ZIP of all your data, listed in Settings › Backups with Restore
- Settings › Look: light, dark or as the system
- A standalone game can go under its base game, in one row and one total

### Changed

- A new menu with icons that collapses: Models holds yours, other people's and statistics, Market holds buying and selling, the Log is in Settings
- Without a BGG token more works from the CSV (players, time, age, language, publisher), and what needs the token is hidden or says so
- A simpler model page: the texts are edited as they'll look, in fewer tabs, and supports are read from the 3MF
- Forum editor: a shorter toolbar, with what's used less under More, and a preview that scrolls level with your text
- A click on a finished Sync step shows exactly what changed
- An expansion that fits several of your games counts in one game's total only

### Fixed

- A change made while a save was being written is no longer undone
- Gamefound pledges: a free gift no longer hides the bundle, and new items are saved to the project's game
- A bundle of expansions goes with the edition of the game you have; ones saved before move by themselves
- Orders are found by Polish names too
- Unfinished plays no longer count in your wins

## 1.0 – 2026-12-17

### ⚠ Action needed

- Before opening Graal again: close it and move your data from the Graal folder into profiles/<your name>/ inside it (leave rates.json where it is), then open Graal and pick that profile
- The first ↻ Sync after updating reads your whole BGG collection, every game's details and your plays again: it takes a few minutes
- To show the game's box size in your own model template, add a line like **Box:** {{box}} to its Supports section

### New

- Profiles: each with its own collection, models and settings, in its own folder; switch or create one from the sidebar, rename or delete it in Settings › Folders
- Settings › Features: turn Orders & prices, Selling, Buying, Models and My models on or off – a part turned off is hidden, never deleted
- Privacy mode (the sidebar's 👁): hides what you paid, totals and your orders, e.g. when sharing your screen
- Stats page: Spending, Plays and Collection in numbers – cost per play and per hour, the unplayed shelf, h-index, gathering dust, player-count fit, BGG ranks and more; ⚙ Customize turns each statistic on or off
- Plays to your target: type what a play may cost you and see how many more plays each game needs (also on a game's Stats tab, with the price per hour)
- Inserts page: add other people's inserts by their link from Printables, MakerWorld or a shop (or right-click a shop's page); a printed or bought insert counts in its game's total
- Buy page (turn on Buying in Settings › Features): the expansions of the games you own that you don't have yet
- Sync from BGG is Normal (only what changed, quick) or Complete (everything again); it reads your plays, ratings, ranks and each game's details
- Games: a Rating column, a Want to play tab, the General tab (players, time, weight, box size, your copies, editions) and the Stats tab (ratings, ranks, your plays, price per play)
- Sell: offer types – an expansion on its own, an insert, accessories – with their own sections; how many copies you sell, unlimited or made to order
- {{box}} in the model template: the game's box size from BGG

### Changed

- A game in your BGG collection more than once keeps each copy, so owned and previously owned no longer lose one
- New offer searches what the offer type sells, and offer descriptions are tidier (one-line sections after their heading)
- Teaching a portal: the category can differ per offer type

### Fixed

- The game search's hint in a new offer showed "[search_game]"
- The Sync dialog's choices wrap instead of scrolling sideways

## 0.3 – 2026-12-12

### New

- A rich text editor on phpBB forums (Settings › Features): turn it on, then right-click a forum and choose to use it there
- Write with bold, lists, quotes, spoilers, links, pictures, videos, colours, sizes and smileys as you'll see them; Ctrl+B / I / U / K, Tab for a nested list, "1. " or "- " starts a list, ":D" becomes a smiley
- Beside the editor, your post As you type or As on the forum (the forum's own preview), following your scrolling
- @names and member tags such as [user] suggest the forum's users as you type
- Replying with a quote puts a long quoted post in a spoiler (over 1500 characters at first; Settings › Features)
- Copy and paste keep the formatting between editors; Forum editor gives you the forum's own box back at any time

### Changed

- The publishing panel opens by itself only after Publish to… or Update on…; while you just browse a site, only its small corner button shows

## 0.2 – 2026-12-12

### New

- A Tip button in the sidebar, above ↻ Sync: leave Graal's author a tip through buycoffee.to (BLIK), Revolut or PayPal

### Changed

- MyGrail is now called Graal: your config folder and data stay as they are

## 0.1 – 2026-12-12

### New

- The first numbered version: insert listings and publishing, your games and what you paid, orders, selling
- Settings shows Graal's version and offers an update when there's a newer one
- After an update, What's new says what changed, and the Log lists anything you need to do
