# Orders: capturing what you bought

Right-click a shop's order page → "Graal: capture this order" (or Alt+Shift+M). The panel reads the order,
you review each line (which game / expansion / upgrade it is, a new one, or skip) and save: straight into the config
folder when the panel can reach it, else queued for the app. The Orders page lists orders, flags problems and
rechecks them against their pages.

```
page/snapshot.js   reads the page (injected into the shop's tab only when you ask: activeTab + scripting)
page/shop.js       the panel's frame on the page, picking values, site-profile commands (replaces an older copy)
capture/           the panel (an iframe), capture.js wires:
  bridge.js          messages to page/shop.js (core/messages.js CAPTURE_PANEL)
  catalog.js         your collection (`gamesIndex`) and what a line is in it (pure)
  session.js         one review: lines, the order's values, the totals check, the purchase (pure)
  exclusions.js      ⊘ Exclude: picking a part of the page to leave out, the list of what is left out
  teach.js           suggestions from your corrections, practice pages (pure)
  direct-save.js     saving into the config folder from the panel (fallback: the queue)
  profile-editor.js  the site profile editor (`ed`, picks, the live test; drawn by components/profileEditor)
reader/            the order reader: stages (reader/order.js), match.js (names -> your items)
rules/             the reader's vocabulary and matching thresholds (JSON), see rules/README.md
split.js           splitting an amount over lines (by cost; pure)
profiles.js        site profiles taught in the panel (selectors), shops.json
data.js            orders (orders.json; `db.orders` in memory): orderKey, orderFor, addToOrder, fillPaid, shippingShare, split / migrate
purchases.js       gamesIndex for the panel, applying a purchase, resolving bundles' "new" items (pure)
panel-sync.js      chrome.storage glue for the app: gamesIndex, orderRules, shopProfiles, queued purchases /
                   rule changes / practice pages
components/        the order editor and the Orders page (components; docs/component-framework.md): <g-order-receipt>
                   (an order as a receipt, read or edit), <g-line-editor>, <g-item-picker> ("Saves as": one search
                   grouped by game), <g-extra-lines>, <g-bundle-contents> (a bundle's items: a tree, drag lines in),
                   <g-receipt-totals>; the panel's <g-capture-panel> / <g-capture-tools>; the page's <g-orders-page>,
                   <g-order-row>, <g-order-new>
editor.js          the order editor's shared state: a reactive Session (`makeEditor`), its totals, open lines, hooks
review.js          a Session from a saved / new / pasted order (`appSession`), the Saves as search (`pickerResults`),
                   issues, fixes (pure)
words.js           the editor's words from its components' labels (what a line saves as, issues, short dates)
filters.js, orders-filters.js  the Orders page's filters (core/README.md › Filters) and the orders they leave, sorted
orders-data.js     the Orders page's view (tab, search, filters, sorting, "Totals in"), editing in place,
                   saving (applyPurchase under the lock), Move to…, merge, delete
orders-page.js     #/orders: mounts <g-orders-page>; "?add=kind:id" (a new order with it), "?open=<id>"
recheck-data.js    ↻ Recheck (the Recheck tab, <g-order-recheck>): reading the order links, fixes; recheck.js compares a
                   reading with what you saved
```

## Orders are the one place for a purchase

- `db.orders[id] = { id, url, shop, name?, date, currency, shipping, shippingCurrency?, total?, discount?,
discountCurrency?, unfinished?, unfinishedNote?, items: [{ kind, id, currency? }] }` (orders.json; the currencies only for what was paid in another than the order's). An
  item's `paid` keeps its price, discount, variant, and copies of its order's url / date / currency / orderId:
  `syncPaid(db)` rewrites them from the orders before every save (state.saveBgg, applyPurchase). Two orders may
  share a link (a pledge paid on two dates); `orderFor` then takes the one of that date.
- **The order's discount is on the order**: items keep their full price; `discountShares` gives each saved line its part
  by what it costs (never below 0) and `syncPaid` writes it as `paid.orderDiscount`, which `effectivePrice` takes off.
  A line's own `paid.discount` is only that item's. Equal parts saved before are put back on the order by the migration
  `2026-12-31-order-discounts` (`discountsToOrders`).
- **Not completed** (`unfinished`, `unfinishedNote`): something is still to be paid or added. What's paid so far
  counts; a shipping not set or a sum that differs isn't a problem of it.
- **Bought more than once**: the item's `paid` is its newest purchase; the ones before are on their orders' lines
  (`items[].paid`: price, discount, qty, variant). `purchasesOf` lists them all, `paidIn` says what a line cost in its order, `buyAgain`
  adds one ("bought once more" on a line), `dropLine` / `moveLine` take one out or to another order (the purchase before
  becomes the item's price). Two lines of one item in an order are saved as one, at their average a piece (`together`).
- Every priced item is in an order (migration `2026-11-30-own-orders`: `ownOrders`). An order removed takes its
  items' prices; an item removed in the app leaves its order (`forgetItem`).
- The Orders page edits an order in place (✎: the same receipt as the capture panel, `where: 'app'`: no ⌖ picking,
  link / name / total typed; + New order on top, "+ add to an order…" from the Games page). Saving (orders-data.js
  `saveEditor`) applies the purchase with `order: { id }` (the order becomes exactly its lines, a removed line's price
  goes) or `{ fresh: true }` (a new order even when another has its link), under the `mg-apply-purchases` lock.
  "Paste text (PDF)…": `reader/text.js textSnapshot` turns pasted text into a page reading (one-line invoice rows
  split into name, quantity, amounts).
- Move to… (editing an order: the line moves when you save) / Merge into… (reading) regroup orders; merging adds the
  shipping and totals. A line's "Saves as" links to its row on the Games page (`#/games?show=kind:id`).

## Flow

1. background.js injects `page/snapshot.js` then `page/shop.js` into the tab. shop.js adds the panel
   (`capture/capture.html?href=…`); an older copy left in the page is always replaced (no revision number to bump).
2. The panel reads `gamesIndex`, `orderRules`, `shopProfiles` from chrome.storage, asks for the snapshot (passing the
   currency signs from rules/money.json – the one source for them) and runs `readOrder({ …snapshot, url },
{ userRules })`, or a site profile's layouts first (`readWithProfile`).
3. `Session` holds the review: lines from `Catalog.lineFrom`, then `Catalog.inOrder` (a generic line – "Playmat"
   – matched to another game's upgrade goes to the order's game: the game its other lines name, or that only one
   game's upgrades are named like; with no order game and several games' upgrades alike, you choose; threshold
   rules/matching.json `orderGame`; a bundle line listing ≥2 products stays a bundle even when its name matches
   the game; an order whose page names its game – a pledge – makes a line like nothing you have a new item of that
   game, and `plainEdition` says which of a bundle's products are the game itself), a known order preselected (`Catalog.knownOrder`), the
   totals check, the purchase.
4. Save: `saveDirect` (direct-save.js) opens the config folder from the panel (IndexedDB handle, permission asked
   with the click), applies the purchase to bgg.json under the `mg-apply-purchases` lock, logs it, refreshes
   `gamesIndex` and sets `bggChangedAt` (open app tabs read bgg.json again). If it can't, `purchase:<time>` is queued
   and the app applies it (panel-sync.js `applyPurchases`, same lock) when it's open. A practice page is saved too.

## The reader (reader/)

Stages: `rows.js` (products, each with its page `section`; recommendations, payment schedules, offers skipped;
bundle cards joined) → `summary.js` (labels from the page's lines) → `fixups.js` (named corrections, can be turned
off per shop) → `dates.js`. Every decision goes into `order.trace` ("Why?" in the panel, printed by failing tests).

- **Vocabulary and thresholds are JSON** (`rules/*.json`, phrase notation in rules/README.md; `matching.json` for how
  sure a match must be). Add a phrase before touching code; per shop in `sites.json`; yours in the config folder's
  `rules/orders.json` (`!phrase` removes; `sites.<host>` with `hosts` for one shop).
- **Tests** (tests/orders): `pages/<shop>.json` + `expected/<shop>.json` (the reading; `npm run orders:accept`),
  `matching/collection.json` (a snapshot of the user's collection, no prices / links) + `matching/expected.json` (what
  each line saves as; `npm run orders:collection <bgg.json>`, `npm run orders:accept-matching`), `privacy.test.js`
  (no personal details in saved pages), rules / teach / capture unit tests. Review every diff before accepting.
- Money: an amount needs a currency sign; thousands groups only when they end the number ("1837,00 zł" is 1837).
- The total is the paid one (`summary.paidTotal`) over a generic one, never 0 when another isn't; paid +
  "Remaining installments" with Stretch Pay. Discount lines add up unless one is a total.
- `taxOnTop(order)`: products' tax rate and the shipping's tax from the page's VAT line; the discount is net too.
- Names (`match.js`): `cleanName` drops shop words, marketplace title parts (Amazon), "<Publisher> Gra planszowa";
  `matchLine` matches any language; on a tie the item whose own words are all in the line wins; expansions first when
  the shop says "expansion"; a "Big Box" suffix dropped when nothing matches exactly. A bundle you have matches by
  spelling or by shared words (`Catalog.lineFrom`).

- **Forms** (planszove): `snapshot.js formValues` reads only how many of a priced product (label "Boss Pledge (369 USD)")
  and amounts ("177 EUR"), never another field's text.
- **The order's own address**: BackerKit's order pages have the same address for every order; `snapshot.js orderUrl`
  takes the order's id from the page's data, and a new order is saved with the "View order" link.
- **Dates** (`dates.js readDateWhy`): a date that can only be read one way on the page says which order it uses, then
  sites.json `dateOrder`, then Settings › Prices (day first); a guess is said in the panel (`dateOr`). Dates to come are
  ignored; one without a year is the last such day. A "shipped" date only when nothing else is there (`lateLabels`).

## Teaching (capture/teach.js)

The panel learns from your corrections; nothing is learned without your click.

- A value picked with ⌖ (total / shipping / discount / date) whose label the rules don't read that way → "Add
  '<label>' as the shipping label?".
- A section whose every line you skipped / removed yourself (not ones it just couldn't match), while the order is
  elsewhere → "Skip '<heading>'?". "⊘ Exclude…" does it on
  the page: a click takes the block repeating what you clicked, with its heading (+ Wider / − Narrower change it), kept in
  the site profile (`exclude`: selectors) or as a heading in your rules. The profile editor lists them: ⌖ outlines one
  on the page, × takes it back (<g-exclusions>).
- **This shop** / **All shops** → `ruleChange` into your rules (`rules/orders.json`; written by the panel, or queued
  `ruleChange:<time>` for the app), the page is read again.
- Each save writes a **practice page** (`training/<host>/<time>.json` in the config folder; personal details removed
  by core/privacy.js `redactLines`) with what you saved.
- In a development session: `npm run orders:training-report <config folder>` lists where the reader still disagrees
  with your saved corrections (the to-do list), `npm run orders:training-import <config folder> [file]` turns
  practice pages into test pages, `npm run orders:promote-rules <config>/rules/orders.json` moves your rules into the
  built-in JSON. Then `npm test`, review, accept.

## Shops learned from (all in tests/orders/pages)

- **Gamefound**: net prices "+€x (tax)"; a line's price is its total with Quantity: 2 (`line-totals` fixup);
  "ITEMS ADDED ON …" headings; bundles with "show products (N)" (the page reader opens collapsed lists first; the
  toggle text is split over spans); variants after "Quantity: 1"; Stretch Pay schedules. The pledge's card on top
  ("Project, Items: 2, $491.94") is a subtotal (`subtotal-row`: only one line goes, even when a free $0.00 gift makes
  the bundle equal the rest too). The page title names the project (sites.json `project` -> the reading's
  `project`): the capture panel takes it as the order's game (a bundle's, a new item's) before guessing from the
  products, and never saves to a bundle you have of another game, however alike its name.
  A bundle (and an order whose page names its game) is for one game: an item surely matching another game's
  upgrade of the same name ("Premium Health") is that game's own, or a new one of it; a new item is an upgrade
  unless its name says expansion / content, named without the game or its initials ("BoTSE").
- **Allegro**: one block with date, seller ("Od" + link), buttons, delivery and total (`summaryStart` cuts it);
  crossed-out shipping (`crossed-shipping` fixup); "1 × 84,50 zł".
- **Kickstarter / BackerKit**: "Add-ons" subtotal, "Pledged amount" / "Paid with Credit Card on 02/18/26".
- **Amazon** (.pl / .co.uk): title, seller, price as sibling divs (a block with only a price is never a row); prices
  include VAT; "Darmowa dostawa: -35,00 zł" is a discount; carousels under the order are recommendations.
- **Shoper** (Portal, mepel): "Zapłacono" is the total, not "Do zapłaty: 0,00"; the mini cart isn't a product.
- **taniaksiazka**: one "1x Name" + a subtotal (`single-unpriced-product`). Vinted's buyer protection is a fee;
  OLX "Zamówione 3 Sty, 2024". Forum deals: "+ Add a line", then type.

## The capture panel (capture/)

The order as a receipt (components/, the app's look: capture.html links app/app.css): the shop and its date on top,
a row per line (qty, its name on the page, → what it saves as, amount, status); click one to open it under the row
(keep, its name – only for a new item / bundle or one to choose; the page's text under it –, ⌖, ⑂ variant / name in
a language, ×; Saves as (<g-item-picker>: results after a typed letter, at most three games, a new expansion / upgrade
of each and a universal one); qty, unit price, tax on top (its currency with mixed currencies); a bundle's items
(<g-bundle-contents>: a tree, each item's editor – name if new, Saves as, qty, ⑂ –, ↥ take out, ×, "＋ add an item"
and a drop zone; a line dragged onto it keeps its price hidden in `from` for ↥); line total, shipping share).
"+ Add a line" / "+ Add a bundle" under the rows. The
totals with dotted leaders; the total paid only checks: a stamp (✓ Matches / Off by …) with what would make it match
(tax on shipping, the difference as a discount). The header: "Graal Capture", the reader (a site with a profile)
, ↻ (the page read again; lines you added stay) and ⋯ (Why?, ⊘ Exclude, the site profile, Mixed currencies, ↺ Reset); "Teach the reader" suggestions above the
receipt. The receipt is the panel itself (no card; `--gOrderReceipt*` hooks in capture.css), its save bar sticky
with a soft shadow. Mixed currencies (Session `mixed`, `curOf`): a currency per line (`l.cur`), for the shipping
(`o.shipCur`) and the discount (`o.discCur`); `totals()` converts to the order's currency at Settings' rates and
gives each line's `alloc` in its own; saved as the item's `paid.currency` + the order item's `currency`, the order's
`shippingCurrency`.
The frame (page/shop.js): default 520 × 920 bottom right; drag the header, grips on both bottom corners; saved in
`shopPanelRect`.

Site profiles (profiles.js, profile-editor.js): per host, layouts tried in order (selectors from your picks);
what a layout doesn't find comes from the default reader; `shopProfiles` + the config folder's `shops.json`.

## Orders in bgg.json (data.js)

`db.orders[id] = { id, url, shop, date, currency, shipping (tax included), total?, shippingUnset?, items }`.
Items keep their own `paid` (with `orderId`), never shipping; `shippingShare` splits it equally. Order links compare
by `orderKey` (host + path + the parameters that pick the order, not tracking ones). Orders split by
`splitOrders` get `shippingUnset` until you type their shipping. Problems per order (Orders page, "Problems only"):
no date, unpriced items, another currency, shipping not set, a total that doesn't add up.

## Recheck (recheck-data.js, the Recheck tab)

Asks for the shops' origins (`optional_host_permissions`), opens each order link in a background tab, reads it
(2.5 s, again after 4 s when empty), closes it. Unreadable pages get a reason (`unreadableReason`: sign-in page,
moved link, gone page) and what to do; each order has open / retry, "use the page's price" for price differences,
"Retry the not readable" after signing in, "Fill missing dates", ↻ per shop; results filtered by Differences /
Not readable / Fine. Each run goes into the activity log. Not in the
browser test (it would open real shop sites).
