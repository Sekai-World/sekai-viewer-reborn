import {
  getStarCount,
  getStarLayerName,
  type CardAttribute,
  type CardRarity
} from "./card-thumbnail";
import type { PictureLayer, PictureLayout, PictureRegion, StaticLayerName } from "./layout";

/**
 * The landscape card in the game's own layout (`UIPartsCardSmallStill`, the 940×530 card that
 * also backs the profile leader card): the `member_small` art, the `cardFrame_L_<level>.png`
 * frame over the whole card, the 88 attribute icon at the top right, the rarity column at the
 * bottom left and, when a rank is known, the master rank diamond at the bottom right.
 *
 * Every number below is a game coordinate on the 940×530 canvas, read from the JP 7.1.1 prefab in
 * one offline analysis (workspace `docs/game-data-knowledge/assets.md`, "游戏内卡牌的呈现形式与图层")
 * and not independently re-checked. The game anchors some of them to the right or bottom edge;
 * they are given here as top-left boxes.
 */
export const CARD_LANDSCAPE_WIDTH = 940;
export const CARD_LANDSCAPE_HEIGHT = 530;

/**
 * The attribute icon `icon_attribute_<attr>_88`, drawn 88×92 with its right edge 40 from the
 * card's right edge and its top at 0.
 */
export const CARD_LANDSCAPE_ATTR_ICON = Object.freeze({
  x: CARD_LANDSCAPE_WIDTH - 40 - 88,
  y: 0,
  width: 88,
  height: 92
});

/**
 * The rarity column: 55.76² stars at x 24.2 in a container whose bottom is 17 above the card's
 * bottom edge. `offsets` are each star's bottom edge above the container's bottom, first (lowest)
 * star first; `getCardLandscapeStarY` turns them into top edges.
 */
export const CARD_LANDSCAPE_STAR = Object.freeze({
  x: 24.2,
  size: 55.76,
  columnBottom: 17,
  offsets: Object.freeze([10.76, 58.82, 106.89, 154.96])
});

/** The master rank diamond `masterRank_L_<rank>`, 104×104, 24 from the right and bottom edges. */
export const CARD_LANDSCAPE_MASTER_RANK = Object.freeze({
  x: CARD_LANDSCAPE_WIDTH - 24 - 104,
  y: CARD_LANDSCAPE_HEIGHT - 24 - 104,
  size: 104
});

/** Top edge of star `index` (0 is the lowest) on the 940×530 canvas. */
export const getCardLandscapeStarY = (index: number): number =>
  CARD_LANDSCAPE_HEIGHT -
  CARD_LANDSCAPE_STAR.columnBottom -
  (CARD_LANDSCAPE_STAR.offsets[index] ?? 0) -
  CARD_LANDSCAPE_STAR.size;

export const CARD_MASTER_RANKS = [0, 1, 2, 3, 4, 5] as const;
export type CardMasterRank = (typeof CARD_MASTER_RANKS)[number];

export const isCardMasterRank = (value: number): value is CardMasterRank =>
  (CARD_MASTER_RANKS as readonly number[]).includes(value);

export type CardLandscapeSpec = Readonly<{
  kind: "card-landscape";
  /** The page's region: the art is read from the JP bucket, then from this region's. */
  region: PictureRegion;
  assetBundleName: string;
  /** The artwork state already resolved by the caller (`resolveCardTrained`). */
  trained: boolean;
  rarity: CardRarity;
  attr: CardAttribute;
  /** The master rank diamond to draw, or null to draw none. */
  masterRank: CardMasterRank | null;
}>;

/** Bucket-relative key of a card's landscape art (content-site `getCardSmallAssetURL`). */
export const getCardLandscapeArtKey = (assetBundleName: string, trained: boolean): string =>
  `character/member_small/${assetBundleName}/card_${trained ? "after_training" : "normal"}.webp`;

/** A game box as an integer pixel box: each edge rounded on its own, so boxes keep their size. */
const toPixelBox = (x: number, y: number, width: number, height: number) => {
  const left = Math.round(x);
  const top = Math.round(y);
  return {
    x: left,
    y: top,
    width: Math.round(x + width) - left,
    height: Math.round(y + height) - top
  };
};

const spriteLayer = (
  name: StaticLayerName,
  x: number,
  y: number,
  width: number,
  height: number
): PictureLayer => ({
  source: { kind: "static", name },
  ...toPixelBox(x, y, width, height),
  fit: "contain",
  // The game draws the sprites as they are, without a shadow.
  shadows: []
});

export const getCardLandscapeLayout = (spec: CardLandscapeSpec): PictureLayout => {
  const full = { x: 0, y: 0, width: CARD_LANDSCAPE_WIDTH, height: CARD_LANDSCAPE_HEIGHT };
  const regions: readonly PictureRegion[] = spec.region === "jp" ? ["jp"] : ["jp", spec.region];
  const starName = getStarLayerName(spec.rarity, spec.trained);
  const stars = Array.from({ length: getStarCount(spec.rarity) }, (_, index) =>
    spriteLayer(
      starName,
      CARD_LANDSCAPE_STAR.x,
      getCardLandscapeStarY(index),
      CARD_LANDSCAPE_STAR.size,
      CARD_LANDSCAPE_STAR.size
    )
  );
  const masterRank =
    spec.masterRank === null
      ? []
      : [
          spriteLayer(
            `master-rank/masterRank_L_${spec.masterRank}.png`,
            CARD_LANDSCAPE_MASTER_RANK.x,
            CARD_LANDSCAPE_MASTER_RANK.y,
            CARD_LANDSCAPE_MASTER_RANK.size,
            CARD_LANDSCAPE_MASTER_RANK.size
          )
        ];
  return {
    width: CARD_LANDSCAPE_WIDTH,
    height: CARD_LANDSCAPE_HEIGHT,
    // The art covers the canvas and the L frame's corners are opaque.
    opaque: true,
    layers: [
      {
        source: {
          kind: "remote",
          key: getCardLandscapeArtKey(spec.assetBundleName, spec.trained),
          regions
        },
        ...full,
        fit: "cover",
        shadows: []
      },
      {
        source: { kind: "static", name: `card-frames/cardFrame_L_${spec.rarity}.png` },
        ...full,
        fit: "fill",
        shadows: []
      },
      // The 88 sprite is drawn into the game's 88×92 box with `contain`, so a sprite of another
      // aspect ratio is centred in it instead of being distorted.
      spriteLayer(
        `card-icons/icon_attribute_${spec.attr}_88.png`,
        CARD_LANDSCAPE_ATTR_ICON.x,
        CARD_LANDSCAPE_ATTR_ICON.y,
        CARD_LANDSCAPE_ATTR_ICON.width,
        CARD_LANDSCAPE_ATTR_ICON.height
      ),
      ...stars,
      ...masterRank
    ]
  };
};
