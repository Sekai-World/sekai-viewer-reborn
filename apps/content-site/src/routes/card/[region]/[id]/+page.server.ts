import { error } from "@sveltejs/kit";
import { dev } from "$app/env";
import {
  getCardsByRegionByIdDetail,
  getCardsRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import { normalizeRegion } from "#lib/i18n/region.js";
import { regionLabels, supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
import type {
  CardDetail,
  CardDetailEpisode,
  CardDetailParams,
  CardGachaBanner,
  CardRelatedEvent
} from "#lib/domain/card-detail.js";
import {
  parseCardDetail,
  parseCardDetailEpisodes,
  parseCardDetailParams,
  parseCardGachaBanners,
  parseCardRelatedEvents
} from "#lib/server/card-detail.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseRouteId } from "#lib/route-id.js";
import { discordEmbedLabels as labels } from "#lib/server/discord-embed-labels.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#lib/server/unit-profiles.js";
import { getCardFullAssetURL } from "#lib/assets/index.js";
import { createPageTitle } from "#lib/page-title.js";
import {
  buildCardDescription,
  buildCardMetaLine,
  buildCanonicalUrl,
  buildDiscordEmbedSeo,
  isDiscordCrawler,
  isSEOCrawler,
  parseTrainedParam,
  resolveEmbedImageUrl,
  resolveSeoWithBudget,
  type DiscordEmbedSeo,
  resolveEffectiveTrained
} from "#lib/seo/discord-embed.js";
import type { PageServerLoad } from "./$types";

type CardPayload = {
  card: CardDetail | null;
  debugCardJson: string | null;
  /** The `server` message key of a load failure; the page translates it. */
  error: "failedToLoadCardData" | null;
};

type CardDetailFetchResult = {
  card: CardDetail | null;
  cardExists: boolean;
  loadFailed: boolean;
  debugCardJson: string | null;
  params: CardDetailParams;
  episodes: CardDetailEpisode[];
  relatedEvents: CardRelatedEvent[];
  gachas: CardGachaBanner[];
};

const getObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

const normalizeAvailableRegions = (payload: unknown): SupportedRegion[] => {
  const root = getObject(payload);

  const toSupportedRegionList = (value: unknown): SupportedRegion[] => {
    if (!Array.isArray(value)) {
      return [];
    }

    return value.filter(
      (region): region is SupportedRegion =>
        typeof region === "string" && supportedRegions.includes(region as SupportedRegion)
    );
  };

  const fromRootArray = toSupportedRegionList(payload);
  if (fromRootArray.length > 0) {
    return fromRootArray;
  }

  if (!root) {
    return [];
  }

  for (const key of ["availableRegions", "regions"]) {
    const regions = toSupportedRegionList(root[key]);
    if (regions.length > 0) {
      return regions;
    }
  }

  const dataNode = getObject(root.data);
  if (dataNode) {
    const nestedRegions = normalizeAvailableRegions(dataNode);
    if (nestedRegions.length > 0) {
      return nestedRegions;
    }
  }

  return [];
};

const fetchCardDetail = async ({
  baseUrl,
  region,
  cardId
}: {
  baseUrl: string;
  region: SupportedRegion;
  cardId: string;
}): Promise<CardDetailFetchResult> => {
  const empty: CardDetailFetchResult = {
    card: null,
    cardExists: false,
    loadFailed: true,
    debugCardJson: null,
    params: parseCardDetailParams(null),
    episodes: [],
    relatedEvents: [],
    gachas: []
  };

  try {
    const response = await getCardsByRegionByIdDetail({
      baseUrl,
      path: { region, id: cardId }
    });

    if (response.error) {
      return empty;
    }

    const data = response.data;
    const card = parseCardDetail(data?.card);
    const cardExists = card !== null;

    return {
      card,
      cardExists,
      loadFailed: false,
      debugCardJson: dev ? JSON.stringify(data, null, 2) : null,
      params: parseCardDetailParams(data?.params),
      episodes: parseCardDetailEpisodes(data?.episodes),
      relatedEvents: parseCardRelatedEvents(data?.events),
      gachas: parseCardGachaBanners(data?.gachas)
    };
  } catch {
    return empty;
  }
};

const fetchAvailableRegions = async ({
  baseUrl,
  cardId,
  region,
  detailPromise
}: {
  baseUrl: string;
  cardId: string;
  region: SupportedRegion;
  detailPromise: Promise<CardDetailFetchResult>;
}): Promise<SupportedRegion[]> => {
  try {
    const [detailResult, availabilityResponse] = await Promise.all([
      detailPromise,
      getCardsRegionsByIdAvailability({
        baseUrl,
        path: { id: cardId }
      })
    ]);
    const detectedRegions = availabilityResponse.error
      ? []
      : normalizeAvailableRegions(availabilityResponse.data);

    if (detailResult.cardExists && !detectedRegions.includes(region)) {
      return [region, ...detectedRegions];
    }

    return detectedRegions.includes(region) ? detectedRegions : [region, ...detectedRegions];
  } catch {
    return [region];
  }
};

const fetchCardPayload = async (
  detailPromise: Promise<CardDetailFetchResult>
): Promise<CardPayload> => {
  try {
    const detail = await detailPromise;
    return {
      card: detail.card,
      debugCardJson: detail.debugCardJson,
      error: detail.loadFailed ? "failedToLoadCardData" : null
    };
  } catch {
    return {
      card: null,
      debugCardJson: null,
      error: "failedToLoadCardData"
    };
  }
};

// How long a document request waits for the first-screen data before falling back to the
// streamed skeleton, so a slow upstream never blocks the first byte for long.
const FIRST_SCREEN_SSR_BUDGET_MS = 500;
// Once the card is in, the unit names only label it, so they get a short grace period and
// are streamed after that rather than holding the document back.
const UNIT_PROFILES_GRACE_MS = 100;

export const load: PageServerLoad = async ({ params, url, request, isDataRequest }) => {
  if (parseRouteId(params.id) === null) error(404, "Not found");
  const cardId = params.id;
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const detailPromise = fetchCardDetail({ baseUrl, region, cardId });
  const cardPayloadPromise = fetchCardPayload(detailPromise);
  const unitProfilesPromise = fetchUnitProfiles(baseUrl, region).then(toUnitProfileMap);
  // Returned as is, the page's `{:catch}` still sees a rejection; this only keeps one
  // that lands while the crawler embed is awaited from counting as unhandled.
  unitProfilesPromise.catch(() => undefined);

  // A full document load waits (within the budget) for the card and the unit names the
  // stage hero shows, so the HTML carries the title and hero image instead of the
  // skeleton. Client navigations (`isDataRequest`) keep streaming. A timeout or a
  // rejection resolves to null and leaves the promise streamed, so its pending and
  // error branches behave as before.
  const budgetedCardPayload = resolveSeoWithBudget(
    () => cardPayloadPromise,
    FIRST_SCREEN_SSR_BUDGET_MS
  );
  const firstScreenPromise = isDataRequest
    ? Promise.resolve([null, null] as const)
    : Promise.all([
        budgetedCardPayload,
        budgetedCardPayload.then((payload) =>
          payload ? resolveSeoWithBudget(() => unitProfilesPromise, UNIT_PROFILES_GRACE_MS) : null
        )
      ]);
  // Started before the wait below so the secondary data keeps loading alongside it.
  const availableRegions = fetchAvailableRegions({ baseUrl, cardId, region, detailPromise });

  // Link-preview crawlers never execute JavaScript, so streaming `{#await}`
  // titles are invisible to them. Resolve the SEO bundle server-side for crawlers only, in
  // the bundled English; browsers skip the embed. The budget guard keeps slow
  // upstream responses from blowing Discord's 10s unfurl window.
  const trained = parseTrainedParam(url?.searchParams.get("trained"));
  let seo: DiscordEmbedSeo | null = null;
  if (isSEOCrawler(request?.headers.get("user-agent"))) {
    seo = await resolveSeoWithBudget(async () => {
      const detail = await detailPromise;
      if (!detail.card) {
        return null;
      }
      const card = detail.card;
      // sometimes what the user wants is not what the user can get so we have to check if card can be trained
      const resolvedTrained = resolveEffectiveTrained(detail.card, trained);
      return buildDiscordEmbedSeo({
        pageTitle: createPageTitle(card.title, labels.titleCards),
        title: card.title,
        metaLine: buildCardMetaLine(
          {
            title: card.title,
            attr: card.attr,
            rarityType: card.rarityType,
            characterFirstName: card.character?.firstName,
            characterGivenName: card.character?.givenName,
            flavorText: card.flavorText
          },
          resolvedTrained,
          labels
        ),
        description: buildCardDescription({
          title: card.title,
          attr: card.attr,
          rarityType: card.rarityType,
          flavorText: card.flavorText
        }),
        imageUrl: resolveEmbedImageUrl(
          card.assetBundleName,
          (name) => getCardFullAssetURL(name, resolvedTrained, region),
          url?.origin
        ),
        canonicalUrl: buildCanonicalUrl(url?.origin, url?.pathname, resolvedTrained),
        openLabel: labels.open,
        includeComponent: isDiscordCrawler(request?.headers.get("user-agent"))
      });
    });
  }

  const [resolvedCardPayload, resolvedUnitProfiles] = await firstScreenPromise;

  return {
    cardId,
    region,
    regionLabel: regionLabels[region],
    trained,
    seo,
    availableRegions,
    cardPayload: resolvedCardPayload ?? cardPayloadPromise,
    params: detailPromise.then((d) => d.params),
    episodes: detailPromise.then((d) => d.episodes),
    relatedEvents: detailPromise.then((d) => d.relatedEvents),
    gachas: detailPromise.then((d) => d.gachas),
    unitProfiles: resolvedUnitProfiles ?? unitProfilesPromise
  };
};
