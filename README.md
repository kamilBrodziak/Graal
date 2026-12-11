# MyGrail

A Chrome extension for board game insert makers and collectors. Write your insert listings once and publish them on
Printables, MakerWorld and the gry-planszowe.pl forum. Keep your BoardGameGeek collection with what you paid for it,
and sell games on sale portals. Everything stays on your computer: no server, no account.

**Contents:** [Setup](#setup) · [Features](#features) · [Your data](#your-data) · [Safety](#safety) ·
[Troubleshooting](#troubleshooting) · [License](#license)

## Setup

1. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the **`extension`**
   folder inside MyGrail (not MyGrail itself).
2. Click the MyGrail icon in the toolbar. The app opens in a tab.
3. Pick a **config folder** (where MyGrail keeps your data) and your **models folder** (where your model folders
   are; only read).
4. Optional, in **Settings**:
   - **Your profiles**: your Printables, MakerWorld and forum names, so MyGrail finds your listings.
   - **BoardGameGeek**: your username and an API token for the full collection (or import BGG's CSV export
     instead).
   - **Languages**, **Currencies**, **Materials** (sleeves, filament price), **Portals** (where you sell).
5. Click **↻ Sync** in the sidebar to bring in your games and published listings.

After an update, click ↻ on MyGrail's card in `chrome://extensions`.

## Features

### Models (your insert listings)

- One tile per model, with sorting and filters (where it's published, changed since the last update…).
- A form with a live preview of each site: game, title, files, photos, numbers, description, tags.
- Reads your model folder: print bed size, parts, plates, filament, print settings.
- **Duplicate** starts a new model from an existing one.
- Changes save by themselves.

### Publishing

- **Publish to…** checks that nothing is missing, opens the site's upload page, and a panel fills in the text,
  tags and files step by step.
- **Update on…** uploads only the files that changed and lists what to remove from the site.
- MyGrail never presses the site's final Publish button: you check and publish yourself.

### Templates

- **Model template**: the shared description of your listings (sections, items, variables, titles – including the
  forum post title, e.g. `Inserts by <your name> - {{game}}`). Models keep their template version until you click
  **Upgrade**.
- **Sell template** and **List post template**: what your sale offers say, and several offers in one post.

### Languages

- Write in English, add translations (Polish to start with) for any text.
- Each site gets its own language (e.g. the forum in Polish).

### Plans

- Planned updates and new inserts, posted on the forum with your models.

### Games (BoardGameGeek)

- Your collection in tabs (Owned, Preordered, Wishlist…), with search, sorting and filters.
- What you paid for each game, expansion, upgrade and bundle, with totals per game.
- Sleeves and your insert's filament count in a game's total.
- Prices in other currencies are converted at the NBP rate of the purchase date.

### Orders

- **Capture an order:** on a shop's order page, right-click → **MyGrail: capture this order** (or Alt+Shift+M).
  A panel reads the products and prices and matches them to your collection; check them and save.
- Bundles, discounts, shipping, tax on top and mixed currencies are handled.
- **Teach the reader** when a shop isn't read right, or teach a whole site's layout.
- The **Orders** page lists your orders: edit, merge, move items, paste an invoice's text, recheck all orders.

### Sell

- Write an offer from your collection: the game, its expansions, upgrades, sleeves and insert.
- A preview for each portal (OLX, Allegro Lokalnie, Vinted, the forum…) with **Copy**.
- **Teach** a portal's "new offer" form once, then **Put up on…** fills it in for you.
- A **list post** with all your offers in one post.

### Sync and Log

- **↻ Sync** updates your BGG collection and your listings' links and dates; it can run by itself weekly or
  monthly.
- **Log** shows what MyGrail did on its own; items that need a look are counted in the sidebar.

## Your data

- Everything is stored as plain files in your config folder: back it up, or move it to another computer or a
  synced folder (change it in **Settings**).
- Earlier versions of each file are kept in `backups/`; copy one back to undo.
- Changes made elsewhere (another tab, an edit by hand, a sync) are merged, never lost.
- Your BGG token stays in the browser, never in the folder.

## Safety

- MyGrail never presses a site's final Publish / Submit button.
- On shops it only reads product names, prices and dates: never your address, and it clicks nothing.
- What it does on its own (a scheduled Sync, applying captured orders, data clean-ups) is listed in the **Log**.

## Troubleshooting

- **"Manifest file is missing"**: you picked the MyGrail folder; choose the `extension` folder inside it.
- **"Allow access" after a restart**: Chrome asks again for your folders; click it (or pick _Allow on every
  visit_).
- **A shop isn't read right**: fix it in the capture panel and teach the reader; **Why?** shows how it read the
  page.
- **A publish step can't find its field**: the site changed; fill that field by hand.

## For developers

See [CLAUDE.md](CLAUDE.md) and the README in each `extension/features/<feature>/` folder.

## License

Personal use only: you may use and modify MyGrail for yourself; distributing, publishing or selling it (or a
modified version) isn't allowed without permission. See [LICENSE](LICENSE).
