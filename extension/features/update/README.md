# Updates

MyGrail's version, finding a newer release, installing it, and What's new afterwards. The release side (how a
version is made) is in CLAUDE.md › Versions and releases.

## Files

- `releases.js` (pure, unit tested): comparing versions ("0.10" > "0.9"), the next one, the releases between two
  versions, what they ask of you, the notes as the app shows them (`notesView`) and as Markdown (CHANGELOG.md,
  a GitHub release's text). scripts/release.mjs uses it too.
- `github.js`: the newest release (`api.github.com/repos/<repo>/releases/latest`; the repo is the manifest's
  `homepage_url`), the notes as of a release (`raw.githubusercontent.com/<repo>/<tag>/extension/releases.json`),
  downloading its ZIP. Public: no token.
- `unzip.js` (pure, unit tested): a ZIP's files (stored or deflated, through the browser's DecompressionStream).
- `install.js`: is a picked folder the MyGrail that's running (manifest.json: name MyGrail, the running
  version)? Writing a release's files into it (manifest.json last), removing the files the running release had
  (its `install.json`) that the new one doesn't.
- `update-data.js`: what the Settings version box and What's new share (`upd`), the daily check, installing,
  `afterUpdate()` (once after an update: the Log entries, the releases for What's new).

## Data

- **extension/releases.json**: every version's notes, `{ "0.5": { date, action, new, changed, fixed } }`; a note
  is `{ en, pl }` (or a string), an action `{ text: { en, pl }, link: "#/…" }`. Written by the publish skill;
  CHANGELOG.md is made from it (`npm run changelog`).
- **install.json**: only in a release's ZIP (the release workflow writes it): `{ version, files }`. Without it the
  copy is a git checkout (or a ZIP of the code): the box says to `git pull` instead, and an update removes nothing.
- **settings.json `seenVersion`**: the version that last opened. A newer one opening -> What's new once, and each
  `action` of the versions in between as a Log entry (`update`, needs a look, `details.where` -> **Go there**).
- **chrome.storage `updateCheck`**: GitHub's answer, kept a day (`told`: the version app.js already announced);
  `reopenAfterUpdate`: the page background.js opens after the restart (an extension's reload closes its tabs).
- **IndexedDB `extensionDir`**: the folder picked for updating (asked again if access lapsed or it no longer
  matches).

## Installing

1. A click on **Update to <version> now** (the folder picker and the permission prompt need it).
2. The folder: the one kept, else picked; checked by `checkFolder`.
3. The ZIP downloaded, read, its manifest.json must say the expected version.
4. Files written, old ones removed, a Log entry, `chrome.runtime.reload()` – background.js opens the app again.

A failure shows in the box; nothing in the config folder is touched, and trying again writes everything again.
