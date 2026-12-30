# core: shared building blocks

Knows no feature (features import core, never the other way round).

```
lang.js, md.js, bbcode.js, text.js   languages, markdown subset, BBCode, names / titles / part files
search.js       searching by name in any language (norm, searchByName)
async.js        debounceAsync; busy(obj, key, fn): a busy / loading flag on while fn runs, off however it ends
link-name.js    a link's name from its page's title, on a click (page-title.js: the title read from the HTML, or a name
                made from the address; pure)
net.js          fetchTimeout: every network request (Sync, BGG, NBP, imports) fails after 30 s instead of hanging
filters.js      a list page's filters: their kinds, choices and presets, which rows pass, saved sets read back (Filters below)
id.js           newId(prefix): ids for new records (time + random: two pages never collide)
storage.js      entriesWithPrefix: chrome.storage entries by key prefix (the queues) without reading everything
zip.js          ZIP files read (releases, model files, backups) and made (backups); no labels at load: the worker loads it
image.js        pictures made smaller: toWebp (covers), smallerPhoto (photos fetched from a site: WebP, at most 1600 px),
                 renderEdit / encodeEdit (a photo with its edit done: at most 2400 px, WebP 85 % / JPG 88 %, lower when it
                 would be no smaller than the file it's from)
photo-edit.js    a photo's edit as numbers: turn, straightening, crop, colours (<g-photo-editor>)
privacy.js      personal details in page text (PERSONAL, redactLines): practice pages, the fixtures test
messages.js     every channel between the extension's parts (runtime messages, panel commands, storage keys)
data/
  store.js      ConfigStore: the config folder's files (a profile's folder; SHARED_FILES in the Graal folder);
                folder handles in IndexedDB (kvGet / kvSet)
  profiles.js   profiles: a folder each in the Graal folder's profiles/ (names, create, rename, the one open)
  json-file.js  JsonFile: one JSON file – read, merge-safe save, update, lock, check, backup
  merge.js      merge3: three-way merge (each side's changes kept; where both changed a value this tab wins)
  backups.js    backups/<time>.zip: all the config files as they were (made, which stay, restored, the older kind converted)
  autosave.js   autosave: a page's data saved a moment after it changes; saveStatus (the status line); watchBurst
page/           classic scripts injected into a site's page before a panel's own page script (no imports):
  panel-frame.js  a panel there: its iframe, dragging, resizing, the remembered place, the panel <-> page messages
  picker.js       picking an element by clicking it (the click never reaches the page), selectors that find it again
ui/             dom (toast, confirmModal, debounce, fmtDate), tabs (flash: show a setting found), marks
  rich-surface.js  RichSurface: an editable rich text area and what a toolbar does to it (the selection kept, the
                browser's commands, an element around the selection, Backspace at a block's start, "- " makes a
                list, undo / redo); the forum editor and the template editor each hold one
  rich-blocks.js  its blocks (useBlocks: a quote, a spoiler, a box): selected whole by a click on their heading, the
                caret beside them (gap) with no line added; both looks: rich-surface.css (`static sheets`)
  rich-links.js  its links: the one at the caret, changed or taken away (`<g-link-bubble>`, extension/components, uses them)
  beside.js     besideStyle: where a small box goes beside a line (under it, above when there's no room, scrolling with it)
  theme.js      light / dark / system (Settings › Look) on <html data-theme>: a classic script first in every page's
                <head>; app/tokens.css's colours are light-dark(), so they follow it (in shadow roots too)
  edit-history.js  EditHistory: undo / redo steps as in a word processor (a word typed, deleting in a row, any
                other change), the caret with each
  component/    components: custom elements with an .html template, .css and a class, re-rendered when data they
                read changes (docs/component-framework.md): component (define, Component), template (parse -> plan,
                pure), bind (plan -> DOM, patches), styles
vendor/         reactivity.js: @vue/reactivity 3.5.46, unchanged (the components' reactivity)
```

## Filters

Games, Orders, Stats › Plays and Models filter the same way. Each has a pure `filters.js` (`FILTERS`: what each filter
holds, `GROUPS`: the panel's categories, `TESTS`: which rows pass) and a `<page>-filters.js` making `filters` with
app/page-filters.js `pageFilters()`: a row's facts, the values to pick, the words (`name_`, `group_`, `opt_<filter>_<choice>`;
the ones pages share: app/page-filters.labels.json). `<g-filter-panel filters={filters}>` draws the button, the panel and the
chips; column menus call the same object.

- Ranges include both ends. What can't be (from over to, outside `min` / `max`, a fraction where `whole`) is marked in its
  field with the reason (`problemOf`) and doesn't filter: no chip, not counted.
- **A preset is kept by its name** (`{ pick: "lastYear" }`) and turned into a range when used (`resolved`): "Last year" and
  "Over the average" follow the day, the tab and the currency.
- **Saved sets** are in settings.json `filterSets`: `{ id, page, name, filters, currency? }` (currency: only with typed amounts;
  applying goes back to it). Applying replaces the filters that are on.
- **A filter, choice or value Graal no longer has** is left out of a set's summary and of what's applied (`readFilters`); the
  file keeps it. Renaming a filter or a choice therefore drops it from people's sets, unless a clean-up renames it there too
  (app/migrations.js runs on bgg.json only today: settings.json would need adding).

## Saving data (data/)

Every config file goes through `JsonFile` (via `ConfigStore.file(path)`):

- **Merge-safe**: `save(value)` re-reads the file; if it changed since this tab read it (another tab, the capture
  panel, an edit by hand), it merges three ways and updates `value` in place (`onMerged` → the app's notice and log).
  A file that exists though this tab never read it (another tab created it meanwhile) is merged too.
- **One held object**: `read()` hands out an object; reading again merges the file into _that same object_ (its
  unsaved edits kept), never a new one, so pages and rows holding it or its parts stay current. `refresh(value)`
  does the same for an object the app made itself (state.js `reloadBgg`). Updates are in place all the way down
  (`assignInPlace`: nested objects, and array items with the same `id`, keep their identity). Never replace
  `state.bgg` (or another loaded object) with a fresh read.
- **Arrays merge item by item** when their items have a key: objects with unique `id`s (plans) or unique strings /
  numbers (names, photo order). Other arrays are one value (this tab's wins, reported as a conflict).
- **Deleted stays deleted** for models/ (`staysDeleted`): a model moved to trash isn't written back by a save still
  waiting in another tab (`DeletedElsewhere`); `ConfigStore.idTaken` keeps a trashed id from being reused.
- **Locked**: saves of one file run one at a time, across all the extension's pages (`navigator.locks`
  `mg-file:<path>`).
- **Checked**: a `validate` function (bgg.json + orders.json: features/games/validate.js `checkBgg`) runs first; errors stop the
  save (`InvalidData`), warnings are returned.
- **Backed up** (`backups.js`): before a save changes something, at most every 10 minutes, every JSON file of the
  folder goes into one ZIP, `backups/<time>.zip` (not logs/, training/, thumbs/, trash/). So a day's first backup is
  what was there before that day's changes. A failed backup never blocks the save.
  - **Which stay** (`kept`): the newest 5, and the first of each of the last 10 days, 10 weeks and 12 months _that have
    one_ (a busy day or a long break costs no older ones); also the newest 5 made with Back up now (`-manual`) and the
    newest 5 made before a restore (`-before-restore`).
  - **Restore** (`ConfigStore.restoreBackup`, Settings › Backups): the ZIP's checksums first, then a backup of what's
    there now, then every file written under its lock; a file added since goes. chrome.storage `restoredAt` then
    opens every Graal tab again.
  - **The older kind** (`backups/<file>/<time>.json`) is converted when a profile opens (`convertOldBackups`): a ZIP
    for each time that would stay, each file as its first copy at or after that time (a copy was made just before a
    change), else as it is now. The old copies go once every ZIP was read back; `backups/converted.json` is there while they're
    being removed. Other folders in backups/ (`before-section-templates/`…) aren't touched.
  - rates.json is shared by the profiles: backed up alone, in the Graal folder's backups/, only a few kept.
- `update(fn)` changes the file as it is on disk (read, fn, write, under the lock): for appends and for applying a
  change from a page without its in-memory copy (the capture panel, captured purchases). The object this tab holds
  gets the change too, so its next save doesn't revert it.
- **bgg.json + orders.json**: one object in memory (the collection with `orders`), two files – bgg.json doesn't
  store `orders` (`omit`), orders.json is the orders map. Read and write them only with `ConfigStore.bgg()`,
  `refreshBgg(db)`, `saveBgg(db)` and `updateBgg(fn)`: checked together (`checkBgg` sees both), under the `mg-bgg`
  lock. A bgg.json from before the split is upgraded on first use (logged).
- **Publish jobs** (IndexedDB): `saveJob` keeps each file under its own key (`jobfile:<site>:<n>`, stored from disk,
  never copied into memory), the job (`job:<site>`) placeholders; `loadJob` puts the files back, `clearJob` forgets
  both.
- **Saving by itself** (`autosave.js`): a page saves its data with `persist = autosave(save, { delay, what })` and
  calls `persist()` after a change (or a deep `watchBurst` over the data does: one call per burst of changes);
  `persist.flush()` saves now (leaving, opening other data), `persist.cancel()` forgets, `persist.state.dirty` is
  true until it's saved. `save()` may return `{ blocked: reason, …values }` (not saved yet, e.g. a new model without
  a title) or `{ notice: key, …values }` (news: a new template version). What happened goes to `saveStatus`, which
  the sidebar's `<g-save-status>` (app/components/saveStatus) words: the mark beside Graal's name, and a toast for a failure or
  news – data modules have no words. `statusNote(text)` puts a note there instead (publishing's progress),
  `saveFailed(e, what)` reports a failure saved another way.
- `ConfigStore.log(kind, text, details, { attention })` appends to `logs/activity-YYYY-MM.json` (entries keyed by id, so two tabs
  never lose each other's); `activity(months)` reads it with their ids, `seeLog(entry)` marks one that wanted a look
  as seen (features/log: Settings › Log).

Tests: tests/data.test.js, tests/backups.test.js (an in-memory folder), tests/merge.test.js.
