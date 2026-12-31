# Sell

Selling your games, their expansions and upgrades, sleeves and inserts on sale portals. So far: the Sell page
(`#/sell`: your offers, written in Graal first; `#/sell/<id>`: one offer), the sell offer template
(`#/templates/sell`), the list post template (`#/templates/list`: several offers in one post) and the portals
(Settings › Portals), and putting an offer or the list post up on a portal (filling its taught form: below).

## Files

```
offers.js            sell offers (pure): newOffer (from the collection, per offer type: game – the game, the expansions
                     you own (not preordered ones), your upgrades, the sleeves on them, your insert models, BGG
                     facts –; expansion – the expansion picked, BGG's or your own, its base game as the game –;
                     accessories – the upgrade picked, or a game's upgrades –; insert – the insert model picked:
                     what it holds, its sleeves –),
                     offerSleeves, insertsFor, aboutGame, offersList (for sale newest first, then sold out),
                     offerState, offerName
auto.js              (pure) what an offer has by itself from the collection until it sells: facts, languages, sleeves, plays
sale-materials.js    the insert and sleeves that went with a sale, and their cost
sale-data.js         a sale as the forms record it: its lines, its cost, the collection following it (games/pieces.js)
stock.js             (pure) copies and sales: copiesOf / copiesLeft (null: unlimited), soldOut, lastSale
sell-data.js         what the Sell pages' components share: the tab, the offer open, the preview's portal; sell.json
                     saved by itself (`persist`, what: "sell"); createOffer / restartOffer (the contents again for a
                     changed type) / removeOffer, findGames (per type: games, expansions, upgrades, insert models), paidAmount / paidHint
                     (what it cost you: its items – games/costs.js gameCost `only` – and its inserts' filament,
                     offers.js insertGrams × Settings › Materials), renderCtx, listPost (the offers still for sale)
sell-page.js         #/sell: mounts <g-sell-page> (marketHead: the Market's title, the switch to Buy); offer-page.js #/sell/<id>: <g-sell-offer-page>
portals.json         the built-in portals (gry-planszowe.pl's Giełda, OLX, Allegro Lokalnie, Vinted, Facebook groups,
                     eBay, BGG Marketplace): format, languages, what their own form asks for, delivery
portals.js           portalList (built-in + yours from the config folder's portals.json, per portal), activePortals,
                     portalAsks (a section the portal's form replaces), newPortalId (pure)
template.js          the public entry for template/ (pure):
  template/defaults.js   section kinds and their fields, offer types (forType), text styles, the default template
                         (EN + PL), upgradeSellTemplate (a template from before offer types: app/workspace.js)
  template/render.js     an offer for a portal: sellBlocks -> plain text (blocksToText, the text style) / BBCode /
                         HTML, once per language with the separator; sellTitle (per offer type, shortened to the
                         portal's limit); renderOffer
  template/texts.js      the texts to translate (Translations tab, field keys)
  template/samples.js    the made-up offers the template page previews (and the offer's shape), the made-up list post
  template/list.js       the list post template: its section kinds, title fields, variables, the default (EN + PL),
                         the list post's shape (offers with `listings` per portal and `sold`)
  template/kinds.js      what differs between the two kinds the template page edits (titles, section kinds,
                         variables, samples, defaults): the page's components ask it
sections/            the sell offer and list post templates as section templates (features/templates): scope.js
                     (an offer's / a list post's variables: OFFER_VARS, LIST_VARS; offerScope, listScope), render.js
                     (renderSell: an offer or list post for a portal – per section, per language, the text style;
                     offerTitle), convert.js (an old versioned template -> sections), migrate.js (offers' ticks,
                     prices and variables -> inputs; their own texts -> own section text)
offer-sections.js    an offer's sections: the ones for its type, the inputs each shows (usedInputs: only those that change what
                     this offer says), its condition and delivery sections, offerTodo (what's open before it goes up)
delivery.js          (pure) the carriers (delivery.json + yours), a parcel from the box, the size it needs, an offer's deliveries
delivery.json        the built-in carriers: sizes, prices and the day they're from
sections/filled.js   what's typed in an offer's finished text, put where it belongs (on top of models/sections/filled.js)
sections/labels.js   the ticks' names that lost their facts ("👥 … players") put right at start-up
sections/deliveries.js  the move of the old "InPost" and "Courier" ticks to the carriers, once (backups/before-delivery/)
consider.js          Consider selling (pure): the score of an owned game, its factors, rules, the list (below)
consider-data.js     its games worked out from bgg.json, the formula (settings.json), the games kept (sell.json `keep`)
components/          sellPage (the offers, New offer – games you own, Want to sell first –, the List post tab), sellOfferPage (an
                     offer, laid out like the model page: sellOfferRail – its tabs –, sellOfferListings on top – where it's
                     listed, its sales –; Offer: sellOfferPrice, sellOfferContents – a chip per item –,
                     sellOfferCondition, sellOfferDelivery, sellOfferOptions – copies, set, exchange –, sellOfferTodo;
                     Description: a sellOfferSection per template section, its finished text to type in, its ticks and
                     facts as fields in ⋯; sellOfferPhotos; sellOfferInputs: a section's ticks and texts),
                     sellSaleDialog (Record a sale…, on the offer's page and in the list: sellSaleForm as a popup), sellPreview (an offer or the list post
                     per portal, with Copy); sellConsider (the lists), sellConsiderRow (a game: reasons, score, open: its
                     factors), sellFormula (⚙ What counts: a popover)
```

## Offers (sell.json)

- `sell.json` in the config folder: `{ offers: { <id>: offer } }`, through JsonFile (merged, backed up). An offer has
  the shape template/samples.js describes, plus `id`, `bggId` (the game's; an expansion offer's: the base game's),
  `createdAt`, `updatedAt`, `items[].id` / `.ref` (the bgg.json item or extra it came from), `photos: { folder,
folderRef?, order, excluded }` (like a model's files: models/folders.js – a path in the models folder, or a picked
  folder's handle in IndexedDB), `listings: { <portal>: { url, at } }`, `notes` (yours, never rendered).
- Types (`type`): game, expansion (sold without its base game), accessories, insert. Changing it on the offer's page
  asks whether to start the contents again (`restartOffer`).
- **It follows the collection** (auto.js `refreshOffer`, on opening the Sell pages and after any change of the data; state.js
  `followCollection` at start-up for offers from before): `about`, each item's `lang` (your edition's), `sleeves`, `plays` (the
  number logged) and `played` (exact, rough, new, none; "": not known, the page asks). What you changed is noted in `typed` and
  never written over; ↺ drops the note. A sold out offer stays as it was sold. BGG's description goes only into English listings.
- Copies and sales (stock.js): `copies` (a number; null: unlimited – you can get or make more; offers from before:
  1), `toOrder` + `days` (made to order, ready in so many days), `sales: [{ id, at, amount, paid, went }]` (a copy sold
  each, `went`: what of the offer went with it and how many, recorded by `recordSales`: several at once, and ending the offer – features/earnings/README.md; `paid`: an insert's filament for every copy, another offer's cost only when you bought as many as it sells). An insert offer
  shows its filament instead of "You paid" and gets no suggested price. Sold out (every copy sold): off the list post, listed on Market › Sales with
  every sale (features/earnings/README.md). Offers saved with `sold` get it as their one sale (`upgradeOffer`).
- An insert (`inserts[]`): `{ name, material, url, model, fits: [expansion names], allIn, sleeves, i18n }` – what it
  holds and its sleeves from the insert model (`model.expansions`, `allIn`, `vars.sleeves` and its translations).
- Prices are numbers in the offer's currency: `price: { amount, sum, currency, negotiable }`, `items[].price`,
  `sales[].amount`. `offerFor(offer, { currency, lang, convert })` words them for a portal (its `currency`,
  Settings › Portals; "" = your main one), converting (rounded) when it differs; the template still reads
  `price.total` / `.sum`, `items[].price` and `sales[].price` as text. Offers saved with text prices get numbers when
  read (`upgradeOffer`, app/workspace.js).
- What you set on an offer for the template is `inputs: { <input id>: value }` – the ticks (`condition_shrink`: true),
  your own variables (`city`) –: the template's defaults until you change
  them on the offer. `sections: { <section id>: { off?, show?, text?, langs?, variants?, base? } }`:
  a section switched off (or on, one the template has off), or the offer's own text (typed on Description; `base`:
  the template's text it was copied from – the page says when the template changed since).
- The list post (Sell › List post) is every offer not sold out, rendered with the list post template.

## Delivery

- delivery.json in the config folder: `{ packing, carriers: { <id>: { …changes } } }` – a built-in carrier's changed fields, or a
  whole carrier of yours; `removed`: taken off the list. An update of Graal brings new prices, never over yours.
- An offer keeps only what you picked: `delivery: { <carrier id>: { on?, size?, price? } }`; the rest is worked out when shown: the
  parcel (the largest box plus room for packing, the weights) and the smallest size it fits, a heavier tier only by a known weight.
- The templates list them with `[each=deliveries as=method]` (name, size, price); empty on a portal that handles delivery
  (Allegro Lokalnie, Vinted, eBay), where an `[if=controlled]` line says the shipping options and prices are in the listing.
- Carriers without a price yet (FedEx: its prices need an account) are listed without one. Newer prices: change delivery.json and its `checked` day.

## Consider selling (Sell › Consider selling)

- **A score, not a filter**: a game's 0–100 is the weighted average of its factors (`FACTORS`, `MEASURES`), each 0 (keep) to
  1 (sell). The weights are the levels Off / A little / Normal / A lot (`LEVELS` 0 / 1 / 2 / 4). A factor that isn't known
  (no rating, no price) counts as 0.5, so a game Graal knows little about lands in the middle, not on top.
- ⚙ What counts says what a level means: the percent of the score a factor decides (`shares`, for the open list) and what
  says keep, is neutral or says sell, in your own numbers (`yardsticks`; general words where they aren't known).
- A game's reasons and its breakdown list what counts most first (then the order of `FACTORS`), the same for every game.
- **Relative to you** (`profileOf`):
  - `dust`: time since the last play against how often a game's turn comes at your pace: owned games ÷ turns a year (a game
    and day each, the last two years), 3–36 months; half the points after one turn. So two years weigh about 35 of 100 for
    10 plays a year and 90 for 100. Never played: since it was bought.
  - `rating`: your average is the middle, 10 is 0, 2.5 under the average is 1.
  - `money`, `plays`, `perPlay`, `box`: the game's place among your games (the share below it).
  - `players`: the share of your plays (three years) at counts BGG's voters recommend it for (0.4 when only the box allows it).
  - `weight`: how far BGG's weight is from the average of what you play.
- `plays` and `perPlay` are left out for games never played, `money` and `perPlay` (and the rules on price and purchase date)
  while Orders & prices is off. The cost is without sleeves, insert and shipping: they don't come back in a sale.
- **Rules** protect a game whatever its score: rated 10, bought in the last 12 months, a cost under an
  amount (off at first). Each can be changed or turned off.
- **Never empty**: under 5 games reaching the score of your choice (Which games to suggest: `SUGGEST_FROM`, words and not a
  number, 55 at first), the closest fill the list up; the ones only a rule keeps
  out come last and say which rule.
- Lists: Played, No plays logged (maybe just not logged), Kept (`keep`: a year from the day). A game with an offer (type
  game, for sale or sold) or marked For trade on BGG is decided already: it isn't listed.
- The formula is `settings.json` `sellFormula` (`{ levels, rules, turnMonths, suggest }`), beside the saved filters;
  `formulaOf` completes it, so a new factor gets its default level. A new factor: `FACTORS`, `PRESETS`, `MEASURES`, its words
  (`name_`, `say_` in sellConsiderRow, `name_`, `hint_`, `yours_` in sellFormula).

## The templates

- Section templates (features/templates/README.md): `templates/sections/sell.json` (kind "sell") and
  `templates/sections/list.json` (kind "list"), edited on the section template page (`#/templates/sell`, `/list`;
  templates/kinds.js says what differs from the model template). English, with a version per language
  (`sec.langs.pl`: a portal in Polish gets it) and a portal's own (`sec.variants[portal]`, first); `on`: the portals
  a section shows on; `types`: the offer types it's for (none: every type).
- Inputs come from the old template's phrases: a tick each (`<section>_<item>`, `i18n.pl.label` its Polish words; a
  label with `{{facts}}` shows the offer's), a price beside its tick (`price: true`: personal pickup's), your variables.
- What the old section kinds did is in the text now: a section a portal's own form asks for is in
  `[if=!asksPrice]` / `asksCondition` / `asksExchange`; a delivery method on a portal that handles delivery in
  `[if=controlled]`; an item for some offer types in `[if=isGame]`… sections/scope.js gives every value.
- Plays: `played` (what the offer says; "unplayed" for exactly 0), `plays`, `timesPlayed` ("4 times", "5 partii").
  sections/played.js moves a template with the old ticks (New in shrink, Played a few times) to them, once. An input with
  `auto: "sleeves"` (Cards sleeved) is ticked when the offer lists sleeves and isn't new.
- render.js: a section of one line goes after its heading ("💰 **Price:** 250 zł"; `inlined`: a paragraph line, one
  list item, or a few short items joined with commas); plain text in the portal's text style (engine/output.js
  `toStyledText`: headings in capitals or underlined, the icons, the bullet); a portal with several languages gets the
  description once per language, `langSeparator` before each.
- What's included names the inserts too (`Insert: …`, and sleeves; the insert's section says what it holds), and a game with an
  insert or sleeves is more than one item alone (`single` is false), so the section shows.
- Titles per offer type (`titleGame`, `titleExpansion`, `titleAccessories`, `titleInsert`; the list post's `titleList`)
  with their pieces, translated (`i18n`); a portal's own patterns and text style in `template.portals[id]`
  (template/render.js `sellTitle` still writes them).
- The list post: an item per offer still for sale (`[each=offers]`: its game, title, price, expansions, upgrades,
  accessories, inserts, the portals it's listed on besides the one the post goes to).
- **The move** (app/state.js at start-up, sections/migrate.js `sellToSections`): the latest old versions converted;
  each offer's `vars`, ticks (`sections[id].items`) and prices (`.prices`) move to `inputs`. A copy of
  `templates/sell/`, `templates/list/` and `sell.json` goes to `backups/before-sell-section-templates/` first.
  tests/sell-sections.test.js checks every sample reads the same on every portal as before; the old template/ code
  is kept for that and for the move.

## Portals

- portals.json in the config folder: `{ portals: { <id>: { …changes } } }` – a built-in portal's changed fields, or
  a whole portal of yours (any id not built in). `on: false`: you don't sell there (not previewed).
- `taught`: how its "new offer" form is filled in (below). Built-in portals' formats and fields are what they're
  expected to be (OLX's page and limits: title 150, description 9000); teaching reads the form's own title /
  description limits (maxlength, or a counter beside the field: "23/150").

## Teaching a portal (Settings › Portals › Teach…)

```
teaching.js      what's taught (pure): the draft the panel edits, screens and their fields in fill order, your own
                 fields with fixed answers, taughtFrom (what's saved), teachStatus (none / partly / taught), the limits
                 read off the form, FINAL_WORDS (a final button is never taken as "next"), the game's facts' fields
facts.js         a game's facts (BGG: players, play time, age, publishers, categories) matched to a portal's own
                 options ("2-4 graczy", "60-90 minut", "12+", "Rebel"…); the options' words are facts.json's
teach-sync.js    the app's side: startTeaching (access to the portal's pages with your click, then background.js
                 opens the page and notes the tab: `portalTeach`), applyTaught (`portalTaught:<portal>` -> portals.json)
page/teach.js    the page script (after core/page/panel-frame.js and picker.js): picking a field / a button, trying a
                 field (typing through the native setter, a made-up picture through DataTransfer, a list's option or a
                 category's path chosen by its text), showing one; its only click is press(), which refuses a button
                 that looks like the final one (structure.test.js checks it)
teach/           the panel (teach.html, an iframe): bridge.js (messages: core/messages.js TEACH_PANEL), teach-data.js
                 (its state, kept in `portalTeach` so a page load keeps it); components/sellTeachPanel draws it
```

## Putting an offer up (Put up on…)

```
fill.js          (pure) fillJob (the taught form + the offer as the portal gets it: title, text, format, price in its
                 currency, isNew, facts), valueFor (what goes in a field, or why it's left: never an exchange-only
                 choice), isListing (the portal's `listingUrl` pattern)
fill-sync.js     the app's side: askPortalAccess, storeFillFiles (the photos in IndexedDB `fillfile:<n>`), sendFill
                 (background.js opens the page: `portalFill`), applyListed (`portalListed:<offer|list>:<portal>` ->
                 the offer's listings / sell.json `lists`)
sell-data.js     startFill(offer, portal, { list }): renders it for the portal, its photos in order, the job
page/fill-mode.js  injected before page/teach.js (PAGE_SCRIPTS.fill): it opens the fill panel instead; the fill
                 uses teach.js's tryField (real photos, HTML into a rich editor) and pressButton (refused when final)
fill/            the panel (fill.html): fill-data.js (the job, the screen it's on – kept in `portalFill` across page
                 loads –, fillScreen, nextScreen, saveListing); components/sellFillPanel draws it
```

- background.js puts the panel in at each page load of the fill's tab; when the tab's address matches the portal's
  `listingUrl` (portals.json: OLX `/d/oferta/`, the forum's `viewtopic.php`…) it notes the listing and stops.
- The list post goes up the same way (offer id `list`; recorded in sell.json `lists[portal]`).

- `taught = { at, url, screens: [{ id, url, fields: [field], next: { sel, text } }], final: { sel, text },
startOver: { sel, text } }`; a field is `{ id, sel, control, label, sample, max?, min?, drop?, multiple?, options?,
name?, answer? }` (teaching.js has the details). `startOver`: the portal offers to continue an unfinished offer
  first (OLX); a fill always starts a new one.
- A choice is a `<select>`, radio buttons, a row of buttons (OLX's Używane / Nowe: the row is kept, its buttons'
  texts the options) or the site's own list opened from a field (its options read with ⟳ Options while it's open).
- The category can be taught per offer type (`answers: { insert: … }`, the teaching panel's "For an insert" boxes;
  empty: `answer`). An insert is "new" on the portal's condition; a game or an expansion is "new" when still in shrink.
- The game's facts (players, playtime, age, publisher, gameType) are fields a fill chooses per offer from the game's
  BGG facts (bgg.json, read with the details; an expansion offer: the expansion's own; none for accessories or an
  insert) among the field's options – facts.js; the field's answer is used when
  none fits. OLX's Zamienię isn't the exchange field: it means exchange only, so the offer's exchange note stays in
  the description. Fields are in the order a fill goes through them: one that appears only after another is answered (OLX:
  the category's own fields) comes after it.
- background.js puts the panel in again at every page load of the teaching tab (`portalTeach.tabId`) until the panel
  or the tab is closed: a form that spans pages, a login first.
- A selector prefers what survives a redesign: a plain id, then `name`, test ids, `aria-label`, `placeholder` (unique;
  else the first of several alike that is the element – OLX's 8 photo slots), then the element's path. A photo field is often a hidden `input[type=file]` inside the "add photos" area: the nearest
  one around what you clicked; without one (made only when the area is used) the area itself is kept (`drop`).
- Filling an offer in with it comes with the Sell page; the browser test teaches a stub two-screen form.
