---
name: commit
description: Commit the current work on develop and push it – checks for what changed, a Conventional Commits message, no version bump. Use when the user says "commit" (or "commit this", "commit and push") in the MyGrail repo. Not for releasing: that's the publish skill.
---

# Commit (develop)

The user says "commit": you check, commit and push to `develop`. Versions, the changelog and releases happen
only when they say "publish" (.claude/skills/publish). Do every step yourself; ask only where it says so.

## 1. Where you are

- `git status`, `git branch --show-current`. Commits go on **develop**. On another branch (a feature branch is
  fine), say which and go on. On **main**: stop and ask – main only moves when publishing.
- Nothing changed: say so and stop.
- Read the whole diff (`git diff`, `git diff --cached`, new files). Leave out what shouldn't be committed and say
  so: secrets, the user's data from the config folder, `e2e-out/`, scratch files. CLAUDE.md › Rules: **no personal
  data** in anything committed (code, tests, test pages, docs, the message) – fix it first.

## 2. Check

- `npm run test:changed` – `npm run verify`, then the browser test's stages for what changed (`--dry` says which;
  a change to shared code runs every stage, ~4 minutes). It must pass. A failure: fix it if it's from this change,
  otherwise stop and tell the user (the output, what you think it is).
- README.md: does what the user sees or does change? Then it's updated in this commit (CLAUDE.md › Keeping
  README.md up to date). The feature's own README too, if how it works changed.

## 3. The message

[Conventional Commits](https://www.conventionalcommits.org/), English, the user's words for features:

```
<type>(<area>): <what changed, for someone using MyGrail>

- a line per notable change (what and why, not how)
- …

Action needed: <what a user must do after updating – only when there's something>
BREAKING CHANGE: <what stops working as before – only when something does>
```

- **type**: `feat` (something new to use), `fix` (something wrong now right), `perf`, `refactor` (same behaviour),
  `docs`, `test`, `chore` (tooling, dependencies, CI), `style` (formatting only). Several kinds in one diff: the
  one that matters most to a user; consider asking to split when they're unrelated.
- **area** (optional): the feature folder (`models`, `games`, `orders`, `sell`, `publish`, `sync`, `settings`,
  `log`, `templates`, `update`) or `app`, `core`, `e2e`, `tests`, `ci`.
- `!` after the type/area (`feat(sync)!: …`) with a `BREAKING CHANGE:` line when an update breaks something for
  users that a migration can't fix. If code can fix their data, it's a migration (app/migrations.js), not a
  breaking change – check one is there when a data format changed.
- `Action needed:` when the user has to do something after updating (grant a folder again, re-teach a portal,
  set a new setting…): the publish skill turns it into the release's "Needs you" note and a Log entry.
- The publish skill writes the release notes from these lines, so make them readable for users.

## 4. Commit and push

- Stage exactly what you checked (`git add <paths>`; never `git add -A` blindly), commit with the message (a
  HEREDOC), ending with the attribution lines the session gives (Co-Authored-By).
- `git push origin develop` (or the branch you're on; `-u` the first time). Never force-push. A rejected push
  (someone pushed first): `git pull --rebase`, run the checks again if the pull brought code, push.
- Never commit or push on **main** here, never tag, never bump the version.

## 5. Say what you did

One short report: the commit's first line, its hash, pushed where, which checks ran (stages) and passed.
