# Settings

The Settings page (`#/settings`, `#/settings/<tab>`): settings.json in the config folder, plus the BGG token (this
browser only: chrome.storage). The defaults and how a loaded settings.json is completed are `app/settings.js`.

## Files

- `settings-page.js` – mounts `<g-settings-page>` on the tab the address names.
- `settings-data.js` – what the components share: the tab (`ui.tab`, kept while the app is open; the address follows
  it without redrawing the page), the folders' names, `persist()` (saves settings.json, then the games index the
  capture panel reads) and `languagesChanged()` (the languages offered everywhere follow Settings › Languages).
- `components/` – `settingsPage` (the title, the rail: tabs, Find a setting and, at the window's bottom, Log –
  features/log –, every tab drawn so Find sees them
  all), `settingsVersion` (top right: the version running, Update to a newer release – features/update/README.md)
  and one component per tab:

| Tab        | Component           | What                                                                                                                                                    |
| ---------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Features   | `settingsFeatures`  | parts of Graal on / off, privacy; the forum editor (long quotes in a spoiler: over how many characters), its forums                                     |
| Look       | `settingsLook`      | light, dark or as the system (`theme`; shown by core/ui/theme.js, in every page and panel through chrome.storage)                                       |
| Folders    | `settingsFolders`   | Graal folder (change), the profile (rename: its folder too; delete: to trash/; reload from disk), its models folder                                     |
| Accounts   | `settingsAccounts`  | Printables id, MakerWorld handle, Import; BGG username and token                                                                                        |
| Publishing | `settingsPublish`   | the page Publish opens on each site (↺ default), forum user, tip link                                                                                   |
| Languages  | `settingsLanguages` | the app's language, your texts' languages, each site's language                                                                                         |
| Portals    | `settingsPortals`   | sale portals: on / off, format, languages, limits, their fields                                                                                         |
| Delivery   | `settingsDelivery`  | the carriers you send with, their sizes and prices, your own ones, room for packing (features/sell/delivery.js)                                         |
| Currencies | `settingsPrices`    | your currencies, the default, tax on shipping, exchange rates                                                                                           |
| Materials  | `settingsMaterials` | filament per kg, your filaments (features/filaments), the preferred slicer (features/slicing), presets in your 3MFs (features/presets), sleeve products |
| Sync       | `settingsSync`      | how often ↻ Sync runs by itself                                                                                                                         |
| Backups    | `settingsBackups`   | the backups there are (core/README.md › Backed up), Restore, Back up now                                                                                |

## Parts of Graal (Settings › Features)

`settings.features` turns parts of Graal on or off: `orders` (Orders & prices), `sell` (Selling), `buy` (Buying: off
until turned on, as it came after the switches), `tips` (Models › Tips: off until turned on too, only with My models), `slicing` (Slicing and presets: the same), `models` (Other people's inserts: the Inserts page, the shops'
right-click item) and `myModels` (My models: your own models, publishing, plans) – separate, either works without the
other; the Games page's Insert column and tab, and the filament price, show while either is on (`inserts`), `privacy`.
`app/features.js` reads them (`featuresOf(settings)`; components: `features()` and `priv(text)` from
app/reactive-state.js). A part that's off is treated as if its data didn't exist – its pages (`ROUTE_FEATURES`: the
app shows "turned off" instead), sidebar items, settings tabs (`settings-data.js` `TAB_ON`) and sections, columns,
problems, Log entries and background work (Sync's model steps, capturing orders: chrome.storage `appFeatures.orders`, adding inserts:
`appFeatures.models`)
go – but nothing is deleted or changed, so turning it on again shows everything as it was. Privacy only changes what's
shown: `priv()` puts `•••` in place of a price or total, the Orders page shows nothing, the Log no details. Features
is the first tab, as it decides which of the others show. A new feature-dependent setting: `g:if` on its section,
so Find a setting doesn't find it while it's hidden.

Components read and write `rs.settings` (app/reactive-state.js) and call `persist()` after a change; Portals writes
`rs.portals` (portals.json, features/sell/portals.js) and calls `persistPortals()`; Delivery
writes `rs.delivery` (delivery.json) and calls `persistDelivery()`. A new setting:
its default in `app/settings.js`, its field in the tab it belongs to (with a `.fld` / `.lab` label, so Find a setting
finds it), its text in that component's labels file.
