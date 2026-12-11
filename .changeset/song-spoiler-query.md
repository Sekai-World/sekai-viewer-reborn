---
"@apps/content-site": patch
"@apps/tools-site": patch
"@apps/media-lab-site": patch
"@apps/account-site": patch
"@platform/sekai-master-api-sdk": patch
---

Song and virtual live pages follow the spoiler setting for vocals. The API now hides a song's upcoming vocals, such as a new Another Vocal announced before its release, unless spoilers are requested. With **Show spoiler content** on, links into a song or virtual live page add `?spoiler=true`, so the page loads those vocals in one go; opening such a page directly, going back to it, or changing the setting while on it brings the address in line. With the setting off, the address stays as it was, so these pages still share one cached version. A song download asks for the same vocals as the page that offers it. The master API SDK adds the `spoiler` option to the song detail and vocals requests and each list song's `vocalCharacterIds`.
