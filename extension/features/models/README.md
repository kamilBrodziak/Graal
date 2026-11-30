# Models: writing the listings

```
library-page.js    #/ : your models, sites, dates, filters
editor.js          #/model/<id>: the form + live preview; its cards in editor/ (basics, files, stats, sections,
                   features, tags), helpers.js, view.js (open tabs kept while the app is open)
template.js        the public entry for template/ (pure): defaults (the default template), model (items,
                   variables), render (markdown / HTML / BBCode, titles), translations (untranslated), expansions,
                   upgrade (lint, upgrading models), copies (translation-only changes)
template-editor.js #/template; its section cards in template-editor/sections.js (a part, like the editor's)
importer.js        a published listing's HTML -> a model; import-page.js (#/import, opened from Settings)
plans-page.js      #/plans (plans.json)
files.js           folder scans (analyze): STL / 3MF / photos, sizes, filament; threemf.js + zip.js read 3MF and STL
published.js       dates, site files manifests, diffs against what a site has
```

The editor's parts are factories (`basicsPart(page)` …). What changes while the editor is open lives on `page`
(`page.lang`, `page.dirty`, `page.syncTitle`, `page.issues`, `page.formTabs`…), so read it from there each time.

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
  `.invalid`) and jump (`revealKey`). One element per key.
- Expansions / upgrades: names shared per game (games.json), on/off per model (`model.expansions[name]`,
  `model.upgrades[name]`), per-model notes. Per-model item text: `model.sections[sid].overrides[itemId]` (read via
  `itemSource` / `itemText`); `upgradeModel` turns overrides of dropped items into custom items.
- Titles: with `customTitle === false`, `autoTitle(game, { count, allIn }, template.titlePattern)`; `titleFor`
  per language and site (forum: "Inserty - {{game}}" in Polish).
- Dates: `createdAt`, `updatedLocal` (last modified in MyGrail), `published[site].date` / `.updated`; compare with
  `Date.parse`. `saveModel(m, { touch: false })` saves bookkeeping without moving "last modified".
- Folder matching (`matchFolder`): only an exact word match or the single folder containing all the words.

## Templates and languages

- Versioned `templates/vN.json`: saving one that models use creates vN+1 (later changes overwrite it until a model
  upgrades); translation-only changes stay in place (`onlyTranslationsDiffer`, `copyTranslations`).
- Sections: `sites` limits where one renders (none = everywhere); `spoiler: true` wraps it for BBCode; kinds `links`
  and `plans`. `renderBlocks` -> `blocksToHtml` / `blocksToBBCode`.
- Languages (core/lang.js): `LANGS` is one shared array (read it at render time). English is the base; translations
  sit next to the field as `obj.i18n[lang][field]`; model maps in `model.i18n[lang]`, section state in
  `st.i18n[lang]` (custom items by index: `spliceTr`). Rendering never reads i18n directly: `localizeTemplate` /
  `localizeModel` make a copy in that language with English fallback. `settings.langs[site]` is each site's language.
- `toggle()` (core/ui/dom.js) for on/off settings; `checkbox()` only for picking items from a list.
- Long forms use `tabbed()` + `settingSearch()` (core/ui/tabs.js): all panels are rendered and only hidden, so search
  indexes every tab. The e2e test must switch tabs before using fields on them.
