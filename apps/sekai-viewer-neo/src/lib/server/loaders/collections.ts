import {
  num,
  obj,
  objs,
  str,
  toComicSummary,
  toCostumeSummary,
  toHonorSummary,
  toStampSummary,
  type ComicSummary,
  type CostumeSummary,
  type HonorSummary,
  type MasterApi,
  type Region,
  type StampSummary
} from "@platform/sekai-domain";
import { buildPictureUrl } from "@platform/image-composer";
import {
  toCatalogueHonorDegree,
  toHonorPictureSpec
} from "@platform/ui-shell/honor-degree-adapter";
import { COMPOSED_IMAGE_BASE, composedImagesOn } from "#lib/composed-image.js";
import { listSpoiler } from "../api.js";
import { toListPage, type ListPage } from "./events-list.js";

// Library collections: costumes, honors (titles), stamps and comics.

export type CollectionQuery = {
  readonly page?: number;
  readonly pageSize?: number;
  readonly character?: number | null;
  /** Any of these characters (costumes and stamps; `character` wins when set). */
  readonly characters?: readonly number[];
  /** Name search (costumes and stamps). */
  readonly name?: string;
  readonly sortBy?: string;
  readonly sortOrder?: "asc" | "desc";
};

export const fetchCostumePage = async (
  api: MasterApi,
  region: Region,
  query: CollectionQuery = {}
): Promise<ListPage<CostumeSummary>> =>
  toListPage(
    await api.get(`costume3dOutfits/${region}/list`, {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 48,
      character_id: query.character ?? (query.characters?.join(",") || undefined),
      name: query.name || undefined,
      spoiler: listSpoiler(),
      sort_by: query.sortBy ?? "publishedAt",
      sort_order: query.sortOrder ?? "desc"
    }),
    toCostumeSummary
  );

export type HonorRow = HonorSummary & { readonly picture: string | null };

/** Resolve the catalogue preview from this list row, without fetching each title separately. */
const toHonorRow = (value: unknown, region: Region): HonorRow | null => {
  const raw = obj(value);
  const summary = toHonorSummary(raw);
  if (!raw || !summary) return null;
  if (!composedImagesOn()) return { ...summary, picture: null };

  const metadata = obj(raw.group);
  const group = {
    id: num(metadata?.id) ?? num(raw.groupId),
    name: summary.groupName,
    honorType: summary.honorType,
    backgroundAssetBundleName: str(metadata?.backgroundAssetbundleName),
    frameName: str(metadata?.frameName),
    isMedalDisplayed: metadata?.isMedalDisplayed !== false
  };
  const honor = {
    id: summary.id,
    name: summary.name,
    seq: num(raw.seq),
    group,
    groupId: num(raw.groupId),
    assetBundleName: summary.assetBundleName,
    honorRarity: summary.rarity,
    honorMissionType: str(raw.honorMissionType),
    honorType: str(raw.honorType),
    honorTypeId: num(raw.honorTypeId),
    levels: objs(raw.levels).map((level) => ({
      level: num(level.level),
      assetBundleName: str(level.assetbundleName),
      honorRarity: str(level.honorRarity),
      description: str(level.description),
      honorId: summary.id,
      bonus: num(level.bonus)
    }))
  };
  const { main } = toCatalogueHonorDegree(honor, group, null, null, {
    region,
    cataloguePreview: true
  });
  const spec = toHonorPictureSpec(main, region);
  return { ...summary, picture: spec ? buildPictureUrl(spec, COMPOSED_IMAGE_BASE) : null };
};

export const fetchHonorPage = async (
  api: MasterApi,
  region: Region,
  query: CollectionQuery = {}
): Promise<ListPage<HonorRow>> =>
  toListPage(
    await api.get(`honors/${region}/list`, {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 48,
      sort_by: "id",
      sort_order: query.sortOrder ?? "desc"
    }),
    (value) => toHonorRow(value, region)
  );

export const fetchStampPage = async (
  api: MasterApi,
  region: Region,
  query: CollectionQuery = {}
): Promise<ListPage<StampSummary>> =>
  toListPage(
    await api.get(`stamps/${region}/list`, {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 48,
      character_id: query.character ?? (query.characters?.join(",") || undefined),
      name: query.name || undefined,
      spoiler: listSpoiler(),
      sort_by: "id",
      sort_order: query.sortOrder ?? "desc"
    }),
    toStampSummary
  );

export const fetchComicPage = async (
  api: MasterApi,
  region: Region,
  query: CollectionQuery = {}
): Promise<ListPage<ComicSummary>> =>
  toListPage(
    await api.get(`comics/${region}/list`, {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 48
    }),
    toComicSummary
  );
