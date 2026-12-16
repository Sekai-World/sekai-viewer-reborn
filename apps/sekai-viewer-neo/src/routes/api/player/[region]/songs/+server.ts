import { json } from "@sveltejs/kit";
import { isUnitCode } from "@platform/sekai-domain";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import { loadSongList } from "#lib/server/loaders/player.js";
import type { RequestHandler } from "./$types";

/**
 * Every released song a Library filter lists (`?unit=&q=&sort=&order=`, as the Library's), for
 * Play all.
 */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const unit = url.searchParams.get("unit");
  const sort = url.searchParams.get("sort");
  const order = url.searchParams.get("order");
  const songs = await withApi(() =>
    loadSongList(masterApi(fetch), region, {
      unit: isUnitCode(unit) ? unit : null,
      name: url.searchParams.get("q")?.trim().slice(0, 100) || undefined,
      sortBy: sort === "pronunciation" ? "pronunciation" : "publishedAt",
      sortOrder: order === "asc" ? "asc" : "desc"
    })
  );
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(songs);
};
