# Sync (↻ in the top bar)

BGG is only fetched by Sync (`sync.js`): the BGG API (or, without a token, a dialog: Import CSV / Skip), then
`fixGameNames` (models, plans and games.json picked by a local name get BGG's English name + id), then Printables +
MakerWorld listings (`sources.js`: `printablesDates`, `makerworldModels`) paired with models by `matchListings`
(site id first, then title) for links and dates. One report dialog.

- Printables GraphQL (public, introspection disabled; fields found by probing): `userModels(userId, limit,
ordering)`, paged with `cursor` (not confirmed against the live API: when it's refused, one list of up to 300), `print(id){ name summary description firstPublish datePublished tags{name} images{filePath} }`.
- MakerWorld's profile id (3MF edit page): the author's own instance (`authorProfileId`: the default when it's
  theirs, else their first; instances other people added are skipped – maker from `instanceCreator.uid` /
  `designCreator.uid`, field names not confirmed live). Sync fetches it for models without one.
- Settings › Sync (`syncEvery`: manual / week / month, `lastSync`): `sync-schedule.js` `syncDue`; the automatic run
  (`runSync(…, { auto: true })`) has no dialog and no CSV question, and ends with a toast.
- Every request has a 30 s limit (core/net.js); one site failing doesn't stop the other.
- Never point automated browsers at the real sites (Cloudflare); the browser test serves stubs.
