# Obsidian Dictionary Lookup

Select an English word, right-click, and look up its meaning and pronunciation without embedding an external dictionary webpage.

## Dictionary providers

- **Free Dictionary API**: default provider, no API key. Works on desktop and mobile; includes definitions, phonetic symbols, examples, and available audio pronunciations.
- **Merriam-Webster Collegiate API**: requires your own API key. Works on desktop and mobile; configure it in Settings → Community plugins → Dictionary Lookup. The key is saved in the vault's plugin data file.
- **Cambridge Dictionary (English–Traditional Chinese iframe, Desktop only)**: embeds `https://dictionary.cambridge.org/zht/詞典/英語-漢語-繁體/<word>` directly inside the modal on desktop with an external browser button. If synced to mobile, it automatically falls back to Free Dictionary API with a button to open Cambridge Dictionary in the browser.

Switch providers in the plugin settings. Audio buttons play the pronunciation files returned by the selected provider. Some entries may not include audio.

The Free Dictionary endpoint and response format are documented by the [Free Dictionary API project](https://github.com/meetDeveloper/freeDictionaryAPI). Merriam-Webster's API requires a key; its API site describes the non-commercial free tier as limited to 1,000 queries per day per key and two reference APIs: [Merriam-Webster API](https://dictionaryapi.com/).

## Build and install

1. Install Node.js.
2. In this folder, run `npm install` and then `npm run build`.
3. Copy `manifest.json`, `main.js`, and `styles.css` into `<vault>/.obsidian/plugins/obsidian-dictionary-lookup/`.
4. Enable **Dictionary Lookup** under Obsidian Settings → Community plugins.

## Changelog

| Version | Date | Changes |
| :--- | :--- | :--- |
| `1.8.0` | 2026-12-19 | Add selectable Cambridge English–Traditional Chinese embedded iframe provider for desktop, with automatic Free Dictionary API fallback and external browser button on mobile. |
| `1.7.0` | 2026-12-19 | Fix MW markup link preservation (`{a_link}`, `{sx}`, `{bc}`), parse `bs` binding-substitute senses and `uns` usage notes/examples, display all `vis` examples per sense, filter exact headword entries (avoiding unrelated compounds and audio), use `shortdef` only as fallback, and fix MW `bix`/`gg` audio folder mapping. |
| `1.6.0` | 2026-12-19 | Include Merriam-Webster supplemental `sdsense.dt` definitions and examples. |
| `1.5.0` | 2026-12-19 | Parse Merriam-Webster `sseq` sense tuples and attach `vis` usage examples to their matching definitions. |
| `1.4.0` | 2026-12-19 | Improve reading layout with spaced definition cards and add Merriam-Webster usage examples from `vis` and supplemental example fields. |
| `1.3.0` | 2026-12-19 | Fall back to device speech synthesis when an API audio URL is unavailable; correct Merriam-Webster `gg` audio folder mapping. |
| `1.2.0` | 2026-12-19 | Fetch audio through Obsidian request layer, surface playback errors, and update plugin version. |
| `1.1.0` | 2026-12-19 | Replace iframe lookup with in-plugin API results, audio playback, and selectable Free Dictionary / Merriam-Webster providers. |
| `1.0.0` | 2026-12-19 | Initial selection menu and embedded dictionary page. |
