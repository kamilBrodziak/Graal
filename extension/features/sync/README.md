# Sync (↻ in the top bar)

BGG is only fetched by Sync (`sync.js`). With a BGG username and API token the dialog first asks which kind (`SYNC_MODES`): **Normal** (BGG: entries
whose status changed since the last sync, new plays) or **Complete** (BGG: the whole collection, every game's details,
every play; games removed on BGG leave the collection) – closing it syncs nothing; the automatic sync is a normal one.
Then the BGG API (collection, details, plays: features/games/README.md › BGG; or, without a username or token, straight to the question: Import
CSV / Skip), then
`fixGameNames` (models, plans and games.json picked by a local name get BGG's English name + id), then Printables +
MakerWorld listings (`sources.js`: `printablesDates`, `makerworldModels`) paired with models by `matchListings`
(site id first, then title) for links and dates, and their counts (downloads, likes, makes, views / collections /
boosts) kept by `applyStats` (features/models/stats.js: `stats`, the previous Sync's in `statsPrev`). One report dialog: a line per step; a click on a step
lists what it synced – games new / changed (status, price, rating…) / gone and plays per game (features/games/sync-report.js),
each model's links, dates and count changes (`countChanges`), inserts updated on the site – and, in one row, what was read
without a change. Only steps with a row that `needsLook` (warn / err) open by themselves.
Printables' count fields (`likesCount downloadCount makesCount displayCount`) were read off the site, not
confirmed: when the API refuses them the listing is read again without them (dates only).

- Printables GraphQL (public, introspection disabled; fields found by probing): `userModels(userId, limit,
ordering)`, paged with `cursor` (not confirmed against the live API: when it's refused, one list of up to 300), `print(id){ name summary description firstPublish datePublished tags{name} images{filePath} }`.
- MakerWorld's profile id (3MF edit page): the author's own instance (`authorProfileId`: the default when it's
  theirs, else their first; instances other people added are skipped – maker from `instanceCreator.uid` /
  `designCreator.uid`, field names not confirmed live). Sync fetches it for models without one.
- Settings › Sync (`syncEvery`: manual / week / month, `lastSync`): `sync-schedule.js` `syncDue`; the automatic run
  (`runSync(…, { auto: true })`) has no dialog and no CSV question, and ends with a toast.
- Every request has a 30 s limit (core/net.js); one site failing doesn't stop the other.
- Never point automated browsers at the real sites (Cloudflare); the browser test serves stubs.
