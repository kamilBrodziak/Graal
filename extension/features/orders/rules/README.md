# Order reading rules

The words and patterns the order reader (`../reader/`) looks for. Logic lives in the reader; the vocabulary lives
here, so supporting a new shop or language is usually a matter of adding phrases.

| File            | What it holds                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| `money.json`    | currency signs and codes                                                                             |
| `dates.json`    | month names, labels in front of the order date                                                       |
| `summary.json`  | labels of the summary lines (subtotal, shipping, discount, tax, total…), which total is the paid one |
| `sections.json` | headings / lines of things that aren't the order: recommendations, installments, offers              |
| `lines.json`    | lines of a product block that aren't its name, quantity patterns, the seller line, bundle toggles    |
| `names.json`    | words removed from product names, marketplace title parts, publishers, upgrade / expansion words     |
| `matching.json` | how sure a match must be, words that say nothing (`stopWords`), a game's name inside a line          |
| `sites.json`    | per shop: extra phrases, fixups turned off, `dateOrder`, `lineItems` (matched by host)               |

Some that aren't plain label lists: `dates.lateLabels` (dates taken only when nothing else is there: "wysłano"),
`summary.notLabels` (lines that look like a label but aren't), `sections.otherOrders` (your other orders, skipped only under
this order's products), `names.conditions` / `names.languages` (taken off a name; the language becomes the variant),
`sites.<shop>.lineItems` (a shop whose products are read line by line: ../reader/line-items.js).

## Phrase notation

A list entry is a phrase, matched case-insensitively, as whole words (Polish letters count as letters):

| Write                       | Matches                                                                           |
| --------------------------- | --------------------------------------------------------------------------------- |
| `grand total`               | "Grand Total:", "grand total" (any spaces)                                        |
| `dostaw*`                   | "dostawa", "dostawy", "Dostawą" (`*` = the rest of the word)                      |
| `^razem`                    | only at the start of the line                                                     |
| `^suma$`                    | the whole line                                                                    |
| `# items`                   | "3 items" (`#` = a number)                                                        |
| `{ "re": "^\\d+\\s*x\\b" }` | a real regular expression (case-insensitive, Unicode), for what phrases can't say |

## Your own rules

`rules/orders.json` in your Graal config folder has the same shape as these files merged into one object
(`{ "summary": { "shipping": ["frakt"] } }`). Its lists are added to the built-in ones; an entry starting with `!`
removes a built-in phrase (`"!razem"`). Changes apply on the next capture (the app copies the file to the panel).

## Why did it read that?

Every reading carries a trace (`order.trace`): which rule and phrase made a line the total, skipped a row, picked a
name. The capture panel shows it under "Why?".
