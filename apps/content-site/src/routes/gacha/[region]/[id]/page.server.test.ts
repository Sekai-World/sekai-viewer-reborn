import { isHttpError } from "@sveltejs/kit";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCardsByRegionById, getGachasByRegionById, getGachasRegionsByIdAvailability } =
  vi.hoisted(() => ({
    getCardsByRegionById: vi.fn(),
    getGachasByRegionById: vi.fn(),
    getGachasRegionsByIdAvailability: vi.fn()
  }));

vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsByRegionById,
  getGachasByRegionById,
  getGachasRegionsByIdAvailability
}));

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl }));

import { load } from "./+page.server";

describe("gacha detail page load", () => {
  beforeEach(() => {
    getCardsByRegionById.mockReset();
    getGachasByRegionById.mockReset();
    getGachasRegionsByIdAvailability.mockReset();
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
  });

  it.each(["0", "-1", "abc", "0x10", "1e2", "012", " 1", "99999999999999999999", ""])(
    "answers 404 without an upstream call for the malformed id %j",
    async (id) => {
      // The load is synchronous; a settled promise turns its 404 into a rejection.
      await expect(
        Promise.resolve().then(() =>
          load({
            params: { region: "jp", id },
            cookies: { get: () => undefined },
            fetch: vi.fn()
          } as unknown as Parameters<typeof load>[0])
        )
      ).rejects.toSatisfy((e) => isHttpError(e, 404));
      expect(getGachasByRegionById).not.toHaveBeenCalled();
      expect(getGachasRegionsByIdAvailability).not.toHaveBeenCalled();
    }
  );

  it("preserves special-training metadata on pickup cards", async () => {
    getGachasByRegionById.mockResolvedValue({
      data: {
        id: "1",
        gachaPickups: [{ cardId: "card-1", weight: 1 }]
      }
    });
    getGachasRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
    getCardsByRegionById.mockResolvedValue({
      data: {
        id: "card-1",
        prefix: "Trained pickup",
        assetbundleName: "trained_pickup",
        attr: "cute",
        cardRarity: { cardRarityType: "rarity_4" },
        initialSpecialTrainingStatus: "done"
      }
    });

    const result = (await load({
      params: { region: "jp", id: "1" },
      cookies: { get: () => undefined },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0])) as {
      gachaPayload: Promise<{
        pickupCards: {
          cardId: string | null;
          initialSpecialTrainingStatus: string | null;
        }[];
      }>;
    };

    const payload = await result.gachaPayload;
    expect(payload.pickupCards).toEqual([
      expect.objectContaining({ cardId: "card-1", initialSpecialTrainingStatus: "done" })
    ]);
  });

  it("sends no translated text: the page translates its messages itself", async () => {
    getGachasByRegionById.mockResolvedValue({ data: { id: "1", gachaPickups: [] } });
    getGachasRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
    const fetch = vi.fn();

    const result = await load({
      params: { region: "jp", id: "1" },
      cookies: { get: () => "ja-JP" },
      fetch
    } as unknown as Parameters<typeof load>[0]);

    expect(Object.keys(result as object).sort()).toEqual([
      "availableRegions",
      "gachaId",
      "gachaPayload",
      "region",
      "regionLabel"
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });
});
