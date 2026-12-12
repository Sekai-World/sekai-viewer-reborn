import { error } from "@sveltejs/kit";
import {
  getCardsByRegionById,
  getGachasByRegionById,
  getGachasRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import { normalizeRegion } from "#lib/i18n/region.js";
import { regionLabels, type SupportedRegion } from "#lib/domain/regions.js";
import { normalizeAvailableRegions } from "#lib/server/available-regions.js";
import type { GachaDetail, GachaPickup } from "#lib/domain/gacha-detail.js";
import { parseGachaDetail } from "#lib/server/gacha-detail.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseRouteId } from "#lib/route-id.js";
import { parseCardDetail } from "#lib/server/card-detail.js";
import type { PageServerLoad } from "./$types";

type RegionGachaLookup = {
  region: SupportedRegion;
  gacha: GachaDetail | null;
  exists: boolean;
};

type GachaPickupCard = GachaPickup & {
  title: string | null;
  assetBundleName: string | null;
  attr: string | null;
  rarityType: string | null;
  initialSpecialTrainingStatus: string | null;
};

type GachaPayload = {
  gacha: GachaDetail | null;
  error: string | null;
  pickupCards: GachaPickupCard[];
};

const fetchRegionGacha = async (
  baseUrl: string,
  region: SupportedRegion,
  gachaId: string
): Promise<RegionGachaLookup> => {
  try {
    const response = await getGachasByRegionById({
      baseUrl,
      path: { region, id: gachaId }
    });

    if (response.error) {
      return {
        region,
        gacha: null,
        exists: false
      };
    }

    const gacha = parseGachaDetail(response.data);
    return {
      region,
      gacha,
      exists: gacha !== null
    };
  } catch {
    return {
      region,
      gacha: null,
      exists: false
    };
  }
};

const fetchAvailableRegions = async ({
  baseUrl,
  gachaId,
  region,
  currentLookupPromise
}: {
  baseUrl: string;
  gachaId: string;
  region: SupportedRegion;
  currentLookupPromise: Promise<RegionGachaLookup>;
}): Promise<SupportedRegion[]> => {
  try {
    const [currentLookup, availabilityResponse] = await Promise.all([
      currentLookupPromise,
      getGachasRegionsByIdAvailability({
        baseUrl,
        path: { id: gachaId }
      })
    ]);
    const detectedRegions = availabilityResponse.error
      ? []
      : normalizeAvailableRegions(availabilityResponse.data);

    if (currentLookup.exists && !detectedRegions.includes(region)) {
      return [region, ...detectedRegions];
    }

    return detectedRegions.includes(region) ? detectedRegions : [region, ...detectedRegions];
  } catch {
    return [region];
  }
};

const fetchGachaPayload = async ({
  baseUrl,
  currentLookupPromise
}: {
  baseUrl: string;
  currentLookupPromise: Promise<RegionGachaLookup>;
}): Promise<GachaPayload> => {
  try {
    const enrichCard = async (
      cardId: string | null,
      region: SupportedRegion
    ): Promise<{
      title: string | null;
      assetBundleName: string | null;
      attr: string | null;
      rarityType: string | null;
      initialSpecialTrainingStatus: string | null;
    }> => {
      const empty = {
        title: null,
        assetBundleName: null,
        attr: null,
        rarityType: null,
        initialSpecialTrainingStatus: null
      } as const;
      if (!cardId) return { ...empty };

      try {
        const response = await getCardsByRegionById({
          baseUrl,
          path: { region, id: cardId }
        });
        if (response.error) return { ...empty };

        const card = parseCardDetail(response.data);
        return {
          title: card?.title ?? null,
          assetBundleName: card?.assetBundleName ?? null,
          attr: card?.attr ?? null,
          rarityType: card?.rarityType ?? null,
          initialSpecialTrainingStatus: card?.initialSpecialTrainingStatus ?? null
        };
      } catch {
        return { ...empty };
      }
    };

    const currentLookup = await currentLookupPromise;

    const pickupCards = await Promise.all(
      currentLookup.gacha?.gachaPickups.map(async (pickup) => ({
        ...pickup,
        ...(await enrichCard(pickup.cardId, currentLookup.region))
      })) ?? []
    );

    return {
      gacha: currentLookup.gacha,
      error: null,
      pickupCards
    };
  } catch {
    return {
      gacha: null,
      error: null,
      pickupCards: []
    };
  }
};

export const load: PageServerLoad = ({ params }) => {
  if (parseRouteId(params.id) === null) error(404, "Not found");
  const gachaId = params.id;
  const region: SupportedRegion = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const currentLookupPromise = fetchRegionGacha(baseUrl, region, gachaId);

  return {
    gachaId,
    region,
    regionLabel: regionLabels[region],
    availableRegions: fetchAvailableRegions({
      baseUrl,
      gachaId,
      region,
      currentLookupPromise
    }),
    gachaPayload: fetchGachaPayload({
      baseUrl,
      currentLookupPromise
    })
  };
};
