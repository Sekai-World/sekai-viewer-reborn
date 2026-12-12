import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { loadHomeRegionData } from "#lib/server/home-page-data.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import type { RequestHandler } from "./$types";

// Messages in the payload are `server` message keys; the home page translates them.
export const GET: RequestHandler = async ({ params, url }) => {
  const region = normalizeRegion(params.region);
  const regionData = await loadHomeRegionData({
    baseUrl: getMasterApiBaseUrl(),
    region,
    spoiler: readSpoilerQuery(url.searchParams)
  });

  return Response.json(regionData);
};
