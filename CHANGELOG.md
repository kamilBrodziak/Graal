# Changelog

What changed in each version of Graal. Written from extension/releases.json (`npm run changelog`): edit that, not this.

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
