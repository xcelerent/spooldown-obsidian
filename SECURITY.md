# Security

## Reporting a problem

Please don't open a public issue for a security problem. Report it privately instead:

- on GitHub: the repository's **Security** tab → **Report a vulnerability**, or
- by email: support@spooldown.app

We aim to answer within a few days. Fixes are released as a new version through the normal release workflow.

## What the plugin does with your data

The plugin reads the Markdown files in your vault, never changes them, makes no network requests and collects nothing.
CI fails the build if network code appears in `src` or `main.js`. Each release's `main.js` and `styles.css` carry a
GitHub artifact attestation, and Obsidian's directory rebuilds `main.js` from this repository to check it matches.

## Supported versions

Only the latest release gets fixes.
