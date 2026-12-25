# @platform/sekai-domain

Project Sekai game-data logic shared by the viewer apps, with no UI and no framework imports:
regions, asset URLs, master API access, and the shaping of master data into what pages show.

- `regions.ts`: the game's regions and their asset buckets.
- `assets.ts`: asset URLs for a configured base (`createAssetUrls(base)`).
- `master-api.ts`: a small client over `sekai-master-api` with an injected `fetch`, so a
  SvelteKit loader passes its own.
- `values.ts`: readers for the API's loosely typed JSON.
- `cards.ts`, `skill-description.ts`, `events.ts`, `gachas.ts`, `musics.ts`, `characters.ts`, …:
  one module per kind of master data.

Neo and Classic also share framework-independent identity, support and voting helpers through
`@platform/sekai-domain/account/*`. Import the account modules directly, not through the game
data entry point. `account/proxy` is for server routes only; the apps provide the API base URL.
