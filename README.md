# Spooldown for Obsidian

[Spooldown](https://spooldown.app) is an iPhone and iPad app that turns what you say into Markdown notes. This plugin
connects those notes to the app and shows what's in them.

- **Panel:** your open to-dos (with owner and due date), topics and recent notes, from the Spooldown files in your vault.
  Works on every platform Obsidian runs on.
- **Record:** start a recording in Spooldown from a button or a command (iPhone and iPad).
- **Open in Spooldown:** go from a note or topic in Obsidian to the same one in the app (iPhone and iPad).
- **A reminder when you edit a Spooldown file:** changes made in Obsidian don't go back to the app. You can turn it off.

The plugin never changes your files. To-dos are shown, not ticked: tick them off in Spooldown.

![The Spooldown panel next to a note in Obsidian: four open to-dos, three topics and the recent notes](docs/panel-desktop.png)

## What you need

- The Spooldown app (iOS 26 or later), for new notes and for the app links. The app is a separate product.
- Spooldown notes in your vault:
  - **Free:** in Spooldown, share a note as Markdown and save it in your vault, one note at a time.
  - **Spooldown Pro (paid):** save every note straight into a folder in your vault.

[How to set this up](https://spooldown.app/obsidian-voice-notes/)

## Install

In Obsidian, open Settings → Community plugins → Browse, search for "Spooldown", then install it and turn it on. It's
[listed in Obsidian's plugin directory](https://community.obsidian.md/plugins/spooldown).

To open the panel, select the sound wave icon in the ribbon or run the command "Spooldown: Open panel".

## Good to know

- **Payment:** the plugin is free, and so are the notes in the app. Saving straight into a vault folder needs Spooldown Pro,
  a paid plan in the app.
- **Account:** none needed.
- **Network:** the plugin makes no network requests and collects nothing. Links to spooldown.app open only when you select
  them. What the app does with your recordings is in its [privacy policy](https://spooldown.app/privacy/).
- **Files:** it reads only the Markdown files in your vault.

Files count as Spooldown's when their front matter has a `schema` that starts with `spooldown.note` or `spooldown.topic`.
Copies that Spooldown keeps of files you edited ("… (edited 2026-12-18 1012)") and its sample notes are left out.

## Development

```
npm ci
npm run lint && npm test && npm run build
npm run test:e2e    # runs the plugin in the real Obsidian app (downloads it into .obsidian-cache)
```

Contributing: see [CONTRIBUTING.md](CONTRIBUTING.md). Security problems: see [SECURITY.md](SECURITY.md).

Questions and bugs: support@spooldown.app

MIT licence. Spooldown is made by Xcelerent Pty Ltd and isn't affiliated with Obsidian.
