# Settings

The Settings page (`#/settings`, `#/settings/<tab>`): settings.json in the config folder, plus the BGG token (this
browser only: chrome.storage). The defaults and how a loaded settings.json is completed are `app/settings.js`.

## Files

- `settings-page.js` – mounts `<g-settings-page>` on the tab the address names.
- `settings-data.js` – what the components share: the tab (`ui.tab`, kept while the app is open; the address follows
  it without redrawing the page), the folders' names, `persist()` (saves settings.json, then the games index the
  capture panel reads) and `languagesChanged()` (the languages offered everywhere follow Settings › Languages).
- `components/` – `settingsPage` (the title, the rail: tabs and Find a setting, every tab drawn so Find sees them
  all), `settingsVersion` (top right: the version running, Update to a newer release – features/update/README.md)
  and one component per tab:

| Tab        | Component           | What                                                                                                                |
| ---------- | ------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Folders    | `settingsFolders`   | config folder (change, reload from disk), models folder                                                             |
| Accounts   | `settingsAccounts`  | Printables id, MakerWorld handle, Import; BGG username and token                                                    |
| Publishing | `settingsPublish`   | the page Publish opens on each site (↺ default), forum user                                                         |
| Languages  | `settingsLanguages` | the app's language, your texts' languages, each site's language                                                     |
| Portals    | `settingsPortals`   | sale portals: on / off, format, languages, limits, their fields                                                     |
| Currencies | `settingsPrices`    | your currencies, the default, tax on shipping, exchange rates                                                       |
| Materials  | `settingsMaterials` | filament per kg, sleeve products                                                                                    |
| Sync       | `settingsSync`      | how often ↻ Sync runs by itself                                                                                     |
| Features   | `settingsFeatures`  | parts you turn on: the forum editor (long quotes in a spoiler: over how many characters), its forums (take one off) |

Components read and write `rs.settings` (app/reactive-state.js) and call `persist()` after a change; Portals writes
`rs.portals` (portals.json, features/sell/portals.js) and calls `persistPortals()`. A new setting:
its default in `app/settings.js`, its field in the tab it belongs to (with a `.fld` / `.lab` label, so Find a setting
finds it), its text in that component's labels file.
