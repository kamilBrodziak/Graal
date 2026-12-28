# Log: what Graal did

The Log, in Settings (`#/settings/log`; `#/log` goes there): the activity log in the config folder (`logs/activity-YYYY-MM.json`, one file per month,
entries keyed by id so tabs never lose each other's). Anything that changes your data without you doing it there and
then writes an entry: `state.store.log(kind, text, details, { attention })` (core/data/store.js).

## Files

- `log-page.js` – the `#/log` address: Settings open on the Log. Settings' page (settings-data.js) shows `<g-log-page>`
  and reads the entries when it's opened and when data changes elsewhere;
  `refreshBadge()` (log-data.js: app.js calls it as pages change)
  counts the entries that want a look (`waiting`): shown on the sidebar's Settings and on Settings' Log button.
- `log-data.js` – what the components share: the entries of the period read (3, 12 or 60 months), the search, the
  kind shown, open entries; `lastMonth()` (each kind's count per day, the last 30 days), `factsOf(details)` (an
  entry's details in words: arrays become lists, addresses links), `linksOf(entry)` (the order it's about, the page
  it names, Games), `markSeen(entry)` (kept in its file: `seen: true`).
- `components/` – `logPage` (search, period, the tiles – the shared `<g-stat-tiles>` with a spark line –, "Needs a
  look", then the rest by day with the kinds as pills) and `logEntry` (an entry, a `<g-fold-card>`).

## Kinds

| Kind        | Written by                                   | Wants a look when                        |
| ----------- | -------------------------------------------- | ---------------------------------------- |
| `purchase`  | the capture panel, the Orders page           |                                          |
| `merge`     | a save that merged in changes made elsewhere | your side was kept over the other's      |
| `migration` | app/migrations.js                            |                                          |
| `recheck`   | Orders › Recheck                             | an order reads differently or not at all |
| `fix`       | Games › Problems                             |                                          |
| `rules`     | a reading rule taught in the capture panel   |                                          |
| `publish`   | after publishing (a MakerWorld link found)   |                                          |
| `update`    | features/update (updated; after an update)   | an update asks you to do something       |

A new kind: its label in both components' labels files (`kind_<kind>`), its colour in logEntry.css (`.k-<kind>`),
its place in `KINDS` (log-data.js). The texts and details stay in English (docs/component-framework.md › Labels).
