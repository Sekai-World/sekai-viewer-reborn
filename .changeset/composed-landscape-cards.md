---
"@platform/image-composer": minor
"@platform/ui-shell": minor
"@apps/content-site": minor
"@apps/tools-site": patch
"@apps/media-lab-site": patch
"@apps/account-site": patch
"@apps/classic-site": patch
---

Landscape card art (the card list grid and the home latest cards) now places its attribute icon, rarity stars and frame where the game does: the larger attribute icon at the top right and game-sized stars in the bottom-left column, with an optional master rank diamond. Content-site's `/img/` endpoint can also serve the in-game landscape card as one composed picture, behind the same `PUBLIC_COMPOSED_CARD_THUMBNAILS` switch; square thumbnail pictures are unchanged.
