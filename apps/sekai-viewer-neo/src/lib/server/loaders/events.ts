import { SEKAI_API_BASE_URL } from "$app/env/private";
import {
  borderRanks,
  eventBonusAttr,
  eventBonusCharacters,
  num,
  obj,
  objs,
  speedPerHour,
  str,
  thinPoints,
  time,
  toEventCards,
  toEventDeckBonuses,
  toEventStoryEpisodes,
  toEventSummary,
  toRankingPoints,
  toRarityBonuses,
  type EventSummary,
  type MasterApi,
  type RankingPoint,
  type Region
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";
import { optional } from "../api.js";

// The event layer (spec III.2): the event, its bonus, cards, songs, gacha, story and rewards from
// the master API, and its ranking borders from sekai-api (streamed: they arrive after the page).

export type RankingTier = {
  readonly rank: number;
  readonly score: number;
  /** Points per hour over the last hour of data. */
  readonly speed: number | null;
  readonly points: RankingPoint[];
};

export type EventRanking =
  | { readonly status: "available"; readonly updatedAt: number; readonly tiers: RankingTier[] }
  | { readonly status: "unavailable" };

/** Regions with ranking data in sekai-api. */
const rankingRegions: readonly Region[] = ["jp", "tw", "en", "kr"];
const RANKING_TIMEOUT_MS = 8_000;
const CHART_POINTS = 160;

const sekaiApiBase = (): string | null => {
  let value = (SEKAI_API_BASE_URL ?? "").trim();
  while (value.endsWith("/")) value = value.slice(0, -1);
  if (value.endsWith("/api")) value = value.slice(0, -4);
  return value || null;
};

/** The ranking borders of an event over time, or unavailable. Never rejects. */
export const loadEventRanking = async (
  fetch: typeof globalThis.fetch,
  region: Region,
  event: EventSummary,
  now = Date.now()
): Promise<EventRanking> => {
  const base = sekaiApiBase();
  if (base === null || !rankingRegions.includes(region)) return { status: "unavailable" };
  if (event.startAt !== null && event.startAt > now) return { status: "unavailable" };
  const tiers = await Promise.all(
    borderRanks.map(async (rank): Promise<RankingTier | null> => {
      try {
        const query = new URLSearchParams({ region, rank: String(rank) });
        const response = await fetch(`${base}/event/${event.id}/rankings/graph?${query}`, {
          signal: AbortSignal.timeout(RANKING_TIMEOUT_MS)
        });
        if (!response.ok) return null;
        const points = toRankingPoints(await response.json());
        const last = points.at(-1);
        if (!last) return null;
        return {
          rank,
          score: last.score,
          speed: speedPerHour(points),
          points: thinPoints(points, CHART_POINTS)
        };
      } catch {
        return null;
      }
    })
  );
  const found = tiers.filter((tier) => tier !== null);
  if (found.length === 0) return { status: "unavailable" };
  return {
    status: "available",
    updatedAt: Math.max(...found.map((tier) => tier.points.at(-1)?.at ?? 0)),
    tiers: found
  };
};

export type EventSong = {
  readonly id: number;
  readonly title: string;
  readonly assetBundleName: string | null;
};

export type EventGacha = {
  readonly id: number;
  readonly name: string;
  readonly startAt: number | null;
};

/** The gacha that features an event's cards: the one starting nearest the event. */
const findEventGacha = async (
  api: MasterApi,
  region: Region,
  cardId: number | undefined,
  startAt: number | null
): Promise<EventGacha | null> => {
  if (cardId === undefined) return null;
  const body = await optional(() => api.get(`cards/${region}/${cardId}/gachas`));
  const gachas = objs(body?.gachas)
    .map((gacha) => ({
      id: num(gacha.id),
      name: str(gacha.name) ?? "",
      startAt: time(gacha.startAt)
    }))
    .filter((gacha): gacha is EventGacha => gacha.id !== null);
  const distance = (gacha: EventGacha): number =>
    startAt === null || gacha.startAt === null ? Infinity : Math.abs(gacha.startAt - startAt);
  return gachas.sort((left, right) => distance(left) - distance(right))[0] ?? null;
};

/** One event with everything its layer and page show. */
export const loadEventDetail = async (
  api: MasterApi,
  fetch: typeof globalThis.fetch,
  region: Region,
  id: number
) => {
  const [detail, stories] = await Promise.all([
    api.get(`events/${region}/${id}/detail`),
    optional(() => api.get(`eventStories/${region}/list`, { event_id: id }))
  ]);
  const event = toEventSummary(detail.event);
  if (event === null) error(404, "Not found");

  const bonuses = obj(detail.bonuses);
  const deckBonuses = toEventDeckBonuses(bonuses?.eventDeckBonuses);
  const cards = toEventCards(obj(detail.cards)?.items);
  const featured = cards.find((card) => card.rarity === "rarity_4" && card.bonusRate > 0);
  const gacha = await findEventGacha(api, region, featured?.cardId, event.startAt);

  const songs: EventSong[] = objs(obj(detail.musics)?.items)
    .map((music) => ({
      id: num(music.musicId) ?? 0,
      title: str(music.title) ?? "",
      assetBundleName: str(music.assetbundleName)
    }))
    .filter((music) => music.id > 0);

  const story = objs(stories?.items).find((item) => num(item.eventId) === id) ?? null;
  const rewardSummary = obj(obj(detail.rewards)?.summary);
  const virtualLive = obj(obj(detail.event)?.virtualLive);

  return {
    region,
    loadedAt: Date.now(),
    event,
    unitName: str(obj(obj(detail.event)?.unit)?.unitName),
    bonus: {
      characters: eventBonusCharacters(deckBonuses),
      attr: eventBonusAttr(deckBonuses),
      deck: deckBonuses,
      rarity: toRarityBonuses(bonuses?.eventRarityBonusRates)
    },
    cards,
    songs,
    gacha,
    story: story
      ? { outline: str(story.outline), episodes: toEventStoryEpisodes(story) }
      : { outline: null, episodes: [] },
    rewardTiers: num(rewardSummary?.totalRangeCount),
    virtualLive:
      virtualLive && num(virtualLive.id) !== null
        ? { id: num(virtualLive.id) as number, name: str(virtualLive.name) ?? "" }
        : null,
    // Streamed: the page shows before sekai-api answers.
    ranking: loadEventRanking(fetch, region, event)
  };
};

export type EventDetailData = Awaited<ReturnType<typeof loadEventDetail>>;
