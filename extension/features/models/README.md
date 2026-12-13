# Models: writing the listings

```
models-page.js     #/ : mounts <g-models-page> – your models as cards (search, sort, site filter, switches) and the
                   Statistics tab; models-data.js: the view state, sorting / filters, covers, number formats
model-page.js      #/model/<id>, #/model/new: mounts <g-model-page> (opens a copy: model-data.js openModel);
                   model-data.js: the open model (reactive, saved by itself), language, checks, marks, publishing;
                   model-actions.js: copy, publish job, photo thumbnails
stats.js           (pure) the sites' counts Sync keeps (stats / statsPrev) and what the pages work out from them
components/        the pages' components (docs/component-framework.md); model.css: what the form parts share,
                   page.css: the model page's and the template page's shell (title, rail, form, preview)
template.js        the public entry for template/ (pure): defaults (the default template), model (items,
                   variables), render (markdown / HTML / BBCode, titles), translations (untranslated), expansions,
                   upgrade (lint, upgrading models), copies (translation-only changes)
template-page.js   #/templates/model: mounts <g-template-page> (opens a copy of the latest version: template-data.js
                   openTemplate); template-data.js: the template on the page (reactive, saved by itself), the
                   language, the tab and the section picked, the sample model the preview renders
importer.js        a published listing's HTML -> a model; import-page.js (#/import, opened from Settings: <g-import-page>,
                   import-data.js fetches, matches and imports)
plans-page.js      #/plans: mounts <g-plans-page> (plans.json); plans-data.js: the plans (reactive, saved by
                   themselves), the view (tab, language, open plans, the question asked), moving, the forum lines,
                   Create model / Update model
files.js           folder scans (analyze): STL / 3MF / photos, sizes, filament; threemf.js + zip.js read 3MF and STL
published.js       dates, site files manifests, diffs against what a site has
```

## The model page (components)

`<g-model-page>` holds the header (title, Upgrade when the template isn't the latest, language, the Publish menu –
each site in its language –, ⋯ Duplicate / Move to trash), `modelRail` (cover, tabs, on Description the outline of the
sections, Find a setting), `modelStrip` (a tile per site: up to date / behind / what a publish needs, and the
numbers; a small one for the forum), the form's tabs (`modelBasics` + `modelExpansions`, `modelFiles` + `modelPhotos` +
`modelSiteFiles`, `modelNumbers`, a `modelSection` per template section with `modelFeatures` / `modelUpdates`,
`modelTags`), the sticky `modelPreview` and `modelStats`. Every tab is drawn (hidden ones too), so Find a setting
searches them all. The Description section you're on (`mp.sec`: picked in the outline or the preview, or the one
you type in) is outlined in the preview, which scrolls to it.

- The model is `mp.model` (model-data.js): a reactive copy. A component writes through it; a deep watch then bumps
  `mp.rev` (what derived values read: preview, checks), keeps the generated title in step and saves (`autosave`; a new model
  without a title waits for one, and leaving asks first). A
  change to only `published` (links, dates, numbers) saves without moving "last modified". After a change made on
  the raw model (a state.js call given `toRaw`), call `changed()`.
- Translatable texts are the shared `<g-tr-field>`; field keys (`data-fkey`, the checks' keys: "title",
  "sec:intro:text", "item:glance:filament"…) give the yellow (would go out in English) and red (Publish found it
  missing) outlines through core/ui/marks.js, and `goTo(it)` switches to the field's tab and reveals it.
- Expansions and upgrades are picked in Basics (the template's @expansions / @upgrades slots list them).

## The template page (components)

`<g-template-page>` holds the header (the version shown – an older one read-only –, the language, "+ Section": a section
of any kind or the forum's sections), `templateRail` (the tabs; on Sections the outline: the listing's sections and the
forum-only ones, picked with a click, moved by dragging; Find a setting; how many sections each site gets), the open
tab – `templateTitles`, `templateVars`, `templateSection` (+ `templateItems` for a list), `templateTranslations`,
`templateVersions` – and the sticky `templatePreview` (sample data; the section picked is outlined, a click on one
picks it).

- The template is `tp.t` (template-data.js): a reactive copy of a version. A deep watch bumps `tp.rev` (what the
  preview and the versions read) and saves it (`autosave`, `saveTemplate`): the first change to a version models use
  makes a new version. Two sections with one id aren't saved until they differ.
- Translations edits a language besides English: opening it switches English to the first other language (a
  language picked already stays); leaving it brings back the one you had. Its rows are `templateTexts()` (pure,
  template/translations.js); typing in a "Missing" row keeps it on the list until the filter or the language changes.
- A model's "translate in the template" link sets `state.templateFocus` ({ key, lang }): the page opens on that
  field's tab and section (`goToKey`).
- Shared with the model page: `<g-preview-tabs>`, the page shell (page.css) and the app's shared `<g-lang-switch>`,
  `<g-find-box>`, `<g-preview-box>`, `<g-check-list>`.

## Filament (Analyze, files.js)

The model's filament grams: the weight from sliced 3MFs (`Metadata/slice_info.config`, summed over the selected
3MFs), else an estimate from the STL meshes (`threemf.js` `stlGeometry` volume / surface × `estimateGrams`: shells
from the 3MF's walls / line width / top-bottom layers, the rest at its infill, × the filament's density; part copies
`_x2` counted, optional parts not). An estimate sets `stats.filamentEstimated` (shown "≈" in the editor and on the
Games page); typing the figure clears it. On the Puerto Rico folder the estimate was +9 % against the slicer.

## Model data

- Files in the config folder (`models/<id>.json`); a model's files folder: inside the models root `folder` is a
  relative path; elsewhere `folderRef` + IndexedDB `dir:<ref>`. Always go through `modelDir(files, ask)`
  (app/state.js); own-folder handles need read permission again after a restart (`NeedsPermission`, ask from a click).
- Editor keys (`data-key`: `title`, `game`, `var:x`, `sec:sid:text`, `item:sid:iid`, `custom:sid:i`, `exp:name`,
  `feat:id:title|text`, `upd:i`, `plan:id`…): `untranslated` and the publish check use them to outline (`.untr`,
  `.invalid`) and jump (`reveal`, core/ui/marks.js). One element per key.
- Expansions / upgrades: names shared per game (games.json), on/off per model (`model.expansions[name]`,
  `model.upgrades[name]`), per-model notes. Per-model item text: `model.sections[sid].overrides[itemId]` (read via
  `itemSource` / `itemText`); `upgradeModel` turns overrides of dropped items into custom items.
- `{{box}}` (AUTO_VARS): the model's game's box size from BGG (context.js `gameBox`: `boxOf` in features/games/bgg.js),
  given to the renderer as `ctx.box`; an item using it is left out (and not linted) while BGG has no size. The default
  template's Supports has a Box line; templates saved before it don't – add one there.
- Titles: with `customTitle === false`, `autoTitle(game, { count, allIn }, template.titlePattern)`; `titleFor`
  per language and site (forum: "Inserty - {{game}}" in Polish).
- Dates: `createdAt`, `updatedLocal` (last modified in Graal), `published[site].date` / `.updated`; compare with
  `Date.parse`. `saveModel(m, { touch: false })` saves bookkeeping without moving "last modified".
- Folder matching (`matchFolder`): only an exact word match or the single folder containing all the words.

## Templates and languages

- Versioned `templates/model/vN.json` (store.js `templates()`; older config folders' `templates/vN.json` are moved
  there when the app loads: `moveOldTemplates`): saving one that models use creates vN+1 (later changes overwrite it until a model
  upgrades); translation-only changes stay in place (`onlyTranslationsDiffer`, `copyTranslations`).
- Sections: `sites` limits where one renders (none = everywhere); `spoiler: true` wraps it for BBCode; kinds `links`
  and `plans`. `renderBlocks` -> `blocksToHtml` / `blocksToBBCode`.
- Languages (core/lang.js): `LANGS` is one shared array (read it at render time). English is the base; translations
  sit next to the field as `obj.i18n[lang][field]`; model maps in `model.i18n[lang]`, section state in
  `st.i18n[lang]` (custom items by index: `spliceTr`). Rendering never reads i18n directly: `localizeTemplate` /
  `localizeModel` make a copy in that language with English fallback. `settings.langs[site]` is each site's language.
- `<g-switch-toggle>` for on/off settings; a checkbox only for picking items from a list.
- Find a setting is the shared `<g-find-box>`: the model page searches what its tabs draw (every tab is drawn, the
  hidden ones too), the template page its data (titles, variables, sections, items).

## The Plans page (components)

`<g-plans-page>` holds the toolbar (the language the texts are written in, + Plan), the tabs (Updates of existing
inserts / New inserts / Done), on New inserts the games you own with no model and no plan (+ a plan in a click), and
a `<g-plan-row>` per plan – a `<g-fold-card>`: ⋮⋮ (drag, or ↑ ↓ on it: the order of plans.json is the order the forum
lists them in), the cover, the game, the text, what it covers, × (asks with `<g-confirm-bar>`). Open: the game, the
text (`<g-tr-field>`, field key `plan:<id>`: a model's "translate this plan" link opens it), "In forum posts", the
plan's line as the forum post lists it (`planLine`, template/model.js: the expansions or ALL IN and the upgrades
after the game, unless the section's format places `{{expansions}}` itself), and `<g-model-expansions place="plan">`
for the expansions and upgrades (the same list the model page uses; for an update, what the model already has is
ticked and locked).

- A plan: `{ id, kind: "update" | "new", game, bggId?, text, i18n, expansions: { name: true }, upgrades, allIn,
post (false: kept out of forum posts), model (an update's model, when the game has several), done, doneAt,
madeModel, createdAt }`. Older plans may have `when` (no longer edited; a template that uses `{{when}}` still shows it).
- **Create model** (a new insert): a model with the game, expansions, ALL IN and upgrades, the plan's text (and its
  translations) as the summary, its generated title; saved, opened, the plan done. **Update model** (an update): the
  game's model (the only one, locked; or the one picked) gets what the plan ticks and ALL IN, and a new minor update
  with the plan's text; saved, opened, the plan done. Both ask first, saying what they will do.
