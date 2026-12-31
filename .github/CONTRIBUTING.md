# Contributing

Issues and pull requests are welcome.

## Issues

Pick a template: something isn't working, a shop is read wrong, or an idea. Issues are public, so leave out personal data:
names, addresses, emails, order and tracking numbers, your BGG token.

## Pull requests

1. For anything bigger than a small fix, open an issue first, so we agree on it before you spend time.
2. Fork the repository and branch off **develop**. Open the pull request against **develop** too, not `main`.
3. Run `npm install` once, then `npm run verify` (format, lint, types, unit tests): it must pass. It also runs on the
   pull request.
4. If you change something people see, add a screenshot and update README.md. The browser test (`npm run test:e2e`) needs
   Python and a model folder of your own, so it's fine to say you didn't run it.
5. Don't change the version or `extension/releases.json`: that's done with a release.

[CLAUDE.md](../CLAUDE.md) says how the code is organised and what it must never do (press a site's final Publish button, for
one); the code style is in [the conventions](../.claude/skills/mygrail-conventions/SKILL.md). Test pages and test data hold
no real person's details.

## License

Graal is under a [personal use license](../LICENSE), which doesn't allow publishing modified versions. As an exception, you may
keep a public fork on GitHub to prepare and send pull requests to this repository. By sending one you agree that your change
becomes part of Graal under its license, and that the author may change it and license it differently later.
