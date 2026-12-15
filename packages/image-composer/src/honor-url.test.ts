import { describe, expect, it } from "vitest";
import type { HonorPictureSpec } from "./honor";
import { buildPictureUrl, parsePictureUrl } from "./picture-url";

const examples: readonly (readonly [HonorPictureSpec, string])[] = [
  [
    {
      kind: "honor-regular",
      region: "en",
      slot: "main",
      body: "honor_0001",
      styled: false,
      rarity: 3,
      level: 7,
      word: null,
      medal: null
    },
    "/img/honor/regular/en/main.webp?b=honor_0001&r=3&lv=7&v=1"
  ],
  [
    {
      kind: "honor-regular",
      region: "jp",
      slot: "main",
      body: "honor_bg_style_01_21",
      styled: true,
      rarity: 4,
      level: 25,
      word: "honor_word_21_01_04",
      medal: 2
    },
    "/img/honor/regular/jp/main.webp?bg=honor_bg_style_01_21&r=4&lv=25&w=honor_word_21_01_04&md=2&v=1"
  ],
  [
    {
      kind: "honor-event",
      region: "tw",
      slot: "sub",
      body: "honor_bg_event_0001",
      rank: "honor_top_000100_event_x_cp1",
      frame: "event_x_cp1",
      rarity: 3
    },
    "/img/honor/event/tw/sub.webp?b=honor_bg_event_0001&rk=honor_top_000100_event_x_cp1&f=event_x_cp1&r=3&v=1"
  ],
  [
    {
      kind: "honor-birthday",
      region: "kr",
      slot: "main",
      body: "honor_bg_birthday_01_03",
      frame: "honor_frame_birthday_01_03",
      rarity: 1,
      level: 3
    },
    "/img/honor/birthday/kr/main.webp?b=honor_bg_birthday_01_03&f=honor_frame_birthday_01_03&r=1&lv=3&v=1"
  ],
  [
    {
      kind: "honor-live-master",
      region: "jp",
      slot: "main",
      body: "honor_3009_100",
      rarity: 4,
      level: 13,
      clearCount: 0
    },
    "/img/honor/live-master/jp/main.webp?b=honor_3009_100&r=4&lv=13&cc=0&v=1"
  ],
  [
    {
      kind: "honor-rank-match",
      region: "cn",
      slot: "sub",
      body: "season_1",
      tier: "common/tier_3",
      rarity: null
    },
    "/img/honor/rank-match/cn/sub.webp?b=season_1&t=common/tier_3&v=1"
  ],
  [
    {
      kind: "honor-bonds",
      region: "en",
      slot: "main",
      left: { color: "3366cc", character: "chr_sd_21_01" },
      right: { color: "33ccbb", character: "chr_sd_26_01" },
      word: "honorname_2126_01_03",
      rarity: 3,
      level: 3,
      medal: null
    },
    "/img/honor/bonds/en/main.webp?c1=3366cc&ch1=chr_sd_21_01&c2=33ccbb&ch2=chr_sd_26_01&w=honorname_2126_01_03&r=3&lv=3&v=1"
  ]
];

const parse = (url: string) => {
  const [path = "", query = ""] = url.replace(/^\/img\//, "").split("?");
  return parsePictureUrl(path, query ? `?${query}` : "");
};

describe("honor picture URLs", () => {
  it.each(examples)("builds and reads back %#", (spec, url) => {
    expect(buildPictureUrl(spec, "/img")).toBe(url);
    expect(parse(url)).toEqual({ ok: true, spec });
  });

  it.each([
    ["an unknown variant", "/img/honor/medal/en/main.webp?b=a&r=1&v=1", 404],
    ["another version", "/img/honor/regular/en/main.webp?b=a&r=1&v=2", 404],
    ["an unknown region", "/img/honor/regular/xx/main.webp?b=a&r=1&v=1", 400],
    ["an unknown slot", "/img/honor/regular/en/sub1.webp?b=a&r=1&v=1", 400],
    ["a missing body", "/img/honor/regular/en/main.webp?r=1&v=1", 400],
    ["both bodies", "/img/honor/regular/en/main.webp?b=a&bg=a&r=1&v=1", 400],
    ["a malformed bundle name", "/img/honor/regular/en/main.webp?b=A&r=1&v=1", 400],
    ["a path in a bundle name", "/img/honor/regular/en/main.webp?b=a/b&r=1&v=1", 400],
    ["an encoded bundle name", "/img/honor/regular/en/main.webp?b=a%5Fb&r=1&v=1", 400],
    ["rarity 0", "/img/honor/regular/en/main.webp?b=a&r=0&v=1", 400],
    ["a level with a leading zero", "/img/honor/regular/en/main.webp?b=a&r=1&lv=07&v=1", 400],
    ["level 1000", "/img/honor/regular/en/main.webp?b=a&r=1&lv=1000&v=1", 400],
    ["medal tier 0", "/img/honor/regular/en/main.webp?b=a&r=1&md=0&v=1", 400],
    ["a word in a sub slot", "/img/honor/regular/en/sub.webp?b=a&r=1&w=x&v=1", 400],
    ["stars in a Live MASTER sub slot", "/img/honor/live-master/en/sub.webp?b=a&r=1&lv=2&v=1", 400],
    ["another parameter order", "/img/honor/regular/en/main.webp?r=1&b=a&v=1", 400],
    ["a repeated parameter", "/img/honor/regular/en/main.webp?b=a&b=a&r=1&v=1", 400],
    ["a parameter of another variant", "/img/honor/event/en/main.webp?b=a&rk=b&r=1&lv=2&v=1", 400],
    ["a missing version", "/img/honor/regular/en/main.webp?b=a&r=1", 400],
    [
      "an upper-case colour",
      "/img/honor/bonds/en/main.webp?c1=3366CC&ch1=a&c2=33ccbb&ch2=b&v=1",
      400
    ],
    [
      "a colour with #",
      "/img/honor/bonds/en/main.webp?c1=%23336699&ch1=a&c2=33ccbb&ch2=b&v=1",
      400
    ],
    ["a deep Rank Match name", "/img/honor/rank-match/en/main.webp?b=a/b/c&t=t&v=1", 400],
    ["an empty query", "/img/honor/regular/en/main.webp", 400]
  ])("refuses %s", (_, url, status) => {
    expect(parse(url)).toMatchObject({ ok: false, status });
  });
});
