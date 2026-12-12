import { DEFAULT_REGION, readRequestPreferredRegion } from "#lib/i18n/region.js";
import { getVersions } from "@platform/sekai-master-api-sdk";
import {
  loadHomeLatestData,
  loadHomeNews,
  loadHomeRegionEventCard,
  parseVersionsByRegion,
  type VersionsByRegion
} from "#lib/server/home-page-data.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import type { PageServerLoad } from "./$types";

const loadVersionsByRegion = async (baseUrl: string): Promise<VersionsByRegion> => {
  try {
    const response = await getVersions({ baseUrl });
    if (response.error) {
      return {};
    }

    return parseVersionsByRegion(response.data);
  } catch {
    return {};
  }
};

export const load: PageServerLoad = async ({ cookies, url }) => {
  const baseUrl = getMasterApiBaseUrl();
  const versionsByRegion = await loadVersionsByRegion(baseUrl);
  const initialRegion = readRequestPreferredRegion(cookies) ?? DEFAULT_REGION;
  const initialCard = loadHomeRegionEventCard({ baseUrl, region: initialRegion });
  const initialLatestData = loadHomeLatestData(
    baseUrl,
    initialRegion,
    readSpoilerQuery(url.searchParams)
  );
  const initialNews = loadHomeNews(initialRegion);

  return {
    initialRegion,
    initialCard,
    initialLatestData,
    initialNews,
    versionsByRegion
  };
};
