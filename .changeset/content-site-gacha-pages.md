---
"@apps/content-site": minor
---

Redesign the gacha list and gacha detail pages.

**Gacha list.** Each gacha is now an overlay card: its banner fills the card, a chip at the top marks gachas that are running or upcoming, and a fade at the bottom carries the name, ID, and short period (permanent gachas show their start date and "Permanent"). The grid shows three columns on wide screens, two on tablets, and one on phones. Sorting, the ongoing filter, infinite loading, ongoing-first ordering, and spoiler hiding work as before; if a banner cannot load, the logo or a plain surface stands in and the name stays readable.

**Gacha detail.** The page opens with a header that shows the banner, a status chip, the name, the period and region, and a live countdown to the end (or to the start of an upcoming gacha; permanent gachas have none). The content is split into Overview, Gacha Simulator, Images, and Description tabs. Overview lists the pick-up cards as framed thumbnails with rarity stars, attribute, and name, the rarity rates as one bar per rarity, the costs, and the gacha info. Simulator results are kept when you switch tabs.
