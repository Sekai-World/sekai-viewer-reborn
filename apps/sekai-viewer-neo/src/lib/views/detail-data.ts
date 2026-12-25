import type { MusicDifficulty, MusicVocal } from "@platform/sekai-domain";
import type { CardDetailData } from "#lib/server/loaders/cards.js";
import type { MusicDetailData } from "#lib/server/loaders/musics.js";

export type DetailData = {
  readonly key: string;
  readonly fields: readonly { readonly name: string; readonly value: string | number }[];
  readonly json: () => string;
};

const fields = (values: Record<string, string | number | null | undefined>) =>
  Object.entries(values).flatMap(([name, value]) =>
    value === null || value === undefined || value === "" ? [] : [{ name, value }]
  );

// Select public model fields explicitly. Page data also contains layout state, and the
// paginated "Also in" list is not a complete list of the card's gachas.
export const cardDetails = (
  {
    region,
    card,
    episodes,
    events,
    gachas,
    virtualLives,
    powers,
    trainingBonus,
    masterRankBonuses
  }: CardDetailData,
  trained: boolean
): DetailData => {
  const art = trained ? "trained" : "untrained";
  return {
    key: `card/${region}/${card.id}`,
    fields: fields({
      region,
      cardId: card.id,
      characterId: card.characterId,
      assetBundleName: card.assetBundleName,
      art,
      releaseAt: card.releaseAt,
      supplyType: card.supplyType,
      eventIds: events.map((event) => event.id).join(", "),
      episodeIds: episodes.map((episode) => episode.id).join(", ")
    }),
    json: () =>
      JSON.stringify(
        {
          region,
          selection: { art },
          card,
          powers,
          trainingBonus,
          masterRankBonuses,
          episodes,
          events,
          pickupGachas: gachas,
          virtualLives
        },
        null,
        2
      )
  };
};

export const songDetails = (
  {
    region,
    music,
    assetServer,
    difficulties,
    vocals,
    availableRegions,
    regionLimited
  }: MusicDetailData,
  vocal: MusicVocal | null,
  difficulty: MusicDifficulty | null
): DetailData => ({
  key: `music/${region}/${music.id}`,
  fields: fields({
    region,
    musicId: music.id,
    assetBundleName: music.assetBundleName,
    assetServer,
    publishedAt: music.publishedAt,
    vocalId: vocal?.id,
    "vocal.assetBundleName": vocal?.assetBundleName,
    difficulty: difficulty?.difficulty,
    noteCount: difficulty?.noteCount
  }),
  json: () =>
    JSON.stringify(
      {
        region,
        selection: { vocalId: vocal?.id ?? null, difficulty: difficulty?.difficulty ?? null },
        music: { ...music, difficulties, availableRegions, regionLimited },
        vocals,
        assetServer
      },
      null,
      2
    )
});
