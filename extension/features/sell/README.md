# Sell

Selling your games, their expansions and upgrades, sleeves and inserts on sale portals. So far: the sell offer
template (`#/templates/sell`), the list post template (`#/templates/list`: several offers in one post) and the portals
(Settings › Portals). The Sell page (picking what to sell, prices from
what you paid, publishing an offer) comes next: ROADMAP.md › Selling.

## Files

```
portals.json         the built-in portals (gry-planszowe.pl's Giełda, OLX, Allegro Lokalnie, Vinted, Facebook groups,
                     eBay, BGG Marketplace): format, languages, what their own form asks for, delivery
portals.js           portalList (built-in + yours from the config folder's portals.json, per portal), activePortals,
                     portalAsks (a section the portal's form replaces), newPortalId (pure)
template.js          the public entry for template/ (pure):
  template/defaults.js   section kinds and their fields, offer types, text styles, the default template (EN + PL)
  template/render.js     an offer for a portal: sellBlocks -> plain text (blocksToText, the text style) / BBCode /
                         HTML, once per language with the separator; sellTitle (per offer type, shortened to the
                         portal's limit); renderOffer
  template/texts.js      the texts to translate (Translations tab, field keys)
  template/samples.js    the made-up offers the template page previews (and the offer's shape), the made-up list post
  template/list.js       the list post template: its section kinds, title fields, variables, the default (EN + PL),
                         the list post's shape (offers with `listings` per portal and `sold`)
  template/kinds.js      what differs between the two kinds the template page edits (titles, section kinds,
                         variables, samples, defaults): the page's components ask it
sell-template-page.js #/templates/sell: mounts <g-sell-template-page>
list-template-page.js #/templates/list: the same page, opened for the list post template
sell-template-data.js what its components share: the template on the page (`sp.t`, saved by itself), the language,
                     the tab, the section picked, the portal and sample previewed; sections per portal (`sec.off`)
components/          sellTemplatePage (header, + Section), sellTemplateRail (tabs, outline, Find, sections per
                     portal), sellTemplateTitles, sellTemplateVars, sellTemplateSection (+ sellTemplateItems: phrases,
                     lines, delivery methods), sellTemplatePortals (text style, per-portal titles and sections),
                     sellTemplateTranslations, sellTemplateVersions, sellTemplatePreview
```

The template page shares the model template page's shell styles (`models/components/page.css`, `model.css`).

## The template

- Versioned like the description template: `templates/sell/vN.json` (store.js `templates("sell")`). Changes go to
  the latest version; **New version** (Versions tab) starts the next one as a copy, so offers made from two versions
  can be compared. Offers will record the version they were made from; once they do, a change to a version offers
  use should make a new version (app/state.js `saveSellTemplate`).
- Sections: `{ id, kind, heading, icon, off?: [portal ids], …the kind's fields (KIND_FIELDS), items? }`. Kinds:
  contents, condition, sleeves, insert, about, price, delivery, payment, exchange, text, list. Item kinds
  (list, condition, payment: phrases ticked per offer, `on` = ticked to start with; about: lines; delivery: methods
  `{ text, price, places, on, controlled: keep | noPrice | drop }`).
- A section is left out on a portal when the template says so (`off`), when the portal's own form asks for the same
  (`fields.price` / `condition` / `exchange`), or when the offer switches it off. On a portal that handles delivery
  (`delivery: "controlled"`) each method follows its `controlled` rule.
- Titles per offer type (`titleGame`, `titleAccessories`, `titleInsert`) with `{{expansions}}`, `{{insert}}`,
  `{{sleeves}}`, `{{items}}`; a portal's own patterns in `template.portals[id]`, with its own text style (`style`).
- Texts translate like the description template's (core/lang.js `i18n`); a portal with several languages gets the
  description once per language, `langSeparator` before each.

## The list post template

- Several offers in one post (the forum's sale topic, a Facebook group), published after the offers are listed and
  updated as they sell. `templates/list/vN.json`, kind "list"; the same page (`sp.kind`), versions, portals and
  translations as the offer template.
- Section kinds: offers (an item per offer), text, list, delivery, payment, exchange. render.js renders it like an
  offer (`renderOffer` sees `kind: "list"`): an offer is the game and its price (`itemFormat`; `{{title}}` is its title
  from the offer template, `ctx.offerTemplate`, as that portal gets it), with groups under it (list.js OFFER_GROUPS:
  expansions, upgrades, accessories, insert, the portals it's listed on – not the one the post goes to,
  `ctx.portalNames` words them) and their names under each group: a list two levels deep (core/md.js `itemTree`:
  "- " lines, " - " under the one before). A sold offer is left out. `listTitle`: `{{games}}` (the ones still for
  sale), the short pattern near the portal's title limit. A template saved before the groups gets them when it's
  read (list.js `upgradeListTemplate`).
- Offers will need `listings: { <portal>: { url, at } }` and `sold: { at, price }`: the Sell page records them.

## Portals

- portals.json in the config folder: `{ portals: { <id>: { …changes } } }` – a built-in portal's changed fields, or
  a whole portal of yours (any id not built in). `on: false`: you don't sell there (not previewed).
- `taught`: how its "new offer" form is filled in (below). Built-in portals' formats and fields are what they're
  expected to be (OLX's page and limits: title 150, description 9000); teaching reads the form's own title /
  description limits (maxlength, or a counter beside the field: "23/150").

## Teaching a portal (Settings › Portals › Teach…)

```
teaching.js      what's taught (pure): the draft the panel edits, screens and their fields in fill order, your own
                 fields with fixed answers, taughtFrom (what's saved), teachStatus (none / partly / taught), the limits
                 read off the form, FINAL_WORDS (a final button is never taken as "next"), the game's facts' fields
facts.js         a game's facts (BGG: players, play time, age, publishers, categories) matched to a portal's own
                 options ("2-4 graczy", "60-90 minut", "12+", "Rebel"…); the options' words are facts.json's
teach-sync.js    the app's side: startTeaching (access to the portal's pages with your click, then background.js
                 opens the page and notes the tab: `portalTeach`), applyTaught (`portalTaught:<portal>` -> portals.json)
page/teach.js    the page script (after core/page/panel-frame.js and picker.js): picking a field / a button, trying a
                 field (typing through the native setter, a made-up picture through DataTransfer, a list's option or a
                 category's path chosen by its text), showing one; its only click is press(), which refuses a button
                 that looks like the final one (structure.test.js checks it)
teach/           the panel (teach.html, an iframe): bridge.js (messages: core/messages.js TEACH_PANEL), teach-data.js
                 (its state, kept in `portalTeach` so a page load keeps it); components/sellTeachPanel draws it
```

- `taught = { at, url, screens: [{ id, url, fields: [field], next: { sel, text } }], final: { sel, text },
startOver: { sel, text } }`; a field is `{ id, sel, control, label, sample, max?, min?, drop?, multiple?, options?,
name?, answer? }` (teaching.js has the details). `startOver`: the portal offers to continue an unfinished offer
  first (OLX); a fill always starts a new one.
- A choice is a `<select>`, radio buttons, a row of buttons (OLX's Używane / Nowe: the row is kept, its buttons'
  texts the options) or the site's own list opened from a field (its options read with ⟳ Options while it's open).
- The game's facts (players, playtime, age, publisher, gameType) are fields a fill chooses per offer from the game's
  BGG facts (bgg.json, read with the details) among the field's options – facts.js; the field's answer is used when
  none fits. OLX's Zamienię isn't the exchange field: it means exchange only, so the offer's exchange note stays in
  the description. Fields are in the order a fill goes through them: one that appears only after another is answered (OLX:
  the category's own fields) comes after it.
- background.js puts the panel in again at every page load of the teaching tab (`portalTeach.tabId`) until the panel
  or the tab is closed: a form that spans pages, a login first.
- A selector prefers what survives a redesign: a plain id, then `name`, test ids, `aria-label`, `placeholder` (unique;
  else the first of several alike that is the element – OLX's 8 photo slots), then the element's path. A photo field is often a hidden `input[type=file]` inside the "add photos" area: the nearest
  one around what you clicked; without one (made only when the area is used) the area itself is kept (`drop`).
- Filling an offer in with it comes with the Sell page; the browser test teaches a stub two-screen form.
