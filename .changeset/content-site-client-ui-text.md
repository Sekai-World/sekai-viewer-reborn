---
"@apps/content-site": minor
"@apps/tools-site": minor
"@apps/media-lab-site": minor
"@platform/i18n-runtime": minor
"@platform/ui-shell": patch
"@apps/account-site": patch
---

The content site, the tools site and Media Lab now choose the interface language in the browser. Every visitor gets the same page from the server. Your saved language, or else your browser's language, is applied before the page is drawn; without either, the content site starts in Simplified Chinese and the tools site and Media Lab in English. For a language other than English, the interface text stays hidden until the translation loads, for at most 2.5 seconds. Game data such as card, song, event, character and story names stays visible the whole time. Only your language is downloaded: English is built into each site. Changing the language reloads only the interface text and keeps the rest of the page as it is. On the content site, error and "no event running" messages on the home page and on the card, event, song, gacha and virtual live pages now change with the language at once, without a reload. On the content site, site notices are now loaded once per page load instead of on every page change; on every site, changing the language no longer reloads them. Link previews in Discord and search results always use English.
