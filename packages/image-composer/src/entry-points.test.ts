import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as layoutEntry from "./index";

const sourceDirectory = new URL("./", import.meta.url);

describe("layout entry point", () => {
  it("imports no Node module, sharp, or server code, so browsers can bundle it", () => {
    const files = readdirSync(sourceDirectory).filter(
      (file) => file.endsWith(".ts") && !file.endsWith(".test.ts")
    );
    expect(files).toContain("index.ts");
    for (const file of files) {
      const source = readFileSync(new URL(file, sourceDirectory), "utf8");
      const imports = [...source.matchAll(/from\s+"([^"]+)"/g)].map((match) => match[1]);
      for (const specifier of imports) {
        expect(specifier, file).toMatch(/^\.\/[\w-]+$/);
      }
    }
  });

  it("exposes the layout, URL and referer helpers", () => {
    expect(Object.keys(layoutEntry).sort()).toEqual([
      "CARD_ATTRIBUTES",
      "CARD_DECK_ATTR_ICON",
      "CARD_DECK_FRAME_BOTTOM_BAND",
      "CARD_DECK_HEIGHT",
      "CARD_DECK_LEVEL_BAR",
      "CARD_DECK_MASTER_RANK",
      "CARD_DECK_MAX_LEVEL",
      "CARD_DECK_ROW_BOTTOM",
      "CARD_DECK_SLIM_WIDTH",
      "CARD_DECK_STAR",
      "CARD_DECK_WIDTH",
      "CARD_GACHA_RESULT_HEIGHT",
      "CARD_GACHA_RESULT_SCALE",
      "CARD_GACHA_RESULT_WIDTH",
      "CARD_LANDSCAPE_ATTR_ICON",
      "CARD_LANDSCAPE_HEIGHT",
      "CARD_LANDSCAPE_MASTER_RANK",
      "CARD_LANDSCAPE_STAR",
      "CARD_LANDSCAPE_WIDTH",
      "CARD_MASTER_RANKS",
      "CARD_RARITIES",
      "CARD_THUMBNAIL_ATTR_ICON",
      "CARD_THUMBNAIL_ICON_SHADOWS",
      "CARD_THUMBNAIL_SIZE",
      "CARD_THUMBNAIL_STAR",
      "CARD_THUMBNAIL_VIEWBOX_SIZE",
      "COMPOSITION_VERSIONS",
      "PICTURE_REGIONS",
      "STATIC_LAYER_NAMES",
      "buildPictureUrl",
      "getCardDeckArtKey",
      "getCardDeckLayout",
      "getCardDeckSlimLayout",
      "getCardGachaResultLayout",
      "getCardLandscapeArtKey",
      "getCardLandscapeLayout",
      "getCardLandscapeStarY",
      "getCardThumbnailArtKey",
      "getCardThumbnailLayout",
      "getPictureLayout",
      "isCardAssetBundleName",
      "isCardAttribute",
      "isCardDeckLevel",
      "isCardMasterRank",
      "isCardRarity",
      "isPictureRegion",
      "isRefererAllowed",
      "parsePictureUrl",
      "parseRefererAllowlist",
      "toCardRarity",
      "toCardThumbnailSpec"
    ]);
  });
});
