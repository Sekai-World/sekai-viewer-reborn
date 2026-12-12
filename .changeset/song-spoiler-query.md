---
"@apps/content-site": patch
"@apps/tools-site": patch
"@apps/media-lab-site": patch
"@apps/account-site": patch
"@platform/sekai-master-api-sdk": patch
---

More pages follow the **Show spoiler content** setting. Song and virtual live pages now show a song's upcoming vocals, such as a new Another Vocal announced before its release, only with the setting on. The same goes for unreleased cards in a character's latest cards, unreleased songs in a unit's songs, unpublished outfits in the 3D costume list and on costume pages, unpublished stamps in the stamp list, and unreleased cards, songs and gachas in the home page's latest data. A character page no longer lists unreleased cards when spoilers are off.

With the setting on, links into these pages add `?spoiler=true`, so each page loads its content in one go. Opening such a page directly, going back to it, or changing the setting while on it brings the address in line. The 3D costume and stamp lists keep the parameter through their filters, region switch and further pages. With the setting off, the address stays as it was, so these pages still share one cached version. A song download asks for the same vocals as the page that offers it. The master API SDK adds the `spoiler` option to the song detail and vocals requests and each list song's `vocalCharacterIds`.
