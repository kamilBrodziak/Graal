# Inserts: other people's inserts

```
insert.js        an insert's shape (inserts.json), sourceOf / siteIdOf (a link), newInsert / applyFetched (what was
                 read goes in, your fields stay), STATUSES, insertCost / counts (the Games page), the description's
                 HTML -> markdown -> HTML, guessGame / guessExpansions (the title against your collection) (pure)
sources.js       Printables (GraphQL `print`) and MakerWorld (/design-service/design/<id>) -> a draft (fromPrintables /
                 fromMakerworld: pure)
grab.js          a shop's product page read into plain data: run on the tab (background.js, right-click) or on a page
                 the app fetched (DOMParser) – one self-contained function
shop.js          that reading -> a draft (fromReading: the platform's own JSON, JSON-LD Product, the platform's
                 places, OpenGraph), a Shopify product's JSON (fromShopify), prices and currencies in text (pure)
shops.json       the platforms: told by host or a sign in the HTML; their description / price / gallery selectors and
                 embedded JSON; currency signs; a host's currency
read.js          readLink (a link -> a draft: the APIs, or the shop's page fetched), askShopAccess (from a click),
                 refreshSiteInserts (↻ Sync)
files.js         an insert's folder in the inserts folder: photos, MakerWorld's 3MF, files added from disk (a ZIP
                 unpacked), Analyze (features/models/files.js analyze)
inserts-data.js  what the pages share: the list's view, adding (addDraft / addByLink / applyCaptured), refetch,
                 trash, the game; amountOf / sourceName as shown
inserts-page.js  #/inserts: <g-inserts-page>
insert-page.js   #/insert/<id>: <g-insert-page> (<g-insert-about>, <g-insert-files>)
```

- A part of Graal: **Models** (Settings › Features, `features.models`); **My models** under it is your own models
  (`myModels`), switched apart. With Models off the Inserts page, the Games page's Insert column / tab and the
  right-click item go (chrome.storage `appFeatures.models`); inserts.json stays.
- inserts.json `{ inserts: { <id>: insert } }`: `source` (printables | makerworld | shop), `siteId`, `url`; what the
  site gave (title, author, license, description – markdown, tags, images – addresses, files, profiles –
  `{ id, title, grams, minutes, material, maker }`, price, variants, stats, published / updated); yours (`game` – a
  BGG id, `gameName`, `expansions: { <bgg id>: true }`, `status`, `profileId`, `grams` / `gramsOwn` – typed or
  read by Analyze, `paid: { amount, currency, date }`, notes, `folder` – in the inserts folder, `saved: { images:
[{ url, file }], files }`, `analysis`, `trashed`). Refresh / Sync change only the site's part (insert.js
  SITE_FIELDS).
- Status by kind (`kindOf`: a shop's product is "buy", a site's model "print"): idea, planned, (ordered), have. One
  that's printed / ordered / bought counts in its game's total (games-data.js `usedInsert`, costs.js
  `materials.insertPrice`); the Games page's Insert tab picks among your models and these (`insertModel`: a model id or
  `ins:<id>`).
- The game: `guessGame` – the longest name of your collection's games (any language: BGG's, yours, games.json's)
  whose words are all in the title (owned games win a tie); expansions: an expansion's own part of its name (after
  "Game: " or " – ") all in the title.

## Reading

- Printables' GraphQL (public; fields checked against the live API 2026-12-13): `print(id)` with `user`, `license`,
  `stls` / `gcodes` (`weight` grams, `printDuration` hours, `material`) / `slas` / `otherFiles`, counts. A G-code with
  a weight is a print profile. When a field is refused, the basic fields (the ones Sync uses) are asked again.
- MakerWorld's design (public API; checked 2026-12-13): `designExtension.design_pictures`, `model_files`,
  `instances` (`weight` grams, `prediction` seconds, `instanceFilaments`, `instanceCreator`), `designCreator`,
  `license`. The default profile first.
- Shops: the page fetched (the shop's access asked with your click: optional host permission), read by grab.js +
  shop.js; a Shopify shop's `<product>.json` instead. A shop that refuses (403: a bot check – Etsy) – right-click
  › **Graal: add this insert** reads the open tab instead (background.js `addInsert`, `insertCaptured:<time>` in
  chrome.storage, added by the Inserts page). On Printables / MakerWorld the right-click notes the model's address
  only (the app reads the API).
- A new shop platform: its entry in shops.json (`hosts` or `signs`, then `description` / `price` / `gallery` /
  `json`); logic only when JSON-LD and those aren't enough. Checked platforms (2026-12-13): redrewno.pl (own JSON
  `data-rd-zdjecia` / `data-rd-warianty`, no JSON-LD), Shoper (grybezpradu.eu: thin JSON-LD, the price and gallery
  from the page), PrestaShop (aleplanszowki.pl: full JSON-LD).

## Files

- The inserts folder: per profile, this browser's IndexedDB `insertsRoot:<profile>` (Settings › Folders), read and
  written (photos, files) – not the models folder. An insert's folder: `<game slug>/<title slug>/`, photos in
  `photos/` (`NN-name`; WebP at most 1600 px where that's smaller than the site's file or the one you added: core/image.js; Settings' photo choices don't touch these), model files
  beside them.
- Printables' download link (`getDownloadLink`) wants a Turnstile check only its page passes: Files page ↗ opens it,
  you download, **Add files…** copies them in. MakerWorld's `/design-service/instance/<profile>/f3mf?type=download`
  works with your MakerWorld login (credentials included); refused: the same way as Printables.
- **Analyze**: the folder's 3MF (a sliced one's filament) and STLs (an estimate), as a model's; the grams become the
  insert's own (`gramsOwn`).
