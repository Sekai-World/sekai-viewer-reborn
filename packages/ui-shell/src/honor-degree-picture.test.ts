import { buildPictureUrl } from "@platform/image-composer";
import { describe, expect, it } from "vitest";
import { toCatalogueBondsHonorDegree, type BondsHonor } from "./honor-degree-adapter";
import { toHonorPictureSpec } from "./honor-degree-picture";
import type { HonorDegreeInput } from "./honor-degree.types";

const url = (honor: HonorDegreeInput, region = "en", slot: "main" | "sub1" = "main") => {
  const spec = toHonorPictureSpec(honor, region, slot);
  return spec === null ? null : buildPictureUrl(spec, "/img");
};

const regular = {
  kind: "normal",
  honorType: "regular",
  assetBundleName: "honor_0001",
  group: { frameName: null },
  frameBundlePath: "local/honor",
  rarity: 2,
  level: 7,
  rankAsset: null
} satisfies HonorDegreeInput;

describe("toHonorPictureSpec", () => {
  it("names a regular honor's body, rarity and level", () => {
    expect(url(regular)).toBe("/img/honor/regular/en/main.webp?b=honor_0001&r=3&lv=7&v=1");
    expect(url(regular, "en", "sub1")).toBe(
      "/img/honor/regular/en/sub.webp?b=honor_0001&r=3&lv=7&v=1"
    );
  });

  it("names a character honor's style, word (main slot only) and medal", () => {
    const honor: HonorDegreeInput = {
      ...regular,
      level: 25,
      characterStyle: {
        background: {
          bundlePath: "honor_background/honor_bg_style_01_21",
          resourceName: "degree_main.png"
        },
        word: { bundlePath: "honor_word", resourceName: "honor_word_21_01_03" }
      },
      medal: { bundlePath: "honor_medal/medal", resourceName: "icon_degree_medal2" }
    };
    expect(url(honor, "jp")).toBe(
      "/img/honor/regular/jp/main.webp?bg=honor_bg_style_01_21&r=3&lv=25&w=honor_word_21_01_03&md=2&v=1"
    );
    expect(
      url({ ...honor, characterStyle: { ...honor.characterStyle!, word: null } }, "jp", "sub1")
    ).toBe("/img/honor/regular/jp/sub.webp?bg=honor_bg_style_01_21&r=3&lv=25&md=2&v=1");
  });

  it("names an event honor's rank and its chapter frame", () => {
    const event: HonorDegreeInput = {
      ...regular,
      honorType: "event",
      assetBundleName: "honor_bg_event_0001",
      rankAsset: { bundlePath: "honor/honor_top_000001", resourceName: "rank_main.png" }
    };
    expect(url(event)).toBe(
      "/img/honor/event/en/main.webp?b=honor_bg_event_0001&rk=honor_top_000001&r=3&v=1"
    );
    const chapter: HonorDegreeInput = {
      ...event,
      assetBundleName: "honor_top_000100_event_x_cp1",
      group: { frameName: "event_x_cp1" },
      rarity: "high",
      rankAsset: null
    };
    expect(url(chapter)).toBe(
      "/img/honor/event/en/main.webp?b=honor_top_000100_event_x_cp1&rk=honor_top_000100_event_x_cp1&f=event_x_cp1&r=3&v=1"
    );
  });

  it("names a birthday honor's group frame and leaves one without it layered", () => {
    const birthday: HonorDegreeInput = {
      ...regular,
      honorType: "birthday",
      assetBundleName: "honor_bg_birthday_01_03",
      group: { frameName: "honor_frame_birthday_01_03" },
      level: 3
    };
    expect(url(birthday)).toBe(
      "/img/honor/birthday/en/main.webp?b=honor_bg_birthday_01_03&f=honor_frame_birthday_01_03&r=3&lv=3&v=1"
    );
    expect(url({ ...birthday, group: { frameName: null } })).toBeNull();
  });

  it("names a Live MASTER honor's stars in the main slot only and its clear count", () => {
    const liveMaster: HonorDegreeInput = {
      ...regular,
      honorType: "live-master",
      assetBundleName: "honor_3009_100",
      level: 13,
      liveMaster: {
        scroll: { bundlePath: "honor/honor_3009_100", resourceName: "scroll.png" },
        clearCount: 105
      }
    };
    expect(url(liveMaster)).toBe(
      "/img/honor/live-master/en/main.webp?b=honor_3009_100&r=3&lv=13&cc=105&v=1"
    );
    expect(url(liveMaster, "en", "sub1")).toBe(
      "/img/honor/live-master/en/sub.webp?b=honor_3009_100&r=3&cc=105&v=1"
    );
    expect(
      url({
        ...liveMaster,
        liveMasterParts: [
          { bundlePath: "local/live-master", resourceName: "x", x: 0, y: 0, width: 1, height: 1 }
        ]
      })
    ).toBeNull();
  });

  it("names a Rank Match honor's body and tier", () => {
    const honor: HonorDegreeInput = {
      kind: "rank-match",
      assetBundleName: "common/tier_3",
      backgroundAssetBundleName: "season_1",
      rarity: 1,
      frameBundlePath: "local/honor"
    };
    expect(url(honor, "cn")).toBe(
      "/img/honor/rank-match/cn/main.webp?b=season_1&t=common/tier_3&r=2&v=1"
    );
  });

  it("names a bonds honor's sides as drawn, swapped in the reverse view", () => {
    const bonds: BondsHonor = {
      id: 1,
      bondsGroupId: 1,
      name: null,
      honorRarity: "high",
      levels: [{ level: 1, description: null }],
      words: [
        { id: 1, seq: 1, assetBundleName: "honorname_2126_01", name: null, description: null }
      ],
      units: [
        { id: 21, gameCharacterId: 21, unit: "piapro", colorCode: "#33CCBB" },
        { id: 26, gameCharacterId: 26, unit: "piapro", colorCode: "#ee1166" }
      ],
      configurableUnitVirtualSinger: false
    };
    const { main } = toCatalogueBondsHonorDegree(bonds);
    expect(url(main)).toBe(
      "/img/honor/bonds/en/main.webp?c1=33ccbb&ch1=chr_sd_21_01&c2=ee1166&ch2=chr_sd_26_01&w=honorname_2126_01_03&r=3&lv=1&v=1"
    );
    const reversed = toCatalogueBondsHonorDegree(bonds, {
      wordId: null,
      reverse: true,
      unitVirtualSinger: false
    });
    expect(url(reversed.sub, "en", "sub1")).toBe(
      "/img/honor/bonds/en/sub.webp?c1=ee1166&ch1=chr_sd_26_01&c2=33ccbb&ch2=chr_sd_21_01&r=3&lv=1&v=1"
    );
  });

  it("leaves empty slots and unnameable sources to the layered SVG", () => {
    expect(url({ kind: "empty" })).toBeNull();
    expect(toHonorPictureSpec(null, "en")).toBeNull();
    expect(url(regular, "xx")).toBeNull();
    expect(url({ ...regular, assetBundleName: "Honor 1" })).toBeNull();
    expect(url({ ...regular, rarity: null })).toBeNull();
    expect(
      url({
        ...regular,
        medal: { bundlePath: "honor_medal/medal", resourceName: "icon_degree_medal" }
      })
    ).toBeNull();
  });
});
