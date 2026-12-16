import {
  canTrain,
  num,
  obj,
  objs,
  str,
  time,
  toCard,
  toCardEpisodes,
  toCardPowers,
  toTrainingBonus,
  type Card,
  type MasterApi,
  type Region
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";

/** A card as lists show it. */
export type CardListItem = Pick<
  Card,
  | "id"
  | "prefix"
  | "assetBundleName"
  | "attr"
  | "rarity"
  | "initialTrained"
  | "characterId"
  | "releaseAt"
> & { readonly skillKind: string | null; readonly supportUnit: string | null };

export const toCardListItem = (card: Card): CardListItem => ({
  id: card.id,
  prefix: card.prefix,
  assetBundleName: card.assetBundleName,
  attr: card.attr,
  rarity: card.rarity,
  initialTrained: card.initialTrained,
  characterId: card.characterId,
  releaseAt: card.releaseAt,
  skillKind: card.skill?.kind ?? null,
  supportUnit: card.supportUnit
});

export type CardQuery = {
  readonly page?: number;
  readonly pageSize?: number;
  readonly character?: readonly number[];
  readonly attr?: readonly string[];
  readonly rarity?: readonly string[];
  readonly unit?: readonly string[];
  readonly skill?: readonly string[];
  readonly name?: string;
  readonly sortBy?: "releaseAt" | "id";
  readonly sortOrder?: "asc" | "desc";
};

export type CardPage = {
  readonly items: CardListItem[];
  readonly total: number;
  readonly hasNext: boolean;
  readonly page: number;
};

const csv = (values: readonly (string | number)[] | undefined): string | undefined =>
  values && values.length > 0 ? values.join(",") : undefined;

/** One page of a region's cards, filtered and sorted by the master API. */
export const fetchCardPage = async (
  api: MasterApi,
  region: Region,
  query: CardQuery = {}
): Promise<CardPage> => {
  const body = await api.get(`cards/${region}/list`, {
    page: query.page ?? 1,
    page_size: query.pageSize ?? 60,
    character: csv(query.character),
    attr: csv(query.attr),
    rarity: csv(query.rarity),
    unit: csv(query.unit),
    skill: csv(query.skill),
    name: query.name || undefined,
    // Unreleased cards too: the lists show them as a dated placeholder (src/lib/spoilers.ts).
    spoiler: true,
    sort_by: query.sortBy ?? "releaseAt",
    sort_order: query.sortOrder ?? "desc"
  });
  const pagination = obj(body.pagination);
  return {
    items: objs(body.items)
      .map(toCard)
      .filter((card): card is Card => card !== null)
      .map(toCardListItem),
    total: num(pagination?.total) ?? 0,
    hasNext: pagination?.has_next === true,
    page: num(pagination?.page) ?? 1
  };
};

export type CardStats = {
  readonly level: number;
  readonly performance: number;
  readonly technique: number;
  readonly stamina: number;
  readonly total: number;
};

const sum = (stats: { performance: number; technique: number; stamina: number }): number =>
  stats.performance + stats.technique + stats.stamina;

/** One card with everything its layer and page show. */
export const loadCardDetail = async (api: MasterApi, region: Region, id: number) => {
  const detail = await api.get(`cards/${region}/${id}/detail`);
  const card = toCard(detail.card);
  if (card === null) error(404, "Not found");

  const powers = toCardPowers(detail.params);
  const episodes = toCardEpisodes(detail.episodes);
  const trainingBonus = canTrain(card.rarity) ? toTrainingBonus(detail.params) : null;
  const top = powers.at(-1);
  const bonus = episodes.reduce(
    (total, episode) => ({
      performance: total.performance + episode.bonus.performance,
      technique: total.technique + episode.bonus.technique,
      stamina: total.stamina + episode.bonus.stamina
    }),
    trainingBonus ?? { performance: 0, technique: 0, stamina: 0 }
  );
  // Power at the highest level, trained and with both side stories read.
  const max: CardStats | null = top
    ? (() => {
        const stats = {
          performance: top.performance + bonus.performance,
          technique: top.technique + bonus.technique,
          stamina: top.stamina + bonus.stamina
        };
        return { level: top.level, ...stats, total: sum(stats) };
      })()
    : null;

  const events = objs(detail.events)
    .map((entry) => {
      const event = obj(entry.event);
      const eventId = num(entry.eventId) ?? num(event?.id);
      return eventId === null
        ? null
        : {
            id: eventId,
            name: str(event?.name) ?? "",
            eventType: str(event?.eventType),
            assetBundleName: str(event?.assetbundleName),
            startAt: time(event?.startAt),
            closedAt: time(event?.closedAt),
            bonusRate: num(entry.bonusRate)
          };
    })
    .filter((event) => event !== null);

  const gachas = objs(detail.gachas)
    .map((gacha) => {
      const gachaId = num(gacha.id);
      return gachaId === null
        ? null
        : {
            id: gachaId,
            name: str(gacha.name) ?? "",
            assetBundleName: str(gacha.assetbundleName),
            startAt: time(gacha.startAt)
          };
    })
    .filter((gacha) => gacha !== null);

  // The character's other cards of this rarity, newest first.
  const siblings =
    card.characterId !== null && card.rarity !== null
      ? await fetchCardPage(api, region, {
          character: [card.characterId],
          rarity: [card.rarity],
          pageSize: 13
        })
          .then((page) => page.items.filter((item) => item.id !== card.id).slice(0, 12))
          .catch(() => [])
      : [];

  return { region, card, max, powers, episodes, events, gachas, siblings };
};

export type CardDetailData = Awaited<ReturnType<typeof loadCardDetail>>;
