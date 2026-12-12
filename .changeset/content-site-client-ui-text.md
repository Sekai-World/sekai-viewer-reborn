---
"@apps/content-site": minor
"@platform/i18n-runtime": patch
"@platform/ui-shell": patch
"@apps/tools-site": patch
"@apps/media-lab-site": patch
"@apps/account-site": patch
---

The content site now chooses the interface language in the browser. Every visitor gets the same page from the server. Your saved language, or else your browser's language, is applied before the page is drawn. For a language other than English, the interface text stays hidden until the translation loads, for at most 2.5 seconds. Game data such as card, song and event names stays visible the whole time. Changing the language reloads only the interface text and keeps the rest of the page as it is. Error and "no event running" messages on the home page and on the card, event, song, gacha and virtual live pages now change with the language at once, without a reload. Site notices are now loaded once per page load instead of on every page change. Link previews in Discord and search results always use English. Shared list cards and banner cards mark their titles as game data; the tools and Media Lab sites look and behave as before.
