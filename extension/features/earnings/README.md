# Earnings: Sales and Tips

What you earned (earnings.json), on two pages: **Market › Sales** (`#/sales`, there with Selling) and **Models › Tips** (`#/tips`,
Settings › Features: **Tips** under My models, off at first).

```
book.js            (pure) earnings.json: its shape, sales and tips as rows, their figures, a report put in (addReport),
                   the dates to ask PayPal for (reportRanges)
paypal.js          (pure) PayPal's activity report (CSV) -> donations and refunds; paypal.json: its columns' names and the
                   words that say what a row is
things.js          (pure) what a sale without an offer can be of: what you own and what you had (previously owned, or gone
                   from the collection with a price kept), and what may have gone with a game
earnings-data.js   what the components share: the year shown, saving, amounts, importReport
components/        earningsYears (the year shown), earningsSales, earningsSaleForm (Record a sale…),
                   earningsTips, earningsImport (Import from PayPal…), earningsTipForm (Add a tip…)
```

## Sales

- **An offer's sales stay with the offer** (sell.json `sales`, one per copy: features/sell/README.md) and are only listed here; a
  sale without an offer is in earnings.json `sales` (its `amount` and `paid` are for all the pieces).
- **Record a sale…** (`<g-sell-sale-form>`, as a popup on an offer's page and in the Sell list, and here): how many copies, the price and cost of one,
  and **That's all: stop selling** when some would be left: `copies` becomes the number sold (stock.js `recordSales`), so
  an unlimited offer can end too. Raising the copies puts it back for sale.
- The form suggests first what you had and no sale is of (things.js `unsoldFirst`: previously owned, then gone from the collection; the latest
  change on BGG on top), then what you own and what's sold already.
- A sale recorded here is changed under its row (✎), and × asks in the row, as on the Orders page; an offer's is corrected on its Listings tab.
- **What went** (`<g-sell-sale-parts>`): a line each for the thing sold, a game's expansions and upgrades, with how many –
  a number to type only when there's more than one. All ticked at first, your own entries with every piece; for a game you no longer have, the
  expansions gone too are ticked, the ones you still own not. An offer's sale keeps it as `went`, a sale without an offer as `parts` (with names: they
  may leave the collection). Sales from before have `without` / parts without `qty`; they move nothing until they're changed.
- **The insert and sleeves** (sell/sale-materials.js) are lines too, ids `insert:<model>`, `insert:ins:<someone else's>` and `sleeves`: ticked for
  the insert the Games page counts and when the things have sleeves. Their cost isn't in orders: the filament or the insert's price, and the
  sleeves on what went (an expansion kept keeps its own). It's added to a known cost only, and kept with the sale (`paid`). An offer's
  sale has a kept one with `qty: 0`; one it doesn't mention went. A sale without an offer from before has neither until it's changed.
- **Your collection follows a sale** (sell/sale-data.js `follow` -> games/pieces.js `followSale`): it's written on the items it took
  (`sold`), so changing or removing the sale puts them right. BGG moves its games; your own entries' sold pieces count
  on Previously owned (features/games/README.md › Pieces).
- **What it cost you isn't typed**: it's worked out from your orders by the sale's day (games/costs.js `itemsCost`, pieces.js `costsOf`)
  each time it's shown, so a price added later counts; the cost saved with the sale is used when the orders have none.
- The gain is the price less what the thing cost you, only for sales with both; the tile says how many are left out. Costs
  show with Orders & prices on; privacy hides every amount. Stats › Spending shows the same figures (`saleFigures`). Each amount is converted at its day's rate.

## Tips

- **Which model**: a tip link's text ends with the site and the model's code (features/models/tips.js `tipLink` writes it,
  `readTipName` reads it). The model is looked up by its code each time, so a renamed one shows its new name. A
  4-character code is a test: listed, never counted. Another text (the donation button's own) is a plain link's tip.
- **PayPal's page is only linked**: its user agreement forbids tools that read or work its pages, so Graal doesn't fill in
  the dates or fetch the report – it says which dates to pick. A report covers a year at most, of the last seven.
- The report: a donation is event code T0013, a type naming a donation, or a text of ours, with money coming in; a refund
  goes to the tip its reference names. Dates follow the account's country: worked out from all the rows, asked when both
  ways fit, then kept (`dateOrder`).
- **Never kept**: who paid, their address, the transaction's number (only a fingerprint of it, the tip's id, so a
  report read twice adds nothing twice).
