# Publish: filling the sites' forms

Graal fills Printables', MakerWorld's and the gry-planszowe.pl forum's forms and attaches files. **It never
clicks the site's final Publish / Submit / Wyślij button**; it only watches it to record what you published.

```
page/*.js      the page scripts on the three sites (manifest content_scripts, in order: dom, fill, attach,
               choose, main; they share globalThis.__mgPublish): the panel's frame and its commands
panel.html/js  the panel (an iframe): <g-publish-panel> (components/publishPanel); panel-data.js: its state, messages,
               preparing, steps (Fill, Fill all in lanes), results
sites.js       what each step does on each site (text-based selectors)
job.js         buildJob(data, …): files + texts in the site's language -> IndexedDB job:<site> (each file on its
               own key: core/data/store.js saveJob); update plans. `data`: the app's state, or the panel's workspace
results.js     applySiteResults: what the site's button did -> links, dates, manifests on the models; after a new
               MakerWorld publish it looks the link up in your listings (MakerWorld lands on a list page)
```

- Recording what you published (page/main.js): your click on the site's Publish / Update / Save is only noted
  (`submit:<site>`, the panel adds the files). It becomes `result:<site>:<model>` once the site takes you off the
  form (checked at each page load and address change; the landing page gives Printables' and the forum's link), or
  when you press "It's saved – record it" in the panel (`confirmSubmit`), for a site that stays on the form after
  saving. A form the site refused records nothing; a note older than 10 minutes is dropped. The decision and the
  landing page's link: models/published.js `submitResult` (tests/panels.test.js). Once recorded, background.js
  drops the job's stored files; a MakerWorld model without its print profile gets it (the author's own) right away.
- Site pages follow the address with Chrome's Navigation API (a 700 ms check only without it).
- Content hashes of the files are remembered (IndexedDB `hash:<name>|<size>|<modified>`): an unchanged file isn't
  read again for a job or an update check.
- Commands: `core/messages.js` PUBLISH_PANEL (tests/structure.test.js checks each is handled). Steps must be safe
  to run twice: `attach` skips files already handed to that field in this tab; `addTags` skips existing chips
  (a full MakerWorld listing refuses new ones: it says which, and which older tags to remove);
  `choose` never un-ticks. Fill all runs lanes in parallel (uploads in one, typing in the other; a step can set
  `lane` and `after`).
- Printables: `<label for=f-category-…>Main category (required)</label>` + a button opening a list; Board Games under
  Toys & Games → Subcategory. Photos one by one (`oneByOne`) so the order holds.
- MakerWorld: step 1 has a 3MF field before the STL field (`prefer: "stl" | "3mf"`); step 2 has "Web/App cover 4:3",
  "App cover 3:4" (one picture each, a crop popup the user confirms: `waitDialog`) and "Real life photos (0 / 16)"
  (`near`). The category is a quick search (`pickPath` with `search`). No AI question. Its pages are behind
  Cloudflare; `/api/v1` is open.
- Forum: phpBB reply form `posting.php?mode=reply&t=78713` (the user's topic); `#subject`, `#message` (BBCode: b, i, u,
  s, quote, code, list, \*, img, url, color, size, media, spoiler, user; `[hr]` doesn't work). Images go through a
  postimages.org popup (not automated; the user said leave it).
- Updates: a model with a link on the site opens its edit page; only new / changed files are attached
  (`published[site].files` manifest, SHA-1); without a manifest `planUpdate` compares with the site's file list
  (Printables `stls { name fileSize created folder }`, MakerWorld `designExtension.model_files`, checked
  2026-11-26). Newer + same size = changed with a "maybe only re-exported" note.
- The panel opens by itself (page/main.js) only on a new / edit page while a job started in Graal waits (`job:<site>`,
  at most a day old); elsewhere, and while you just browse, the launcher (the round button) opens it.
- The panel on an edit page prepares the update itself or asks background.js to open `#/prepare/…` when the
  folders need a click (app/prepare.js). The app keeps `modelIndex` in chrome.storage for the panel.
- The selectors are text heuristics checked only against the stubs: tune them with the user when a step reports
  "not found".
