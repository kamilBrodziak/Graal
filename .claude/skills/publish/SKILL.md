---
name: publish
description: Release a new MyGrail version – everything tested, the version bumped, release notes written (releases.json, CHANGELOG.md), develop moved onto main and pushed; GitHub Actions then makes the release. Use when the user says "publish" or "release" (a version) in the MyGrail repo.
---

# Publish (develop -> main, a new version)

The user says "publish": what's on `develop` since the last release becomes a new version. GitHub Actions
(.github/workflows/release.yml) makes the GitHub release from main: tag `v<version>`, the notes, the ZIP. You
don't tag or make the release yourself.

## 1. Ready?

- On **develop**, nothing uncommitted (`git status`). Uncommitted work: ask whether to commit it first (the
  commit skill) or leave it out.
- `git fetch origin`; develop is up to date with `origin/develop`, and contains `origin/main`
  (`git merge-base --is-ancestor origin/main develop`). If main has commits develop doesn't: stop and ask.
- What's new: `git log --format='%h %s%n%b' origin/main..develop`. Nothing, or only `chore` / `docs` / `test` /
  `style` / `refactor`: say there's nothing worth releasing and stop (unless the user wants it anyway).

## 2. Everything passes

- `npm run verify` and the whole browser test, `npm run test:e2e` (~4 minutes; never `--only` here). A failure:
  stop, show it, fix it with the user (a fix is a normal commit on develop), then start again.

## 3. The version

- Current: `node scripts/release.mjs version`.
- **Minor** (0.4 -> 0.5) by default.
- **Major** (0.9 -> 1.0) only if the user says so. **Ask** when any commit has `!` / `BREAKING CHANGE:`, or the
  changes look big for users (a data format changed, a feature removed, a new setup step): say what you found and
  ask "major or minor?". Don't ask otherwise.
- `npm run version:minor` or `npm run version:major` (writes extension/manifest.json, prints the new version).

## 4. The notes

Write the new version's entry in **extension/releases.json** (newest first in the file isn't needed; the app
sorts):

```json
"0.5": {
  "date": "YYYY-MM-DD",
  "action": [{ "text": { "en": "…", "pl": "…" }, "link": "#/settings/portals" }],
  "new": [{ "en": "…", "pl": "…" }],
  "changed": [{ "en": "…", "pl": "…" }],
  "fixed": [{ "en": "…", "pl": "…" }]
}
```

- From the commits since the last release: `feat` -> `new`, `fix` -> `fixed`, `perf` / visible changes ->
  `changed`, every `Action needed:` line -> `action` (`link`: the app page where you do it, `#/…`, when there is
  one). Leave out what users don't see (refactor, tests, CI, docs for developers). Empty kinds: leave them out.
- One short sentence each, for someone who uses MyGrail (README.md's words, the app's labels), not a commit
  message. English and Polish (`pl`), like the app's labels. No personal data (CLAUDE.md › Rules).
- A breaking change with no `Action needed:` line: work out with the user what users must do and add it as an
  `action`.
- `npm run changelog` (CHANGELOG.md from releases.json), `node scripts/release.mjs check`, `npm run format`,
  `npm test`.
- **Show the user the notes** (the English list per kind) and the version before going on; change what they ask.

## 5. Release

- Commit on develop: `git add extension/manifest.json extension/releases.json CHANGELOG.md`, message
  `release: v<version>` with the notes' English lines as the body, ending with the attribution lines the session
  gives.
- Main follows develop: `git checkout main && git merge --ff-only develop && git checkout develop` – a
  fast-forward only; if it can't, stop and ask (main has its own commits).
- `git push origin develop main` (both; never force).
- GitHub Actions now verifies main, tags `v<version>` and publishes the release with MyGrail-<version>.zip. Its
  page: https://github.com/<owner>/<repo>/actions (the repo is `git remote get-url origin`); a failed run: read
  its log with the user (`gh run view --log-failed` if gh is installed).

## 6. Say what you did

The version, the notes (short), the commit, that main and develop are pushed, and where the release will appear
(the repository's Releases page). Users get it from Settings › **Update to <version>** (or `git pull` on main).
