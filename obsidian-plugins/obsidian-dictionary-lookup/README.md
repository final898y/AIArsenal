# Obsidian Dictionary Lookup

> Select text in Obsidian and look it up through a dictionary context menu.

## Features

- Adds **查詢網路字典** to the editor context menu when text is selected.
- Includes a command palette command for looking up the current selection.
- Opens the Cambridge English–Traditional Chinese dictionary in an Obsidian modal by default, with a browser fallback button.
- Lets you configure an HTTPS dictionary URL template using `{query}` and choose whether to open it inside Obsidian.

Some dictionary sites block iframe embedding through their security headers. In that case, use **在瀏覽器開啟** in the modal or turn off **在 Obsidian 內開啟** in plugin settings.

## Build and install

1. Install Node.js, then run `npm install` in this folder.
2. Run `npm run build` to create `main.js`.
3. Copy `manifest.json`, `main.js`, and `styles.css` (if present) to `<vault>/.obsidian/plugins/obsidian-dictionary-lookup/`.
4. In Obsidian, enable **Dictionary Lookup** under Settings → Community plugins.

For development, run `npm run dev` while editing. The plugin can be loaded in a test vault by copying the generated `main.js` and `manifest.json` into the plugin folder.

## Files

- `main.ts` — plugin source
- `manifest.json` — Obsidian plugin metadata
- `package.json` — build scripts and development dependencies

## Changelog

| Version | Date | Changes |
| :--- | :--- | :--- |
| `1.0.0` | 2026-12-19 | Initial implementation: selection context menu, command, configurable dictionary URL, and in-app modal with browser fallback. |
