import { describe, expect, it } from "vitest";
import type { CardLandscapeSpec } from "./card-landscape";
import type { CardThumbnailSpec } from "./card-thumbnail";
import {
  COMPOSITION_VERSIONS,
  buildPictureUrl,
  getPictureLayout,
  parsePictureUrl
} from "./picture-url";

const spec: CardThumbnailSpec = {
  kind: "card-thumbnail",
  region: "kr",
  assetBundleName: "res005_no012",
  trained: true,
  rarity: "bd",
  attr: "happy"
};

const CANONICAL_PATH = "card/thumbnail/kr/res005_no012_after_training.webp";
const CANONICAL_QUERY = `?r=bd&a=happy&v=${COMPOSITION_VERSIONS["card-thumbnail"]}`;

const landscape: CardLandscapeSpec = {
  kind: "card-landscape",
  region: "tw",
  assetBundleName: "res021_no035",
  trained: false,
  rarity: "4",
  attr: "pure",
  masterRank: 3
};

const LANDSCAPE_PATH = "card/landscape/tw/res021_no035_normal.webp";
const LANDSCAPE_QUERY = "?r=4&a=pure&m=3&v=1";

describe("buildPictureUrl", () => {
  it("builds the canonical URL under the mount point", () => {
    expect(COMPOSITION_VERSIONS).toEqual({ "card-thumbnail": 1, "card-landscape": 1 });
    expect(buildPictureUrl(spec, "/img")).toBe(`/img/${CANONICAL_PATH}${CANONICAL_QUERY}`);
    expect(buildPictureUrl(spec, "/img/")).toBe(`/img/${CANONICAL_PATH}${CANONICAL_QUERY}`);
    expect(buildPictureUrl({ ...spec, trained: false, rarity: "2", attr: "cute" }, "")).toBe(
      "/card/thumbnail/kr/res005_no012_normal.webp?r=2&a=cute&v=1"
    );
  });

  it("round-trips through parsePictureUrl", () => {
    for (const trained of [false, true]) {
      for (const rarity of ["1", "2", "3", "4", "bd"] as const) {
        const original = { ...spec, trained, rarity };
        const url = new URL(buildPictureUrl(original, "/img"), "https://example.test");
        const result = parsePictureUrl(url.pathname.slice("/img/".length), url.search);
        expect(result).toEqual({ ok: true, spec: original });
      }
    }
  });

  it("builds the canonical landscape URL, with the master rank before the version", () => {
    expect(buildPictureUrl(landscape, "/img")).toBe(`/img/${LANDSCAPE_PATH}${LANDSCAPE_QUERY}`);
    expect(buildPictureUrl({ ...landscape, trained: true, masterRank: null }, "/img")).toBe(
      "/img/card/landscape/tw/res021_no035_after_training.webp?r=4&a=pure&v=1"
    );
    expect(buildPictureUrl({ ...landscape, masterRank: 0 }, "")).toBe(
      "/card/landscape/tw/res021_no035_normal.webp?r=4&a=pure&m=0&v=1"
    );
  });

  it("round-trips landscape cards through parsePictureUrl", () => {
    for (const trained of [false, true]) {
      for (const rarity of ["1", "2", "3", "4", "bd"] as const) {
        for (const masterRank of [null, 0, 1, 2, 3, 4, 5] as const) {
          const original = { ...landscape, trained, rarity, masterRank };
          const url = new URL(buildPictureUrl(original, "/img"), "https://example.test");
          const result = parsePictureUrl(url.pathname.slice("/img/".length), url.search);
          expect(result).toEqual({ ok: true, spec: original });
        }
      }
    }
  });

  it("dispatches the layout of a spec", () => {
    expect(getPictureLayout(spec).width).toBe(152);
    expect(getPictureLayout(landscape).width).toBe(940);
  });
});

describe("parsePictureUrl", () => {
  it.each([
    ["an unknown kind", "card/banner/kr/res005_no012_normal.webp", CANONICAL_QUERY, 404],
    ["a missing segment", "card/thumbnail/res005_no012_normal.webp", CANONICAL_QUERY, 404],
    ["an extra segment", `${CANONICAL_PATH}/x`, CANONICAL_QUERY, 404],
    ["a traversal", "card/thumbnail/kr/../res005_no012_normal.webp", CANONICAL_QUERY, 404],
    ["an unknown region", "card/thumbnail/xx/res005_no012_normal.webp", CANONICAL_QUERY, 400],
    ["an upper-case region", "card/thumbnail/KR/res005_no012_normal.webp", CANONICAL_QUERY, 400],
    ["another file type", "card/thumbnail/kr/res005_no012_normal.png", CANONICAL_QUERY, 400],
    ["an unknown art state", "card/thumbnail/kr/res005_no012_trained.webp", CANONICAL_QUERY, 400],
    ["an empty name", "card/thumbnail/kr/_normal.webp", CANONICAL_QUERY, 400],
    ["a dot in the name", "card/thumbnail/kr/res005.no012_normal.webp", CANONICAL_QUERY, 400],
    ["a dot-dot name", "card/thumbnail/kr/.._normal.webp", CANONICAL_QUERY, 400],
    ["an encoded character", "card/thumbnail/kr/res005%5Fno012_normal.webp", CANONICAL_QUERY, 400],
    ["an encoded slash", "card/thumbnail/kr/res005%2Fno012_normal.webp", CANONICAL_QUERY, 400],
    ["no query", CANONICAL_PATH, "", 400],
    ["a missing parameter", CANONICAL_PATH, "?r=bd&a=happy", 400],
    ["an unknown parameter", CANONICAL_PATH, `${CANONICAL_QUERY}&x=1`, 400],
    ["a repeated parameter", CANONICAL_PATH, `${CANONICAL_QUERY}&v=1`, 400],
    ["an unknown rarity", CANONICAL_PATH, "?r=5&a=happy&v=1", 400],
    ["an unknown attribute", CANONICAL_PATH, "?r=bd&a=fire&v=1", 400],
    ["a malformed version", CANONICAL_PATH, "?r=bd&a=happy&v=01", 400],
    ["a non-numeric version", CANONICAL_PATH, "?r=bd&a=happy&v=one", 400],
    ["another parameter order", CANONICAL_PATH, "?a=happy&r=bd&v=1", 400],
    ["an encoded value", CANONICAL_PATH, "?r=b%64&a=happy&v=1", 400],
    ["a trailing ampersand", CANONICAL_PATH, `${CANONICAL_QUERY}&`, 400],
    ["another version", CANONICAL_PATH, "?r=bd&a=happy&v=2", 404],
    ["a master rank on a thumbnail", CANONICAL_PATH, "?r=bd&a=happy&m=3&v=1", 400]
  ])("rejects %s", (_label, path, search, status) => {
    expect(parsePictureUrl(path, search)).toMatchObject({ ok: false, status });
  });
});

describe("parsePictureUrl for landscape cards", () => {
  it.each([
    ["a missing segment", "card/landscape/res021_no035_normal.webp", LANDSCAPE_QUERY, 404],
    ["a traversal", "card/landscape/tw/../res021_no035_normal.webp", LANDSCAPE_QUERY, 404],
    ["an unknown region", "card/landscape/xx/res021_no035_normal.webp", LANDSCAPE_QUERY, 400],
    ["an unknown art state", "card/landscape/tw/res021_no035_trained.webp", LANDSCAPE_QUERY, 400],
    ["an encoded character", "card/landscape/tw/res021%5Fno035_normal.webp", LANDSCAPE_QUERY, 400],
    ["no query", LANDSCAPE_PATH, "", 400],
    ["a missing version", LANDSCAPE_PATH, "?r=4&a=pure&m=3", 400],
    ["a repeated master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=3&m=3&v=1", 400],
    ["an unknown parameter", LANDSCAPE_PATH, `${LANDSCAPE_QUERY}&x=1`, 400],
    ["a master rank over 5", LANDSCAPE_PATH, "?r=4&a=pure&m=6&v=1", 400],
    ["a negative master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=-1&v=1", 400],
    ["a padded master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=03&v=1", 400],
    ["an empty master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=&v=1", 400],
    ["the master rank after the version", LANDSCAPE_PATH, "?r=4&a=pure&v=1&m=3", 400],
    ["the master rank first", LANDSCAPE_PATH, "?m=3&r=4&a=pure&v=1", 400],
    ["an encoded master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=%33&v=1", 400],
    ["an unknown attribute", LANDSCAPE_PATH, "?r=4&a=fire&m=3&v=1", 400],
    ["another version", LANDSCAPE_PATH, "?r=4&a=pure&m=3&v=2", 404]
  ])("rejects %s", (_label, path, search, status) => {
    expect(parsePictureUrl(path, search)).toMatchObject({ ok: false, status });
  });

  it("reads a landscape card without a master rank", () => {
    expect(parsePictureUrl(LANDSCAPE_PATH, "?r=4&a=pure&v=1")).toEqual({
      ok: true,
      spec: { ...landscape, masterRank: null }
    });
  });
});
