# Contributing

Thanks for helping with the Spooldown plugin for Obsidian.

## Bugs and ideas

Open an issue on GitHub. For questions, email support@spooldown.app.

## Setup and checks

You need Node.js (CI uses version 24). Before you open a pull request, run:

```
npm ci
npm run lint && npm test && npm run build
npm run test:e2e
```

`npm run test:e2e` runs the plugin in the real Obsidian app. The first run downloads Obsidian into `.obsidian-cache`.
It tests the latest Obsidian, the earliest version the plugin supports (`minAppVersion` in `manifest.json`) and a phone
layout. CI runs the same checks on every pull request.

## Version overrides

`overrides` in `package.json` moves a few packages inside the build and test tools past known security notices. None of
them is part of the plugin. Remove an entry once the tool that needs it asks for a fixed version by itself.

`domutils` is not there on purpose: version 4, the first with a fix, breaks `cheerio` 1.2.0, which WebdriverIO uses to read
a page's HTML. It can move when `cheerio` supports it.

## Ground rules

- The plugin never changes files in the vault and makes no network requests. Pull requests that add either won't be
  accepted without a discussion in an issue first. CI fails if network code appears in `src` or `main.js`.
- Keep the minimum Obsidian version in `manifest.json` working.

## Releases

The maintainers make releases. A tag equal to the version in `manifest.json` (no "v") runs the release workflow: it checks
the tag, lints, tests and builds, then publishes `main.js`, `manifest.json` and `styles.css` as a GitHub release.

## Licence

By contributing, you agree that your contributions are licensed under the MIT licence in [LICENSE](LICENSE).
