# Graal

Chrome extension (Manifest V3, plain JS modules, no build step) for the user's board game inserts and collection:
writing, storing and publishing insert listings on Printables, MakerWorld and the Polish forum gry-planszowe.pl; other
people's inserts (by link: Printables, MakerWorld, shops); their BGG collection with what they paid (prices, orders, shipping, materials); capturing shop orders. User docs:
README.md (short, for non-developers: see "Keeping README.md up to date"). Planned work: ROADMAP.md. The component framework (the Games page is built on it): docs/component-framework.md. Colours, font sizes and spaces: docs/design-tokens.md.

## Start here (a new session)

0. **House style**: `.claude/skills/mygrail-conventions/SKILL.md` (code style, class structure, templates, styles,
   shared components). Follow it for every change; it's the reference for reviews too.
1. Then this file, then the README of the area you work on: `extension/features/<feature>/README.md` (orders, games,
   models, inserts, filaments, publish, sync, settings, sell, buy, earnings, stats, posts, slicing, presets, update, forum-editor), `extension/core/README.md` (saving data, shared parts), `extension/features/orders/rules/README.md` (the order reader's rule files).
2. `npm install` once (dev tools only), then `npm run verify` – it must pass before and after your change; run
   `npm run test:e2e` too for anything the user sees (it needs the project's `.venv` with Playwright:
   `python -m venv .venv` + `.venv\Scripts\pip install -r requirements-dev.txt`).
3. The user's data lives in their Graal folder (`D:\3dPrints\_MyGrail_` on their machine): a folder per profile,
   `profiles/<name>/` (the config folder: bgg.json, models/, templates/ (model/, sell/, list/), portals.json, delivery.json, sell.json,
   inserts.json, orders.json, earnings.json, presets.json, forums.json, rules/orders.json, training/, backups/, logs/), and rates.json shared by all
   (core/data/profiles.js). Don't edit it while the app could be open; if you must, the app's
   merge keeps both sides – and a backup exists.

## Commands

- `npm test`: unit tests (Node's runner, `tests/**/*.test.js`; they import the extension's modules directly).
- `npm run test:e2e`: the browser test (`e2e/smoke.py`: headless Chromium with the extension, an OPFS sandbox as the
  config folder, stub Printables / MakerWorld / forum / shop / GitHub pages). Each run starts from a clean config
  folder. On a failure it prints the page errors it collected. Takes ~4 minutes. It runs in stages, one per area
  (`e2e/stages/<stage>.py`, their order in `e2e/stages/__init__.py`; `NEEDS`: the stages whose state it builds
  on): `npm run test:e2e -- --only sell,teach` runs those and what they need; `--list` lists them.
- `npm run test:changed`: `npm run verify`, then the browser test's stages for what changed since `main`
  (`e2e/areas.json` maps the code to stages; shared code runs them all; `-- --dry` says which). A new feature or
  stage: add it to `e2e/areas.json`.
- `npm run verify`: format check, lint, type check, unit tests.
- `npm run format` (Prettier, 120 columns; components and the framework: 4 spaces, 200 columns, single quotes, their
  .html via js-beautify – .prettierrc.json overrides), `npm run lint` (ESLint: real mistakes), `npm run check` (tsc on files with
  `// @ts-check`).
- Order reader tests (tests/orders): `npm run orders:accept [page…]` (expected readings), `npm run orders:collection <bgg.json>` + `npm run orders:accept-matching` (what lines match in the user's collection),
  `npm run orders:training-report <config folder>`, `npm run orders:training-import <config folder> [file]`,
  `npm run orders:promote-rules <config>/rules/orders.json`. Always review the diff before accepting.
- Load in Chrome: `chrome://extensions` → Developer mode → Load unpacked → the repository's `extension/` folder (not
  the repository itself). No build: after edits reload the extension (and the page, for page scripts).

## Layout

```
extension/
  manifest.json, background.js   context menu / shortcut (capture an order), runtime messages
  app/        the Graal tab: app.js (router, refreshing a page in place), routes.js (the pages: `"model/:id"`…), state.js (the tab's singleton: loaded data, saving, start-up
              work, `app`), profiles.js (open / create / rename a profile: every tab opens again on it), reactive-state.js (the data as components see it: rs.bgg, rs.settings, dataVersion),
              bgg-sync.js (BGG sync works: a username and token; else what needs it is hidden or says so),
              features.js (Settings › Features: which parts of Graal are on, privacy), page-filters.js (a page's filters and saved sets of them),
              workspace.js (reading the data; read-only for the site panel), settings.js (defaults), migrations.js, setup.js, prepare.js,
              menu.js (the sidebar: narrow / wide, the page shown), tokens.css (the design tokens: every colour, size and space), app.css (what every page shares), components/ (the app's own screens: prepare-screen; the sidebar's parts: appNav, menuFlip, saveStatus, privacyToggle, tipJar, syncButton, profileSwitch; bggCredit: Powered by BGG under the pages)
  core/       shared, knows no feature (core/README.md): lang, md, bbcode, text, search, filters, async, privacy, messages,
              data/ (store, json-file, merge, backups), page/ (page scripts: a panel's frame, the picker), ui/ (dom,
              tabs, component/: the component framework), vendor/ (@vue/reactivity)
  components/ shared components (tab bar, stat tiles, switch, menu button, translatable field, rich text, column
              headers, photo editor, filter chips, filter panel, search field, fold card, confirm bar, popup, icon, link bubble): knows no feature
  features/
    orders/   capturing shop orders: reader/ + rules/ (JSON), page/ (page scripts), capture/ (the panel), data,
              purchases, Orders page, Recheck
    games/    BGG collection (bgg-xml: BGG's XML read, bgg-api: the API client, plays), prices, pieces (how many you have, sold), materials, rates,
              validate (bgg.json's check), problems, cards (card counts and sizes; cards/ + page/: the reader on BGG's Card Sets
              page), Games page
              (components/, games-data, view), lookup (the draw-time index)
    models/   Models page and model page (components/: models-page, model-page; models-data / model-data),
              stats (the sites' counts), photo-edits / photo-editing (edited photos: copies in the photos folder's graal-edited/, or replaced), photo-convert (Convert to WebP), sections/ (the model template: a section template, filled: a section edited as its finished text, its move from the old
              versioned one), template/ (the old one's parts), imports, plans, files
              (filament from 3MF / meshes: project-mesh, estimate; analysis: what was read, into the model; supports: read from the 3MF), published dates, context (lookups over the data), folders,
              games-json (games.json edits), Plans page (plans-data: Create / Update model; opened from Models); modelsHead: the page's tabs (My models, Other people's: features/inserts, Statistics)
    publish/  page scripts on the sites (page/), the publish panel, site steps, jobs, results
    sync/     ↻ Sync: BGG, Printables / MakerWorld listings; sync-schedule (Settings › Sync: by itself)
    log/      the Log, in Settings (#/settings/log; log-data; the "needs a look" count on the menu's Settings)
    settings/ Settings page (#/settings/<tab>: components/, settings-data); the defaults are app/settings.js
    templates/ Templates page (#/templates) and section templates: engine/ (syntax, fill, outputs, the editor's
              HTML), the section template page (#/templates/model, /sell, /list, /month, /year, /want: template-data, kinds), the template editor
    update/   Graal's version and updates: releases (versions, notes), github (the newest release), install
              (writing a release into Graal's own folder), update-data (Settings' version box, What's new)
    forum-editor/ the rich editor on phpBB forums (Settings › Features): tree (BBCode <-> a tree), render / from-dom
              (the editor's HTML and the preview's, and back), requests (the preview request, limits.json, Teach these,
              @mentions), profiles (forums.json), page/editor.js (on the forum: finds the boxes, answers the editor),
              editor/ (the iframe: editor-data, surface, forum), recognise/ (the window turning it on for a forum)
    filaments/ the filaments you print with (Settings › Materials; found in SpoolmanDB), what a model or insert was printed
              with (suggested from its 3MF), their price per kg and density in every cost and estimate: filaments (pure),
              filaments-data, components/
    inserts/  other people's inserts: Models › Other people's (#/inserts, #/insert/<id>), reading a link (sources: Printables /
              MakerWorld APIs; grab + shop + shops.json: a shop's page, also from its tab by the right-click item),
              files (the inserts folder: photos, 3MF, Analyze), inserts-data; their cost on the Games page
    stats/    the Stats page (#/stats/plays: the table of plays; #/stats: Spending, Plays, Collection; ⚙ Customize turns each statistic off, settings.json
              statsHidden): spending, value (cost per play / hour), play-figures, collection (pure), stats-data, components/
    posts/    posts written from your data (Stats › Posts #/stats/posts: a month, a year; Buy › Want to buy): period, figures,
              scope (the templates' variables), render (forum, Facebook, BGG), defaults (templates month / year / want),
              posts-data, components/
    slicing/  (Settings › Features: Slicing and presets, off at first) the exact filament of your 3MFs from the slicer installed (Bambu Studio, OrcaSlicer, PrusaSlicer): slicers (pure), slicing (a run),
              slice.bat (the script Windows runs), components/ (Slice on the Models page and a model's Numbers, what failed)
    presets/  (the same switch) Update presets on the Models page: your 3MFs with the slicers' presets as they are now: library (presets read), project (what changes; both pure),
              presets-data (preview, update, copies in graal-backup/, Restore; presets.json), components/
    earnings/ what you earned (earnings.json): Market › Sales (#/sales, with Selling: offers' sales and ones without an offer) and
              Models › Tips (#/tips, Settings › Features: Tips, off at first: PayPal's report read, by model and site): book, things,
              paypal (pure), earnings-data, components/
    buy/      the Market's Buy page (#/buy, Settings › Features: Buying, off at first): missing.js (the expansions of your owned
              games you don't have), buy-data, components/
    sell/     selling: the Market's Sell page (marketHead: the switch to Buy and Sales; #/sell, #/sell/<id>: offers.js, sell-data.js, sell.json in the config folder; Consider selling: consider.js, consider-data.js), the sell offer and list post templates (section
              templates: sections/ – scope, render, the move from the old template/; offer-sections: an offer's cards), the
              sale portals (portals.json built in + the config folder's portals.json: Settings › Portals), the carriers (delivery.json, the same way: Settings › Delivery) and
              teaching a portal's "new offer" form (teaching, teach-sync, page/teach.js, teach/: the panel), putting an offer up
              there (fill, fill-sync, fill/: the panel filling the taught form), facts (a game's BGG facts
              to a portal's own options)
tests/        unit tests; component.test.js (templates); tests/orders/ (pages + expected, matching, rules, teach, capture, privacy); data.test.js
              (validation, log, problems); backups.test.js; structure.test.js (paths, exports, components, messages)
e2e/          the browser test: smoke.py (setup, --only, the report), common.py (stubs, helpers), stages/ (an area
              each), areas.json (code -> stages, for test:changed)
scripts/      release.mjs (versions, release notes, install.json), test-changed.mjs
.github/      workflows: checks.yml (verify on develop and pull requests), release.yml (a release per new version on main);
              CONTRIBUTING.md, SECURITY.md, ISSUE_TEMPLATE/ (forms: a bug, a shop read wrong, an idea)
```

## Branches, commits and releases

- **develop** is where work goes; **main** only moves when a version is published (users and the update check
  see main's releases).
- **"commit"** (`.claude/skills/commit`): `npm run test:changed`, a Conventional Commits message (`feat(sell): …`;
  `Action needed:` / `BREAKING CHANGE:` lines for users), push to develop. No version bump.
- **"publish"** (`.claude/skills/publish`): everything tested (verify + the whole browser test), the version bumped
  (minor; major only when the user says – asked when something breaks), the notes written in
  `extension/releases.json` (English and Polish; CHANGELOG.md from it: `npm run changelog`), develop fast-forwarded
  onto main, both pushed. `.github/workflows/release.yml` then tags `v<version>` and publishes the GitHub release
  with `Graal-<version>.zip` (the extension folder + install.json).
- Versions are `major.minor` in `extension/manifest.json` (`npm run version:minor` / `version:major`); each has its
  notes in releases.json (tests/update.test.js checks the manifest's). What a release asks users to do (`action`)
  shows before updating, in What's new and in the Log (features/update/README.md).
- A data change code can fix is a migration (app/migrations.js), not something users must do.

## How code is organised

- **Pure logic is separate from the DOM and chrome.\*** (readers, catalog / session / teach, costs, data, problems,
  merge…), so it's unit tested. Pages and panels draw it.
- **Only the Graal tab's pages import `app/state.js`.** Logic modules get what they need as an argument: the
  data (`state`, or a panel's workspace: publish/job.js, models/context.js) or the app (`app` from state.js:
  publish/results.js, orders/panel-sync.js, games/collection.js). The site and capture panels never load it – the
  site panel reads the config folder with `openWorkspace()` (no start-up work). structure.test.js checks it.
- **Pure modules are type-checked**: `// @ts-check` (`npm run check`); give a parameter a JSDoc type where inference
  guesses wrong. New pure modules start with it; UI modules don't.
- **New UI is components** (docs/component-framework.md): a folder `name/name.{js,html,css}` -> `<g-name>`
  (camelCase file, kebab-case tag), templates with `{path}` bindings and `g:if` / `g:elseif` / `g:else` / `g:for` /
  `g:ref`; public props are `item = prop()`; the UI's text is the component's `<name>.labels.json` (`{labels.x}`,
  Settings › App language); data through `rs` (app/reactive-state.js), so a change shows everywhere it's read. Derived values on raw
  data read `dataVersion`. No element's own names (remove, click, title, lang…) for a component's members.
  structure.test.js checks every component's files and tags and parses every template.
- **A page built from components shares its state in a `*-data.js` module** (model-data.js, template-data.js,
  games-data.js, orders-data.js, settings-data.js, plans-data.js, log-data.js, buy-data.js, earnings-data.js, inserts-data.js, presets-data.js, stats-data.js, plays-data.js, posts-data.js): a reactive object its components read and write, and the functions acting on it. Something two
  pages repeat goes to `extension/components/` (it knows no feature) or, within a feature, a component both use.
  Keep files under ~500 lines; split by what the code is about.
- **Shared small rules**: network requests go through `fetchTimeout` (core/net.js), new record ids through
  `newId` (core/id.js), a page's saving through `autosave` (core/data/autosave.js: the sidebar's status line words
  how it went – no status text or save toasts in data modules), a busy / loading flag through `busy(obj, key, fn)`
  (core/async.js: turned off however fn ends). A page draw that looks up orders / bundles / expansions per row runs inside
  `indexed(db, draw)` (features/games/lookup.js): one index per draw instead of a scan per row.
- **Parts of Graal can be turned off** (Settings › Features, `app/features.js`: Orders & prices, Selling, Models /
  My models; Privacy): new UI of a part shows only while it's on (`features()` in components; a page: `ROUTE_FEATURES`),
  and a part that's off is as if its data didn't exist – hidden, never deleted or changed. A price, total or order
  link shown goes through `priv()` (privacy). features/settings/README.md › Parts of Graal.
- **Vocabulary and thresholds go in JSON, logic in JS**: the order reader's phrases and matching thresholds are in
  `features/orders/rules/*.json`. Add a phrase before adding code; the user's own rules (rules/orders.json in the
  config folder) are merged on top, per shop by host.
- **Every config file goes through `JsonFile`** (core/README.md): merge-safe, locked across the extension's pages,
  checked (bgg.json: `checkBgg`), backed up to backups/ (a ZIP of all of them: core/data/backups.js). Use `state.store.file(path)`; never write files another way.
- **What Graal does on its own is logged**: `state.store.log(kind, text, details, { attention })` (Settings › Log) –
  purchases, merges, migrations, rechecks, fixes, rules taught, publish lookups. `attention`: the entry wants a look
  (listed first on the Log page and counted on the sidebar's Settings until you mark it seen).
- **Data clean-ups are migrations** (app/migrations.js): named, in order, safe to run again, logged; recorded in
  bgg.json `migrations` and not run again (`always: true` for one that should).
- **Loaded data is held, never replaced**: re-reading a file merges into the object already held (core/README.md);
  to pick up another page's change use `reloadBgg()` / `JsonFile.refresh`, not `state.x = await store.x()`.
- **Messages** between the app, panels, page scripts and background, and the chrome.storage keys, are listed in
  core/messages.js; structure.test.js checks the handlers exist, every import resolves and every imported name is
  exported. Page scripts (core/page, features/orders/page, features/publish/page, features/sell/page) are classic
  scripts: no imports (a panel injected on demand: core/messages.js PAGE_SCRIPTS, its frame and picker first); the publish
  ones share `globalThis.__mgPublish` and load in the manifest's order.
- **Locks**: `mg-apply-purchases` (applying captured orders: the app's tabs and the capture panel), `mg-file:<path>`
  (each file's saves), `mg-slicing` (one slicing run at a time).

## Keeping README.md up to date

README.md is for people who use Graal, not developers: setup and features, easy to scan. After every change,
check whether it needs an edit, and make it in the same change:

- **Update it** when something a user sees or does changes: a new feature or page, a removed one, a renamed button or
  menu, a new setup step or setting, a new shortcut, a safety or privacy behaviour. Internal changes (refactors,
  tests, fixes that don't change what the user does) don't touch it.
- **Keep it short**: one quick sentence (a bullet) per thing, under the feature's `###` heading; no step-by-step
  detail, no internals (file names, modules, rules' formats), no history ("used to…"). How it works goes in the
  feature's own README (`extension/features/<feature>/README.md`).
- **Keep it navigable**: the Contents line at the top lists the `##` sections; a new feature area gets a `###`
  under Features, in the sidebar's order; a common problem goes in Troubleshooting as **symptom**: fix.
- The user's words and the app's own labels (bold for buttons and menus: **Publish to…**, **↻ Sync**); no personal
  data (Rules), example names are placeholders (`<your name>`).

## Rules

- **No personal data in the repository** (code, tests, test pages, docs, comments, commit messages): nothing about
  the user or any real person – names, usernames (a seller's too), addresses or their parts (a pickup point's
  description), phone numbers, emails, account ids, order / pledge / invoice / tracking numbers, card digits, bank
  accounts, the user's own data from the config folder. Game, product, shop and publisher names are fine. Test data
  is made up (`Jan Kowalski`, `ul. Długa 5`, `seller123`) or replaced with placeholders (`Numer zamówienia: XXXXX`,
  `**** **** **** XXXX`); a real page saved as a test page is redacted first, and tests/orders/privacy.test.js
  (core/privacy.js `PERSONAL`) must pass – add a pattern there when something slips through. When unsure whether
  something is personal, leave it out. The one exception: the author's own public tip links in
  app/components/tipJar/tipJar.js (the sidebar's **Tip**), there on the user's say-so; no other copy of them.
- Never point automated browsers at the real printables.com / makerworld.com (Cloudflare bot checks), shops or
  etsy.com. The browser test uses stub pages (Playwright doesn't route tabs the extension opens; Recheck isn't in it).
- Never click a site's final Publish / Submit / Wyślij button (the forum editor never clicks anything; its requests
  are previews only: features/forum-editor/requests.js FORBIDDEN, checked again in its page script); on shops nothing irreversible (the page reader only
  opens collapsed "show products" lists). In code: publish/page/dom.js `FINAL_BUTTON` – choose.js `press()` (the
  page scripts' only click) refuses those buttons, main.js records your click on them; structure.test.js checks it.
- Every chrome.storage key is listed in core/messages.js `STORAGE` (structure.test.js fails on one that isn't).
- Data lives as files in the user's config folder, never only in browser storage (chrome.storage is a channel to the
  panels). The BGG token stays in chrome.storage. No addresses are read or kept from order pages; practice pages are
  redacted (core/privacy.js); test pages are checked for personal details (tests/orders/privacy.test.js).
- Don't probe BGG's undocumented internal endpoints. The card reader (features/games/cards) reads only the page shown,
  started by the user, at a person's pace.
- Commit and push only when the user says so ("commit", "publish": the skills above); never commit to main except
  by publishing, never force-push, never tag (the release workflow does).
- The code is under a personal-use license (LICENSE): don't add third-party code whose license conflicts with it
  without asking.

## Gotchas

- Editing files with Python: a non-raw string turns `"\b"` into a backspace character, and shell heredocs eat
  backslashes. Write the script to a file with raw strings, or use the Edit tool. Invisible characters
  (non-breaking spaces, combining marks) belong in regexes as `\u00a0`-style escapes, not literally – some tools turn
  escapes into the raw characters (the Write and Edit tools and shell heredocs included); structure.test.js fails on
  them. Put such an escape in with a Node one-liner (`String.fromCharCode(92) + "u0300"`).
- Nothing background.js loads (core/data/store.js and what it imports) may have a top-level `await` (labels read at load):
  Chrome doesn't start the worker then. structure.test.js checks it.
- With the regex `u` flag, `\-` outside a character class is an error (the order rules compile with `iu`).
- Prettier rewraps long lines: an edit script matching a line exactly can miss after `npm run format`.
- Mock shop pages in tests must be served with `charset=utf-8`.
- The capture panel can save straight into the config folder (direct-save.js); when it can't, it queues for the app.
  Code that applies a purchase must hold the `mg-apply-purchases` lock.
