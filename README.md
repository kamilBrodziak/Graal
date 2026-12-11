# MyGrail

A Chrome extension for writing, keeping and publishing board game insert listings on Printables and MakerWorld. Everything runs inside the extension: no server, no API keys, no accounts.

## Install

1. `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose the **`MyGrail\extension`** folder (e.g. `D:\Repositories\MyGrail\extension`).
   - Not `MyGrail` itself: `manifest.json` lives in `extension\`. Picking the parent gives _"Manifest file is missing or unreadable"_.
   - After pulling changes, click the reload ↻ icon on the extension's card.
2. Click the MyGrail icon in the toolbar. It opens the app in a tab.
3. First run: pick a **config folder** (e.g. `D:\3dPrints\_MyGrail`) and your **models folder** (e.g. `D:\3dPrints`).
   - The config folder holds all your data as plain files (see below), so you can back it up and nothing is lost if the browser is reset.
   - The models folder is only read. It's the default place to pick model folders from, and must not be the config folder itself.
   - MyGrail's own data (models, templates, thumbnails) always goes to the config folder, whichever folders your models' files are in.
   - After a browser restart Chrome asks for folder access again. Click **Allow access**, and pick _Allow on every visit_ if Chrome offers it.

## What's in the config folder

```
settings.json              your Printables id, MakerWorld handle, BGG username, publish page addresses, site languages, currency and rates
rates.json                 exchange rates (NBP) per purchase date, fetched once each
bgg.json                   your BGG collection (games, expansions, statuses, details, English + your edition names, prices) and your own expansions / upgrades
orders.json                your orders: shop, date, shipping, total and what was in each (captured or typed)
games.json                 expansion lists and translated names per game (shared by all models of that game)
plans.json                 your plans: future updates and new inserts (Plans page)
templates/model/v1.json …   description template versions (older copies kept them in templates/: moved by themselves)
templates/sell/v1.json …    sell offer template versions
templates/list/v1.json …    list post template versions (several offers in one post)
portals.json               your changes to the sale portals, and your own portals (Settings › Portals)
sell.json                  your sell offers (the Sell page): what each sells, its price, photos folder, listings, sold
models/<id>.json           one file per model
thumbs/<id>.jpg            tile pictures
trash/                     deleted models (move a file back to models/ to restore it)
shops.json                 site profiles taught in the order capture panel
training/                  practice pages from captured orders (no personal details), for improving the reader
backups/                   earlier versions of the files above
logs/                      what MyGrail did (the Log page)
rules/orders.json          (optional) your additions to the order reader's rules
```

To use another folder (another computer, a cloud-synced folder), change it in **Settings**. The models in that folder load immediately.

**Backups and the log:** before a file is overwritten, the previous version is kept in `backups/<file>/` (at most every 10 minutes, the newest 30) – copy one back to undo. **Log** in the top bar lists what MyGrail did on its own: captured orders added, changes merged, data clean-ups, rechecks, fixes. Saves that would write broken data are refused (the file stays as it was).

Saving never overwrites changes made elsewhere: if a file changed since MyGrail read it (another MyGrail tab, an edit by hand, a sync), both sets of changes are kept and you get a notice; where both changed the same value, the open tab's wins.

## Using it

### Models

The start page shows every model as a tile: cover photo, title, version, when it was published, updated on a site and last modified in MyGrail, and where it's published.

- **Sort**: Last modified (in MyGrail), Last published, Last updated on a site, Created, Title.
- **Filters**: on Printables / MakerWorld / both / only one / posted on the forum / not on the forum yet / not published; **Changed since the last site update** (edited after its last publish or update); **Older template**.

### Sync

**↻ Sync** (bottom of the sidebar) does three things and shows a report at the end:

1. **Games from BoardGameGeek**: your whole collection (the Games page sorts it into tabs). With a BGG API token (Settings) it fetches them; without one it asks for your collection's CSV export, or you can skip this step. Games keep BGG's English name; your edition's name (e.g. _Zaginiona wyspa Arnak_) is kept as the Polish name, and searching works in both. Prices you paid come along from the CSV when you filled them in on BGG.
2. **Game names**: models and plans that used a Polish name get the English one (the Polish one stays as the translation).
3. **Printables and MakerWorld**: links and first published / last updated dates for every model (matched by the site's id, else by title, Polish letters included), plus MakerWorld's 3MF profile id (your own profile, never one someone else added to your design). Listings that don't match a model are listed. If one site doesn't answer, the other is still read.

"Last synced" next to the button says when it last ran. In **Settings › Sync** it can run by itself when the app opens: once a week or once a month (default: never, only when you click). The automatic run asks nothing (no CSV question) and sums up in a message; click ↻ Sync for the full report.

### Editing a model

The form is on the left and a live preview is on the right (Printables, MakerWorld, Forum, raw HTML or raw BBCode). Changes save automatically.

The form is split into tabs: **Basics**, **Files & photos**, **Numbers**, **Description** (with links to each section at the top) and **Tags & notes**. **Find a setting…** (or Ctrl+K) searches every label, item and value on all tabs. Picking a result opens its tab, scrolls to it and highlights it. The Template page works the same way (**Title & variables**, **Sections**).

- **Basics**
  - **Game** comes first. Typing any word of the name ("Puerto" or "Rico") suggests games from your BGG collection, each with its status (Owned, Previously owned, Wishlist…). **Owned only** hides the rest. Any name is accepted, BGG or not.
  - The **title** is generated from the template's title pattern (see Template), e.g. "Hegemony + 2 exp. Insert / Organizer". The **ALL IN** switch makes it "Barrage ALL IN Insert / Organizer", however many expansions are ticked. Switch on **Custom title** to write your own. Models made before this option keep their titles.
  - The title has a MakerWorld counter (50 characters). When it's too long, the field gets a yellow outline and the automatically shortened MakerWorld title is shown next to it (with an _edit_ link for your own).
  - The game name drives the tags and the shared expansion list.
- **Files**
  - A model without a folder gets the models folder's subfolder that matches its game picked automatically (e.g. game "Lost Ruins of Arnak" → folder `Lost Ruins Of Arnak`). If two folders fit equally ("… Big Box" and "… Deluxe"), nothing is picked.
  - Choose the model folder from the list (folders in the models folder), or **Browse…** to any folder on your computer. Browse opens in the models folder. `photos` and `stl` folders and the 3MF are picked automatically; change them if needed.
  - A folder outside the models folder is remembered by this browser. After a restart it may show **Allow access**; on another computer, pick it again with Browse….
  - `sell` folders and `*_sell.3mf` are never offered.
  - **Other file sets** add any combination of photos, STL and 3MF (e.g. _Version 1.0_).
  - Reading the files fills in the minimum print bed (biggest part, rotated parts taken from the 3MF plates), number of printed parts (`_x4` counts 4), plates and print settings.
  - It also warns when STL names and 3MF objects don't match, e.g. `Cover_x3` vs `Cover_x4`.
  - When you open a model whose folder changed since its files were read (files added, changed or removed), they're read again by themselves; numbers you typed stay. Publishing from an out-of-date read is refused, because the description would name the old files: click **Re-read files**, check the text, then publish.
  - Numbers you type yourself are kept when files are read again.
- **Photos**: drag to reorder; the first one is the cover. ✕ leaves a photo out. MakerWorld gets the first 16.
- **Numbers & variables**: filament grams (from a sliced 3MF when you Analyze the folder; otherwise estimated from the STLs and the 3MF's print settings, marked ≈ – slice and save the 3MF, or type the figure, for the exact one), bed, parts, plates, settings, plus template variables like sleeve thickness.
- **Description sections** (from the template):
  - Each section can be switched off.
  - List sections have the template's items as checkboxes. Items marked **auto** switch on by themselves when a file name matches; for example the joints instruction appears only when a file is called `…Joint…`.
  - **✎** next to an item changes its text for this model only (variables still work). **↺ template text** goes back to the template's wording. If a later template version drops that item, **Upgrade** keeps your text as a custom item.
  - **+ Add item** adds this model's own points. Write `**bold**`, `*italic*`, `[link](https://…)`, and start lines with `- ` for sub-points.
  - The expansion name field suggests the game's expansions from BGG, with their status (**Owned only** filter next to it). Any name works here too.
  - **Supports** lists the game's expansions with a checkbox each, plus an optional description for this model (rendered `**Name** – description`). **Add** takes a name and an optional description and puts the expansion on the game's list.
  - How expansions appear is set in **Template** on the expansions slot. With a group line such as `**Expansions**` they become sub-points of that one item. With an empty group line each expansion is its own item.
  - **What's included**: **Generate from STL names** makes one feature per holder, with its covers, shelves and variants attached (`_` → spaces, `_x2` / `_OPTIONAL` removed). Rename, describe, reorder, hide, merge or delete them.
  - **Updates**: **Minor update** / **Major update** add the next version (1.1, 2.0…) with today's date.
- **Tags**: generated from the game name (all its variants) plus common insert tags. ✕ removes one, and you can add your own. Printables gets `_` instead of spaces; MakerWorld is capped at 50.
- **Duplicate** copies a model as the start of a new one (e.g. a Big Box edition).

### Languages

Everything is written in English first. Any text can also have a translation in each language you set up in **Settings → Languages** (Polski to start with; add any other from the list or by its code, rename or remove them – a removed language's translations stay in your files and come back when you add it again).

- **EN | PL** at the top of a model, the template and the plans switches which language the text fields edit. In PL the fields show your Polish text, with the English as the grey placeholder; an empty field uses the English and is outlined in yellow. Numbers, files, tags and switches are shared by every language.
- Template texts (items, headings, section texts, variable defaults) are translated once for every model. In a model, a template text without a translation shows a small "Polski text for the template" field right under it; what you type there is saved into the template (no Save click, no new template version). Only texts that the current preview's site actually gets ask for a translation.
- **✎** on an item in PL changes that item's Polish text for this model only, like in English.
- A game's name in another language (e.g. _Władca Pierścieni: Pojedynek o Śródziemie_) comes from your BGG edition when it's in that language; otherwise (or to change it) set it on the **Games** page (a game's **Names** tab, ✎), in a model's Basics or on the Plans page. It's used by every model and plan of that game.
- **Settings → Languages** picks each site's language (default: Printables and MakerWorld English, Forum Polski). Clicking a preview tab switches the form to that site's language, and **Publish** always uses it.

### Publish checks

**Publish to …** first switches to that site's preview and language and checks what's missing: game, title, the model folder (Printables, MakerWorld), the Printables / MakerWorld links (Forum), and every text that would go out untranslated. If anything is missing, a red list appears above the preview, the fields are outlined in red, and the first one is opened and scrolled to. Click an entry to jump to it (template texts not shown in the model open the Template page, plan texts the Plans page). The list updates as you fix things. The yellow "N texts aren't in Polski yet" box under the preview shows the same list while you work.

### Forum (gry-planszowe.pl)

A forum post is the same model and template, rendered as BBCode:

- Template sections have **Show on: Printables / MakerWorld / Forum** switches, and **Spoiler on the forum** to put a section in `[spoiler]`.
- Forum-only section kinds: **links** (the model's MakerWorld and Printables links, one per line) and **plans** (your open plans from the Plans page, either updates or new inserts, without the plan for the posted game). **+ Forum sections** in the template adds a forum intro, the links, both plans lists (in spoilers) and a closing line, all forum only. After that, choose which other sections go to the forum and save; models then need **Upgrade**.
- The post title comes from the template's **Forum post title** pattern: `Inserty - {{game}}` in Polish (`{{expansions}}` and `{{title}}` work too).
- Headings are `[b]…[/b]`, lists `[list][*]…[/list]`. The forum has no `[hr]`, so sections are separated by a blank line.
- Pictures are not added yet: use the forum's own "Add image to post" link.

### Plans

The **Plans** page lists what you plan to do: **Updates of existing inserts** and **New inserts**. Each plan has a game (suggested from your BGG collection and your models), a description, an optional _when_, and a **done** switch (done plans aren't posted). ↑ ↓ set the order they're posted in. The page opens in the forum's language; texts are translatable like everything else.

### Games (BoardGameGeek)

Tabs **Owned**, **Preordered** and **Previously owned**, each with tiles: the most expensive game (with all its expansions and upgrades), the average game and the total. Also **Wishlist** (with Want to buy), **Want to sell** (BGG's "for trade"; these games are also in Owned, with their prices shown read-only and their own tiles) and **Other** (any other status); prices are shown only in the first three. Every game, expansion, upgrade and bundle you bought belongs to an **order** (see Orders below), which holds where and when you bought it; an open game's **Bought** tab shows its price (tax included, after any discount), date, its order (opens it on the Orders page, where it's edited) and **shop**. An item without a price has **+ add to an order…**: a new order with it. Its **variant** (which version you have, e.g. "Gamefound Edition", ⑂ Variant in the order editor) is shown next to its name. **Sleeves and inserts:** in an open game's **Materials** tab, **+ sleeves** next to the game or an expansion adds a row – which sleeves and how many (several rows for different card sizes); it costs the share of packs you use (120 sleeves from a 100-pack at 8,95 zł = 10,74 zł). A game you made an insert for shows it too: the model's filament grams × your price per kg. The **Insert** tab shows that model with its picture, filament, cost and where it's published, and the game's other models (**use for the cost** picks another). Both count in the game's total; the **Sleeves** / **Inserts** switches in the **View** menu hide them and leave them out of the totals. The sleeve products (brand, name, size, thickness in microns, pack size and price; your Sloyca list to start with) and the filament price are in **Settings → Materials**, in your default currency. An expansion that isn't under its game (BGG doesn't say, or two games fit, like the two This War of Mine) has **🔗 game…** in its Bought tab: search the game it belongs to and it moves there (**↺** undoes it); your link always wins. Every item counts in exactly one tab, its own status's: a preordered expansion of a game you own is listed and counted in **Preordered** (under "Expansions whose game is in another tab"), not under the game in **Owned**. The **Bought** column's filter (something without a price / without a purchase date / either / everything priced and dated) looks at each game and its expansions, upgrades and bundles; the row says how many of its items have no price. The **Universal upgrades** tab holds things for no game in particular (sleeves, card holders…); every model can pick them as upgrades.

**Capture an order from a shop:** on the shop's order page, right-click → **MyGrail: capture this order** (or Alt+Shift+M). A panel reads the products, quantities, prices, discount, shipping, total and order date, and matches each product to your games and expansions (Polish names too; shop words like "(przedsprzedaż)" are ignored). Check every line: change what it saves as, add a product as a new expansion or upgrade of a game, or as a universal upgrade, or untick it to skip it; ⌖ next to a value picks it from the page; **+ Add a line** adds one it missed (it opens the search of your collection; type its name and price). **Saves as** is one search: type a letter or more and it shows up to three of your games with their expansions and your upgrades, plus **＋ New expansion of …** / **＋ New upgrade of …** under each game and **＋ New universal upgrade** – one pick sets both what it is and its game. A line saved to something you have shows no name field (the page's words are under its head); only a new item asks for its own name. A rule you teach reads the page again and keeps the lines you added. Shipping and the order's discount are split equally over the saved lines; tax a shop adds on top (Gamefound) goes into the price, shipping's tax too. Save, and the panel writes the prices (with the page as the order link) straight into MyGrail's files – the first time Chrome may ask to allow the config folder. If it can't (hover the status line to see why), MyGrail adds them when it's next open. A price that's already set is only replaced when you tick it. A misspelt or untranslated name still finds its expansion (a clearly close one is preselected); the search finds anything you have in any language, and a game's name finds its expansions and upgrades too ("odin coins"). A Gamefound line with "show products (8)" is offered as a **bundle**: its products are its items. **+ Add a bundle** makes one yourself (one price for several things): give it a name, then **＋ add an item**, or drag other lines onto it – their price, tax and currency are kept out of sight, and **↥** takes an item out as its own line again, as it was. A bundle has no game to choose: it's the one most of its items belong to. Recommendation blocks ("Other users added", "Polecane"…) and a pledge's subtotal aren't read as products. Drag the panel by its header when it covers the page.

**Site profiles (when a shop isn't read well):** in the capture panel, **＋ Teach this site** (later **✎ Edit site profile**) and pick on the page, with ⌖, where that site shows a product's name and price (optionally quantity, tax, the name in Polish, the bundle's name, a second product so it sees how products repeat, products inside a bundle) and the order's total, shipping, tax, discount and date. **Test this layout** shows what it reads; **Save profile** uses it from then on for every order page on that site. Anything you don't pick is still read the default way. When some order pages of the site look different, add a **fallback layout**: layouts are tried in order. **Reading with** at the top of the panel says what came from the profile and lets you switch to the default reader. Profiles are saved in `shops.json` in your config folder.

**The capture panel** opens wide (drag its header to move it, its bottom-right corner to resize it; it reopens the same size and place on every shop, and ↺ next to × resets it). It lists the order and its products on the left; click one to check it on the right (what it saves as, its price, and for a new item its game and name). **Total paid** is only a check: it turns green when the products (minus the order's discount) plus shipping add up to it, without the lines you skipped. Gamefound shows shipping without tax: tick **+ 23% tax on shipping** (the rate is in Settings › Currencies, the tax of the country it's delivered to). An order paid in more than one currency (rare): ⋯ › **Mixed currencies** gives each line, the shipping and the order's discount a small currency select; the totals convert them to the order's currency at your rates (Settings › Currencies), and each item keeps the currency it was paid in.

**Variants and names:** a product's variant ("Polish, Sundrop" on Gamefound) is read with it. Only the English name shows; the small ⑂ adds a line where you choose **Variant** or **Name in Polski** (or another language) and type or pick (⌖) its text; × removes it.

**Capturing an order again** (or one you saved before by hand with its order link): the panel says "Saved before" and preselects those items; they keep their price unless you tick "replace", but a missing date or link is filled in. A pledge's collapsed "show products" list is opened automatically. One listing, two things ("Undertow + Unbreakable")? **+ Add a bundle** and drag the line into it. **+ Add a line** for a deal made in a forum message: type its name and price.

**When an order reads wrong:** fix it in the panel, and it offers to **teach the reader**: a value you pick with ⌖ under a label it didn't know ("Frakt:" as shipping), or a section you skipped completely ("Polecane dla Ciebie"), shows up under "Teach the reader" – **This shop** or **All shops** adds it to your rules and reads the page again. **⊘ Not the order…** lets you click a heading on the page whose products aren't yours. Each saved order also keeps a practice page (`training/` in the config folder, no personal details) so the reader can be improved later. **Why?** in the panel's top bar shows how it read the page – for each product, total, skipped section and correction, the rule and phrase behind it. Most mistakes are a missing or wrong phrase: add yours in the config folder's `rules/orders.json` (same shape as the built-in files in `extension/features/orders/rules/`, described in their README), e.g. `{ "summary": { "labels": { "shipping": ["frakt"] } } }`; a phrase starting with `!` removes a built-in one. MyGrail picks it up when it's next opened.

**Recheck all orders** (Orders page): opens every order link in a background tab, reads it the way the capture panel does and lists what differs from what you saved – prices (**use the page's price**), items, totals, missing dates (**Fill N missing dates**). A page it can't read says why: a sign-in page (sign in, then **Retry the N not readable**), a link that moved, a page that's gone. Each order has **open** and **retry**. Chrome asks once for access to those shops' sites.

**Problems:** the Orders page marks orders with no date, items without a price, another currency, shipping not set (an order split from another) or a total that doesn't add up – **Problems only** lists just those. On the Games page a **⚠ Problems** tab appears when something in your data can't be shown (an upgrade whose game is gone, a bundle or order pointing at a missing item, an item in two orders), each with a fix. The **Insert** column's filter **No insert yet** lists games you have no model for.

**Orders:** the **Orders** page lists what you bought together: each order with its link, date, shipping and items. It's the one place where a purchase is edited: **✎** opens the **order editor** (the capture panel, inside MyGrail): the link, a name (an order without a link: a gift, a fair), date, currency, total, shipping and discount, and its lines – what each one is (search your collection, or a new upgrade / expansion), its price, tax on top (**23%** ticks it in from the price), variant; bundles with their items, editable the same way (**+ Add a bundle**, drag lines onto one); **Mixed currencies** for an order paid in several. Removing a line removes that item's price; deleting an order removes its items' prices. **+ New order** starts an empty one; **Paste text (PDF)…** reads text copied from an invoice or e-mail (products, quantities, prices, shipping, total, date) into it for you to check. Bought together but saved apart? **Move to…** moves an item to another order, **Merge into…** joins two orders (shipping added). Shipping belongs to the order, not to a game: the Games page leaves it out unless you turn on **Shipping** in its **View** menu, which shows each item's equal share of its order's shipping (read-only) and counts it in the totals.

**Bundles:** one price and purchase date for several things of a game (a pledge, a big-box deal). Add one under a game (**Bundle** in the add form, or from the order capture), its products are read from the page (on Gamefound, open "show products" first): each is matched to what you have or becomes a new upgrade / expansion of the game, all editable, with **＋ add an item** for anything missed; it's counted once with its game, and its items show "in <bundle>" and need no price of their own. The panel only reads product names, prices and dates – not your address – and never clicks anything on the shop. Expansions and upgrades have names per language too (✎, or when adding one); a model's Supports list uses them in that language. Each game's row shows its total with everything, and its **Total** tab what that's made of (base game, expansions, upgrades, bundles, sleeves, insert, with shares), the discounts and shipping in it, per play, and how it compares with the tab's average game; under a price in another currency is its value in the currency picked at the top. Prices are converted with the **NBP average rate of the purchase date** (the Polish central bank's official rate; weekends and holidays use the last working day before; no date = today's rate). Rates are fetched automatically from api.nbp.pl and kept in `rates.json`, so each date is fetched only once. Until a rate is known (or offline), the rates in Settings are used and the amount shows "≈". **Settings → Currencies**: which currencies you use, the default one (new prices and totals), automatic rates on/off, and the fallback rates. In a game's Bought tab you can add your own expansions (not on BGG) and **upgrades** (playmat, metal coins, deluxe tokens…).

The **Games** page lists your BGG collection as a table, one row per game: cover, name and year, your names for it, designer and publisher, status, when it was bought, ✓ when you have an insert for it, and its total. Click a column's name to sort by it (the Game column's **⋯** sorts by name, year, plays or designer) and its funnel to filter; filters combine and show as chips (× removes one). Click a row to open it: a big cover with its names and people, and the tabs **Bought**, **Materials**, **Insert**, **Names** and **Total**. **Collapse all** closes them. **+ New model for this game** (Insert tab) starts a new model for it.

Two ways to fill it. Fetching or importing again updates the same games instead of adding duplicates.

- **API token (full details):** BGG's XML API needs a token. Register a free app at [boardgamegeek.com/using_the_xml_api](https://boardgamegeek.com/using_the_xml_api), put your BGG username and the token in **Settings → BoardGameGeek**, then click **↻ Refresh from BGG** on the Games page. It reads your collection, then the details (designers, publishers, players, play time, age, categories, which game an expansion belongs to, all of a game's expansions) for games it hasn't seen yet. It goes slowly on purpose (BGG's rate limit), so the first run takes about a minute per 200 games. Later runs are quick. Nothing is fetched until you click.
- **CSV export (no token):** on BGG export your collection as CSV, then **Import CSV…** on the Games page. The export has statuses and years but no pictures, designers or publishers. Expansions are matched to their game by name ("Puerto Rico: …" goes under Puerto Rico).

The collection is saved as `bgg.json` in the config folder. The token stays in this browser only.

### Sell

**Sell** in the sidebar lists your offers: **For sale** (each with its price and the portals it's listed on, or "Not listed yet"), **Sold**, and **List post**. You write an offer here first, then put it up on the portals.

- **New offer**: pick a game from your collection (or type a name; games you marked _Want to sell_ on BGG come first, then by name) and what you sell – the game with what comes with it, upgrades / accessories only, or the insert only. The offer starts filled in from your collection: the game, the expansions you own (not preordered ones), your own upgrades, the sleeves you set for them on the Games page, your insert model for it and the game's facts from BGG.
- **An offer's page** is laid out like a model's: tabs on the left (What it sells · Price · Description · Photos · Listings), the form, and the preview. It holds what it sells (items with a language, note and own price; only as a set; all in; sleeves; inserts), the price (an amount and a currency – your first portal's to begin with – with what you paid beside it; a portal set to another currency gets it converted at today's rate, rounded), exchange, the game's facts, the sell template's sections for this offer (switch one off, tick the condition, give a delivery its price), your own notes, the **photos** (a folder, like a model's photos: drag into the upload order, ✕ leaves one out), its **listings** (the address on each portal once it's up) and **Sold** (when, for how much). The preview beside it shows the offer as each portal gets it, with **Copy**. Every change is saved by itself.
- **List post**: every offer still for sale in one post, as the List post template makes it, per portal, with Copy. Sold offers drop out.

### Templates

**Templates** in the sidebar has three tiles: the **Model template** (your listings' descriptions, below), the **Sell template** (your offers on sale portals) and the **List post template** (several offers in one post).

#### Sell template

What an offer on a sale portal says, written once: **What's included** (the game with its expansions, upgrades and accessories grouped under it – or only accessories, or only an insert), **Condition** (phrases each offer ticks), **Sleeves**, **Insert** (with its link), **About the game** (lines from the game's BGG facts; a line whose value is missing is left out), **Price** (negotiable, cheaper together), **Delivery** (methods with prices; personal pickup with its places), **Payment**, **Exchange** (none / open / with a top-up / for games from your wishlist) and your own text and list sections.

- **Titles**: a pattern for each kind of offer (a game, accessories, an insert). When a title is longer than the portal allows, the expansions become " + 2 exp.", then the sleeves and the insert are left out, then it's cut.
- **Portals** tab: the **text style** for portals that take plain text (headings in capitals, plain or underlined; the sections' icons; the bullet), and per portal its own style, its own titles and which sections it gets. A section the portal's own form already asks for (a price field, the condition) is left out there by itself; on a portal that handles delivery, each delivery method is kept, shown without its price, or left out (its rule).
- A portal set to several languages gets the description once per language, with a line like `— Polski —` before each.
- The preview shows made-up offers (a game, accessories, an insert) on each portal you sell on, with the title's length against the portal's limit. **Copy** copies the title and the description.
- **Versions**: changes are saved to the latest version; **+ New version** starts the next one as a copy (to compare two versions of your offers).

#### List post template

For the forum's sale topic or a Facebook group: several offers in one post, a short line each, instead of a post per game. It works like the sell template (the same tabs, portals, translations, versions and preview), with its own sections:

- **Offers** (Na sprzedaż): an item per offer still for sale – the game and its price (`**{{game}}** – {{total}}`), and under it a group for each thing it has: **Dodatki**, **Ulepszenia**, **Akcesoria**, **Insert** with their names under them, and **Wystawione na** with a link to the offer on each portal it's listed on (`[{{portal}}]({{url}})`; not the portal the post goes to). A group's heading is a field of the section; empty, its names go straight under the game. A sold offer is left out of the post.
- The texts every offer shares: an intro and a closing line, **Delivery**, **Payment**, **Exchange** (taken from the sell template's to start with), and lists of your own.
- **Titles**: the post's title, `Sprzedam: {{games}}` (the games still for sale) – and a short one, `Sprzedam gry ({{count}})`, used when the portal's title limit is near.
- The preview shows a made-up post: a game listed on three portals, one on OLX, an insert not listed anywhere yet, and upgrades already sold (left out). Sell › List post shows the real one, from your offers still for sale.

**Settings → Portals** lists the sale portals (gry-planszowe.pl's Giełda, OLX, Allegro Lokalnie, Vinted, Facebook groups, eBay, BGG Marketplace, and any you add): whether you sell there, the format it takes, its languages, title and description limits, the currency its posts show prices in (empty: your main currency), what its own form asks for and whether it handles delivery. **Teach…** shows MyGrail how the portal's "new offer" form is filled in (the Sell page will use it):

- It needs the portal's "new offer" page in its settings. Chrome asks once for access to the portal's pages; the page opens in a new tab with the teaching panel. Log in there first if the portal asks: the panel comes back on every page of that tab.
- Click **⌖ Pick**, then the field on the page: the title, the description, the photos (the file field, or the area you'd drop photos on), the price, the condition, the category. The click doesn't reach the page, so picking a button never presses it. **Try** puts a sample in (text typed in, a made-up picture for the photos, a list's option chosen: the answer, the made-up game's choice for a game fact, or the first option; a category chosen step by step: "Sport i Hobby › Gry planszowe"; it never presses the publishing button) so you see it lands right; ◎ shows where a field is.
- A form on several screens (OLX: the title and category first, the rest after **Next**): pick the screen's **next** button, click it on the page yourself, then pick the next screen's fields under **Screen 2**. Fields that appear only once another is answered (a category's own fields) go after it: **↑ ↓** set the order a fill goes through them.
- The form's other fields that get the same answer every time (a parcel size, "private person", the delivery switch): add them under **To pick** with a name and what they are (typed, a list, a checkbox), pick them, then write their answer. The category gets its answer too (e.g. "Gry planszowe").
- **The game's facts** a form asks for (OLX's Gry planszowe: Liczba graczy, Czas gry, Wiek, Wydawca, Rodzaj): pick them under **The game's facts**, open the field's list on the page, then **⟳ Options**. Each offer chooses from those options by the game's facts on BoardGameGeek (2–4 players → "2-4 graczy"); the panel shows what a made-up game would get. Its answer is used when nothing fits (e.g. "Inny").
- A choice can be a row of buttons (OLX's **Używane / Nowe**): pick one of them, and the row is kept. OLX's **Zamienię** means exchange only, so leave it: your note on exchanges stays in the description.
- Some portals first offer to continue an unfinished offer (OLX): pick its **start over** button while it shows (reload the page to see it). A fill always starts a new offer.
- Pick **the button that publishes** too: it's only recorded, so a fill knows where the form ends – MyGrail never presses it, and refuses it as a "next" button.
- **Put up on…** (an offer's page; Sell › List post for the list post): the portal's "new offer" page opens with the fill panel. **Fill this screen** puts the offer in – title, description, price (in the portal's currency), photos from the offer's folder in your order, the condition (used unless it's in shrink), the game's facts, your fixed answers; on OLX it starts a new offer and never picks **Zamienię** – then **Next** goes to the form's next screen. It never presses the button that publishes: look the form over and publish it yourself. When the tab reaches your new offer's page (each built-in portal knows its address), the listing is recorded on the offer; otherwise **This page's address** + **Note the address**.
- **Save**: Settings → Portals shows it taught (or what's still missing), and a title / description limit the form has (its maxlength, or a counter like "23/150") becomes the portal's limit when you haven't set one. **Forget what's taught** starts over.

#### Model template

A live preview with sample data (Printables, MakerWorld, Forum, HTML or BBCode) sits next to the form and updates as you type. Its Forum tab uses your real plans.

**Titles** at the top sets the pattern for generated titles: `{{game}}` is the game; `{{expansions}}` becomes ` + 2 exp.` when the model has expansions ticked, nothing when it has none, or ` ALL IN` when the model's ALL IN switch is on. Like the rest of the template, a changed pattern reaches a model when you **Upgrade** it.

The template saves automatically. The first change to a version that models use makes a new version; models keep theirs until you click **Upgrade** in them.

**Upgrades**: the Supports section can have an upgrades slot (**+ Upgrades slot**), like expansions: the model ticks the game's upgrades, each with an optional description.

**Template** edits the shared text: sections, items, defaults, variables (`{{name}}`, `{{name?}}` for optional) and the **auto** rule (regex on file names) of each item.

Saving a template that models already use creates a new version. Those models keep rendering with their version until you click **Upgrade** in the model, so old listings never change by surprise. Changing only translations never creates a new version: they're saved in place and copied to older versions wherever the English text is the same.

### Import

Open it from **Settings → Your profiles → Import published models…**.
**Import** reads your public Printables listings (and MakerWorld links and dates, matched by title) once, and turns them into models on the current template:

- recognised notes and instructions become ticked items;
- filament, bed size, settings, sleeves, expansions, features and updates are picked up;
- anything else becomes a custom item, or goes into the model's private notes.

Check each imported model, pick its folder if it wasn't matched, and click **Re-read files**. A listing counts as imported before only when a model is already linked to it; a new one always gets its own model (two listings with the same title don't overwrite each other, nor a model you wrote yourself).

### Publish and update

A model already on a site shows **Update on …** instead of **Publish to …**: it opens the site's edit page, and only new or changed files are uploaded (by content – a file that keeps its name but changed counts as changed). The panel lists what to replace or remove on the site. For models published before MyGrail recorded their files, it reads the site's file list and compares: a file in your folder that's newer than the site's upload of it has changed (the same size doesn't prove it's unchanged – moving a hole keeps an STL's size, so a newer file of the same size is marked "maybe only re-exported" and you can untick it in the panel); files only in your folder are new, files only on the site are listed for removal, and a file that moved into a folder (e.g. the old version into **Version 1**, an extra file set) is listed as a move. After the first update through the panel the comparison is by content and exact. **Files on the sites** in the model's Files tab shows the same comparison; **Mark as on …** tells MyGrail the site has exactly the folder's files. On MakerWorld the 3MF has its own edit page: the panel has a button for it.

The panel knows which page it's on:

- **New page** (Printables' new model, MakerWorld's upload, the forum's reply form): the model you clicked Publish for, or a list of models that aren't on that site yet.
- **Edit page**: it recognises the model and prepares the update by itself. If Chrome wants a click to read your folders, a MyGrail tab opens briefly to prepare it and brings you back.
- **Any other page**: just a small **MG** button. Opened, it lists your models on that site with **Edit** buttons. On your forum topic it also has **Find my posts**: it scans the posts on the page, links each model to the first post about it and takes later posts as its updates (set your forum user name in Settings to count only yours).
- When you click the site's own **Publish / Update / Wyślij** and the site takes you off the form, MyGrail records the date (and Printables' and the forum's address) on the model. If the site saves but stays on the form, press **It's saved – record it** in the panel; if it showed an error, nothing is recorded. MakerWorld's address is looked up in your listings a moment later (or with the next Sync), along with its 3MF profile.

**Publish to Printables / MakerWorld / Forum** checks the model (see Publish checks), collects the text, tags and files in that site's language, opens the site's upload page (for the forum: the reply form of your topic), and shows a MyGrail panel in the bottom-right corner:

- Each step (files, photos, text, tags, category, licence, AI = No, visibility, MakerWorld's "publish 3MF") has a **Fill** button that reports what it found.
- **Fill all** runs every step of the current screen. Uploads run alongside the typing steps. On MakerWorld, each cover photo opens a crop popup. Confirm it, and Fill all continues with the next cover, then title, tags and the rest. The photo list uploads in the meantime.
- **Copy instead** buttons are the fallback.
- On the forum the steps are **Title (Tytuł)**, which replaces the "Re: …" the form starts with, and **Message (BBCode)**.

MyGrail never presses the site's own Publish (or the forum's Wyślij) button: check everything and publish yourself. The steps find fields by their visible labels, so a site redesign can break a step. If one says it couldn't find its field, fill that one by hand and tell me which step.

If the upload page address is wrong, change it in **Settings → Publish pages**. The panel also appears on any page of the site while a job is open.

## Development

See CLAUDE.md (layout, conventions, rules) and the README.md in each `extension/features/<feature>/` folder.

- `npm install` once (development tools only), then `npm run verify` (format, lint, types, unit tests).
- Unit tests: `npm test` (Node 20+). Order pages: `tests/orders/` (`npm run orders:accept` after a reviewed change).
- Browser test: once `python -m venv .venv`, `.venv\Scripts\pip install -r requirements-dev.txt` (Playwright) and,
  if Playwright has no browser yet, `.venv\Scripts\playwright install chromium`. Then `npm run test:e2e`. It copies the folder into a sandbox in the
  test browser, drives the app and runs the panels against stub pages. It never opens the real sites. Screenshots
  and the report go to `e2e-out/`.
