---
"@platform/ui-classic": patch
"@apps/classic-site": patch
"@platform/music-download": minor
---

Restore the Classic user center at `/user` in the desktop toolbar and mobile menu. Move account and supporter controls out of Settings. Link directly to My support from the Support page header and group public supporters in a responsive grid.

Show Classic's own release history in the update log and version notice.

Use stable file links for song downloads so Cloudflare can cache MP3 and FLAC by default. Cache completed files for one hour in the browser and up to 90 days on Cloudflare. Show progress as the browser receives the file.
