import { MasterApiError, type MasterApi } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import {
  loadCharacterPage,
  parseCharacterTab,
  toCharacterInfo,
  toCharacterProfile
} from "./characters.js";

const profileBody = {
  birthday: "5月9日",
  characterVoice: "礒部花凜",
  height: "160cm",
  hobby: "ファッション・メイク動画視\n聴、ビーズ作り",
  introduction: "  自己紹介。  ",
  school: "",
  schoolYear: "２ーB",
  weak: null
};

const miku = {
  id: 21,
  firstName: "初音",
  firstNameRuby: "はつね",
  givenName: "ミク",
  givenNameRuby: "みく",
  firstNameEnglish: "HATSUNE",
  givenNameEnglish: "MIKU",
  unit: "piapro",
  supportUnitType: "full"
};

const mikuUnits = ["piapro", "light_sound", "idol", "street", "theme_park", "school_refusal"].map(
  (unit, index) => ({ id: 21 + index, gameCharacterId: 21, unit, colorCode: "#33ccbb" })
);

/** A fake API: the profile and character at their paths, an empty list everywhere else. */
const fakeApi = (paths: string[] = []): MasterApi => ({
  get: (path) => {
    paths.push(path);
    const list = (items: unknown[]) => ({
      items,
      pagination: { page: 1, total: items.length, total_pages: 1, has_next: false }
    });
    if (path.endsWith("/profile")) return Promise.resolve(profileBody);
    if (/^gameCharacters\/\w+\/\d+$/.test(path)) return Promise.resolve(miku);
    if (path.startsWith("gameCharacterUnits/")) return Promise.resolve(list(mikuUnits));
    return Promise.resolve(list([]));
  }
});

describe("parseCharacterTab", () => {
  it("opens recent activity by default and preserves explicit tab URLs", () => {
    expect(parseCharacterTab(null)).toBe("overview");
    expect(parseCharacterTab("unknown")).toBe("overview");
    for (const tab of ["overview", "profile", "cards", "songs", "story", "events"]) {
      expect(parseCharacterTab(tab)).toBe(tab);
    }
  });
});

describe("toCharacterProfile", () => {
  it("joins broken lines with a space outside Japanese and Chinese text", () => {
    expect(toCharacterProfile({ hobby: "Making  \n\n  bead art\n作り" }).hobby).toBe(
      "Making bead art 作り"
    );
  });

  it("keeps line breaks and turns missing or blank values into null", () => {
    expect(toCharacterProfile(profileBody)).toEqual({
      introduction: "自己紹介。",
      birthday: "5月9日",
      height: "160cm",
      school: null,
      schoolYear: "２ーB",
      characterVoice: "礒部花凜",
      hobby: "ファッション・メイク動画視聴、ビーズ作り",
      specialSkill: null,
      favoriteFood: null,
      hatedFood: null,
      weak: null
    });
  });
});

describe("toCharacterInfo", () => {
  it("reads the name with its reading and a Virtual Singer's other units", () => {
    expect(toCharacterInfo(miku, mikuUnits)).toEqual({
      name: [
        { text: "初音", ruby: "はつね" },
        { text: "ミク", ruby: "みく" }
      ],
      englishName: "HATSUNE MIKU",
      supportUnits: ["light_sound", "idol", "street", "theme_park", "school_refusal"]
    });
  });

  it("leaves out an English name that only repeats the name, and empty parts", () => {
    expect(
      toCharacterInfo({
        id: 26,
        firstName: null,
        givenName: "KAITO",
        givenNameEnglish: "KAITO",
        unit: "piapro"
      })
    ).toEqual({ name: [{ text: "KAITO", ruby: null }], englishName: null, supportUnits: [] });
  });
});

describe("loadCharacterPage", () => {
  it("distinguishes an empty overview from a failed activity request", async () => {
    const query = { id: 1, tab: "overview", rarity: null } as const;
    const empty = await loadCharacterPage(fakeApi(), "jp", query);
    expect(empty.activityUnavailable).toBe(false);
    const api: MasterApi = {
      get: (path, params) =>
        path.startsWith("musics/")
          ? Promise.reject(new MasterApiError(path, 503, "down"))
          : fakeApi().get(path, params)
    };
    const partial = await loadCharacterPage(api, "jp", query);
    expect(partial.activityUnavailable).toBe(true);
    expect(partial.songs).toBeNull();
    expect(partial.birthday).toEqual(empty.birthday);
  });

  it("counts released cards beyond the preview and stops looking after three recent vocals", async () => {
    const songPages: number[] = [];
    const cardPages: number[] = [];
    const api: MasterApi = {
      get: async (path, query) => {
        const page = Number(query?.page ?? 1);
        if (path === "cards/tw/list") {
          cardPages.push(page);
          expect(query).toMatchObject({ character: "5", page_size: 100 });
          return {
            items: Array.from({ length: page === 1 ? 100 : 1 }, (_, index) => ({
              id: (page - 1) * 100 + index + 1,
              character: { id: 5 },
              releaseAt: page === 1 && index === 0 ? 2000 : 500
            })),
            pagination: { page, total: 101, has_next: page === 1 }
          };
        }
        if (path === "musics/tw/list") {
          songPages.push(page);
          return {
            items: [1, 2, 3].map((n) => ({
              id: 10 * page + n,
              title: "Song",
              vocalCharacterIds: n === 1 ? [6] : [5]
            })),
            pagination: { page, total: 9, has_next: page < 3 }
          };
        }
        return fakeApi().get(path, query);
      }
    };
    const overview = await loadCharacterPage(
      api,
      "tw",
      { id: 5, tab: "overview", rarity: null },
      1000
    );
    expect(overview.cards.items).toHaveLength(20);
    expect(overview.collectionIds).toEqual(Array.from({ length: 100 }, (_, index) => index + 2));
    expect(overview.songs?.map((song) => song.id)).toEqual([12, 13, 22]);
    expect(cardPages).toEqual([1, 2]);
    expect(songPages).toEqual([1, 2]);
  });

  it("asks for the character, and a Virtual Singer's units, only on the profile tab", async () => {
    const paths: string[] = [];
    const page = await loadCharacterPage(fakeApi(paths), "jp", {
      id: 21,
      rarity: null,
      tab: "profile"
    });
    expect(page.character?.supportUnits).toHaveLength(5);
    expect(paths).toContain("gameCharacters/jp/21");
    expect(paths).toContain("gameCharacterUnits/jp/list");

    const member: string[] = [];
    await loadCharacterPage(fakeApi(member), "jp", { id: 5, rarity: null, tab: "profile" });
    expect(member).toContain("gameCharacters/jp/5");
    expect(member.some((path) => path.startsWith("gameCharacterUnits/"))).toBe(false);

    const cards: string[] = [];
    const cardsPage = await loadCharacterPage(fakeApi(cards), "jp", {
      id: 21,
      rarity: null,
      tab: "cards"
    });
    expect(cardsPage.character).toBeNull();
    expect(cards.some((path) => /^gameCharacter(s|Units)\/\w+\/(\d+|list)$/.test(path))).toBe(
      false
    );
  });

  it("passes the profile only to the profile tab", async () => {
    const query = { id: 5, rarity: null };
    const profile = await loadCharacterPage(fakeApi(), "jp", { ...query, tab: "profile" });
    expect(profile.profile).toMatchObject({ birthday: "5月9日", introduction: "自己紹介。" });
    expect(profile.birthday).toEqual({ month: 5, day: 9 });

    const cards = await loadCharacterPage(fakeApi(), "jp", { ...query, tab: "cards" });
    expect(cards.profile).toBeNull();
    expect(cards.birthday).toEqual({ month: 5, day: 9 });
  });
});
