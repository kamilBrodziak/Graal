# Models: writing the listings

```
models-page.js     #/ : mounts <g-models-page> – your models as cards (search, sort, filters) and the
                   Statistics tab; models-data.js: the view state, covers, number formats;
                   filters.js, models-filters.js: the filters (core/README.md › Filters) and the models they leave, sorted
model-page.js      #/model/<id>, #/model/new: mounts <g-model-page> (opens a copy: model-data.js openModel);
                   model-data.js: the open model (reactive, saved by itself), language, checks, marks, publishing;
                   model-actions.js: copy, publish job, photo thumbnails
stats.js           (pure) the sites' counts Sync keeps (stats / statsPrev) and what the pages work out from them
components/        the pages' components (docs/component-framework.md); model.css: what the form parts share,
                   page.css: the model page's and the template page's shell (title, rail, form, preview)
sections/          (pure) the model template (a section template: features/templates/README.md): a model's variables
                   and inputs (scope), rendering it for a site (render), what goes out untranslated (check), the move
                   from the old versioned template (convert, migrate). The template page is features/templates.
template.js        the old versioned template's parts (template/: defaults, titleFor, plans, expansions…): still
                   used for titles, plans, expansions and by the move to section templates
importer.js        a published listing's HTML -> a model; import-page.js (#/import, opened from Settings: <g-import-page>,
                   import-data.js fetches, matches and imports)
plans-page.js      #/plans: mounts <g-plans-page> (plans.json); plans-data.js: the plans (reactive, saved by
                   themselves), the view (tab, language, open plans, the question asked), moving, the forum lines,
                   Create model / Update model
photo-edits.js     edited photos on disk: a copy in the photos folder's `graal-edited/` with `files.photoEdits[name] = { file,
                   edit }` (an extra set: its own `photoEdits`), or the original replaced by a WebP – settings.json
                   `photoEdits.models` / `.sell`: copy | webp | replace. The new file is written and checked before the
                   original goes; its new name follows in every model and offer on that folder
photo-editing.js   the mixin of the photo lists (modelPhotos, sell's sellOfferPhotos) around <g-photo-editor>
photo-convert.js   Convert to WebP (<g-convert-photos>): a model's or a sale offer's (`kind`) photos whose used file isn't WebP;
                   an offer on a model's photos doesn't replace them unless your models' setting does (keepMode); "last modified" stays and the
                   sites' recorded fingerprints follow (published.js carryPhoto), so an update doesn't upload them again
files.js           folder scans (analyze): STL / 3MF / photos, sizes, filament; threemf.js + zip.js read 3MF and STL
tips.js            (pure) a model's tip link: yours (settings.json `tipUrl`) with, on PayPal, the model, the site and the
                   model's `tipCode` (6 characters, made once: app/state.js giveTipCode) as what the tip is for
published.js       dates, site files manifests, diffs against what a site has
```

## The model page (components)

`<g-model-page>` holds the header (title, language, the Publish menu –
each site in its language –, ⋯ Add a note / Duplicate / Move to trash), the private note, `modelRail` (cover, tabs, on Description the outline of the
sections, Find a setting), `modelStrip` (one line: each site up to date / behind / what a publish needs, the
downloads and likes together; the rest on Statistics), the form's tabs (`modelBasics` + `modelHolds` + `modelTags`, `modelFiles` with `modelSiteFiles` +
`modelNumbers` + `modelPhotos`, a `modelSection` per template section – on / off, its text filled in and
edited in place (`<g-template-editor values>`; sections/filled.js), its inputs, `modelFeatures` and `modelUpdates` under
**⋯ › Show the fields** –), the sticky `modelPreview` and `modelStats`. Every tab is drawn (hidden ones too), so Find a setting
searches them all. The Description section you're on (`mp.sec`: picked in the outline or the preview, or the one
you type in) is outlined in the preview, which scrolls to it.

- The model is `mp.model` (model-data.js): a reactive copy. A component writes through it; a deep watch then bumps
  `mp.rev` (what derived values read: preview, checks), keeps the generated title in step and saves (`autosave`; a new model
  without a title waits for one, and leaving asks first). A
  change to only `published` (links, dates, numbers) saves without moving "last modified". After a change made on
  the raw model (a state.js call given `toRaw`), call `changed()`.
- Translatable texts are the shared `<g-tr-field>`; field keys (`data-fkey`, the checks' keys: "title",
  "in:sleeves", "in:notes_custom:0"…) give the yellow (would go out in English) and red (Publish found it
  missing) outlines through core/ui/marks.js, and `goTo(it)` switches to the field's tab and reveals it.
- Basics reads like the listing: its texts are fields without a frame (the hooks of `<g-tr-field>` and `<g-suggest-field>`). Typing
  over a generated title makes it your own (`customTitle`), emptying it goes back.
- Expansions and upgrades are chips in Basics (`modelHolds`; upgrades when a section of the template reads `upgrades`): a click opens the
  note, leaving out and removing. holds.js is what it shares with Plans' list (`modelExpansions`).

## Filament (Analyze, files.js)

Per 3MF: the grams a sliced one has itself (`Metadata/slice_info.config`; only an exported sliced file does, saving a project
doesn't keep them), else what Slice found (features/slicing, `files.sliced`), else an estimate; summed over the selected
3MFs, or estimated from the STLs without one (part copies `_x2` counted, optional parts not). Any estimate in it sets
`stats.filamentEstimated` (shown "~" in the editor and on the Games page). Typing the figure clears it, and the files'
own shows beside it. `analysis.js` writes what was read into the model, for the page and for Slice.

The estimate (`estimate.js`, on what `project-mesh.js` reads from the project): each part on a grid of columns; walls by
the distance from the edge, tops and bottoms by the distance from a surface, the rest at its infill; painted faces, changes
of filament (flushing, the prime tower) by layer; × the filament's density (the one picked in Printed with, else the
3MF's). No supports. Against Bambu Studio on 36 real projects: 1.4 % off on average, 4 % at most; painted colours within a
few grams. A new way to count: raise `ESTIMATE` (analysis.js), and models are read again when they're opened.

## Model data

- Files in the config folder (`models/<id>.json`); a model's files folder: inside the models root `folder` is a
  relative path; elsewhere `folderRef` + IndexedDB `dir:<ref>`. Always go through `modelDir(files, ask)`
  (app/state.js); own-folder handles need read permission again after a restart (`NeedsPermission`, ask from a click).
- Editor keys (`data-fkey`: `title`, `game`, `var:printSettings`, `in:id`, `in:id:i`, `exp:name`,
  `feat:id:title|text`, `upd:i`, `plan:id`…): `untranslated` and the publish check use them to outline (`.untr`,
  `.invalid`) and jump (`reveal`, core/ui/marks.js). One element per key.
- Expansions / upgrades: names shared per game (games.json), on/off per model (`model.expansions[name]`,
  `model.upgrades[name]`), per-model notes.
- `{{box}}` (AUTO_VARS): the model's game's box size from BGG (context.js `gameBox`: `boxOf` in features/games/bgg.js),
  given to the renderer as `ctx.box`; an item using it is left out (and not linted) while BGG has no size. The default
  template's Supports has a Box line; templates saved before it don't – add one there.
- Titles: with `customTitle === false`, `autoTitle(game, { count, allIn }, template.titlePattern)`; `titleFor`
  per language and site (forum: "Inserty - {{game}}" in Polish).
- Dates: `createdAt`, `updatedLocal` (last modified in Graal), `published[site].date` / `.updated`; compare with
  `Date.parse`. `saveModel(m, { touch: false })` saves bookkeeping without moving "last modified".
- Folder matching (`matchFolder`): only an exact word match or the single folder containing all the words.

## Templates and languages

- The model template is `templates/sections/model.json` (no versions, no translations: a site's own version of a
  section instead). The old `templates/model/vN.json` are kept, read only by the move and the importer.
- Languages (core/lang.js): `LANGS` is one shared array (read it at render time). English is the base; translations
  sit next to the field as `obj.i18n[lang][field]`; model maps in `model.i18n[lang]`, section state in
  `st.i18n[lang]` (custom items by index: `spliceTr`). Rendering never reads i18n directly: `localizeModel` makes a copy in that language with English fallback. `settings.langs[site]` is each site's language.
- `<g-switch-toggle>` for on/off settings; a checkbox only for picking items from a list.
- Find a setting is the shared `<g-find-box>`: the model page searches what its tabs draw (every tab is drawn, the
  hidden ones too), the template page doesn't have one.

## The Plans page (components)

Opened by **Plans** on the Models page. `<g-plans-page>` holds the toolbar (the language the texts are written in, + Plan), the tabs (Updates of existing
inserts / New inserts / Done), on New inserts the games you own with no model and no plan (+ a plan in a click), and
a `<g-plan-row>` per plan – a `<g-fold-card>`: ⋮⋮ (drag, or ↑ ↓ on it: the order of plans.json is the order the forum
lists them in), the cover, the game, the text, what it covers, × (asks with `<g-confirm-bar>`). Open: the game, the
text (`<g-tr-field>`, field key `plan:<id>`: a model's "translate this plan" link opens it), "In forum posts", the
plan's line as the forum post lists it (`planLine`, template/model.js: the expansions or ALL IN and the upgrades
after the game, unless the section's format places `{{expansions}}` itself), and `<g-model-expansions>`
for the expansions and upgrades (the game's list, as on the model page; for an update, what the model already has is
ticked and locked).

- A plan: `{ id, kind: "update" | "new", game, bggId?, text, i18n, expansions: { name: true }, upgrades, allIn,
post (false: kept out of forum posts), model (an update's model, when the game has several), done, doneAt,
madeModel, createdAt }`. Older plans may have `when` (no longer edited; a template that uses `{{when}}` still shows it).
- **Create model** (a new insert): a model with the game, expansions, ALL IN and upgrades, the plan's text (and its
  translations) as the summary, its generated title; saved, opened, the plan done. **Update model** (an update): the
  game's model (the only one, locked; or the one picked) gets what the plan ticks and ALL IN, and a new minor update
  with the plan's text; saved, opened, the plan done. Both ask first, saying what they will do.

## A section edited as its finished text (sections/filled.js)

- The text is the section filled for the preview's site and language; the model's figures (filament, bed…) stay variables,
  shown as pills with their value, so they follow the files in edited text too.
- An edit is compared line by line with the filled text and put where it belongs: a template's line gone or back is its
  yes / no input; own lines, features and an update's points go to their list (translations stay with their line); a
  value in a line goes to its input. It counts only when the section, filled again, reads exactly as what was typed.
- Anything else makes the text the model's own, in that site's version only; when it reads as the template again, the own text goes.
- In another language only translations change: a line more or fewer there is own text of that version.

## Supports (supports.js)

- Read from the 3MFs: the project's setting, an object's or part's own (only what's on a plate); manual ones only when
  painted; a sliced project says itself whether any came out.
- A model published nowhere follows them (the inputs `supportsNeeded`, `instructions_noSupports`; what you set stays, `files.supportsSet`
  is what Graal set). A published one's text changes only by **Fix the description** on Files & numbers.
