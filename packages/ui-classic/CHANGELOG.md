# @platform/ui-classic

## 0.1.1

### Patch Changes

- c140912: Restore the Classic user center at `/user` in the desktop toolbar and mobile menu. Move account and supporter controls out of Settings. Link directly to My support from the Support page header and group public supporters in a responsive grid.

  Show Classic's own release history in the update log and version notice.

  Use stable file links for song downloads so Cloudflare can cache MP3 and FLAC by default. Cache completed files for one hour in the browser and up to 90 days on Cloudflare. Show progress as the browser receives the file.

## 0.1.0

### Minor Changes

- 6ae709c: Add the classic site: the original viewer's interface as one app of its own (`@apps/classic-site`, meant for old.sekai.best), built over the content, tools and media-lab sites' code. It leaves out the original's Strapi features (announcements, comments and the supporter list). A Classic | Reborn switch in the top bar opens the same page on the other site; it only appears where the other site's address is configured.
