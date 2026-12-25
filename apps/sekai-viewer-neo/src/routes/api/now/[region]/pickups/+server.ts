import { json } from "@sveltejs/kit";
import { toGacha, type MasterApi, type Region } from "@platform/sekai-domain";
import { masterApi, optional, routeRegion, withApi } from "#lib/server/api.js";
import { fetchGachaPage } from "#lib/server/loaders/gachas.js";
import type { RequestHandler } from "./$types";

const DAY_MS = 86_400_000;
const MAX_GACHA_DURATION = 60 * DAY_MS;
const MAX_PICKUP_GACHAS = 6;

type GachaPickups = { readonly id: number; readonly cardIds: number[] };

const loadPickups = async (
  api: MasterApi,
  region: Region,
  now: number
): Promise<GachaPickups[]> => {
  const page = await fetchGachaPage(api, region, { status: "ongoing" }, now);
  const candidates = page.items
    .filter(
      (gacha) =>
        gacha.startAt !== null &&
        gacha.endAt !== null &&
        gacha.startAt <= now &&
        now < gacha.endAt &&
        gacha.endAt - gacha.startAt <= MAX_GACHA_DURATION
    )
    .sort((left, right) => (left.endAt ?? 0) - (right.endAt ?? 0) || left.id - right.id)
    .slice(0, MAX_PICKUP_GACHAS);

  const details = await Promise.all(
    candidates.map(async ({ id }): Promise<GachaPickups | null> => {
      const gacha = toGacha(await optional(() => api.get(`gachas/${region}/${id}`)));
      if (!gacha || gacha.id !== id || gacha.pickupIds.length === 0) return null;
      return { id, cardIds: [...gacha.pickupIds] };
    })
  );

  return details.filter((gacha): gacha is GachaPickups => gacha !== null);
};

/** Pick-up card IDs for short-running gachas open now, for the public Now home page. */
export const GET: RequestHandler = async ({ params, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const pickups = await withApi(() => loadPickups(masterApi(fetch), region, Date.now()));
  setHeaders({ "cache-control": "public, max-age=300" });
  return json(pickups);
};
