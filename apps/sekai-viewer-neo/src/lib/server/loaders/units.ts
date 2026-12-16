import {
  num,
  obj,
  objs,
  str,
  unitMembers,
  type MasterApi,
  type Region,
  type UnitCode
} from "@platform/sekai-domain";
import { optional } from "#lib/server/api.js";
import { fetchSongPage } from "./library.js";

/** A unit's newest songs on its page; "All songs" opens the Library's song list of the unit. */
export const UNIT_SONG_COUNT = 6;

export type UnitProfile = {
  readonly unit: UnitCode;
  /** The unit's name in the server's language. */
  readonly name: string;
  readonly sentence: string | null;
  readonly color: string | null;
};

export const toUnitProfile = (value: unknown, unit: UnitCode): UnitProfile | null => {
  const raw = obj(value);
  const name = str(raw?.unitName) ?? str(raw?.unitProfileName);
  if (!raw || !name) return null;
  return { unit, name, sentence: str(raw.profileSentence), color: str(raw.colorCode) };
};

/**
 * The unit's members, in character order: the API's roster (which also lists the Virtual
 * Singers who join the unit), or the unit's own members when it is unavailable.
 */
export const toUnitMembers = (value: unknown, unit: UnitCode): number[] => {
  const ids = objs(obj(value)?.items)
    .map((member) => num(member.gameCharacterId))
    .filter((id): id is number => id !== null && Number.isInteger(id) && id > 0);
  return ids.length > 0 ? [...new Set(ids)].sort((a, b) => a - b) : [...unitMembers[unit]];
};

/** A unit: its profile, members and newest songs. */
export const loadUnit = async (api: MasterApi, region: Region, unit: UnitCode) => {
  const [profile, members, songs] = await Promise.all([
    api.get(`unitProfiles/${region}/${unit}`),
    optional(() => api.get(`unitProfiles/${region}/${unit}/members`)),
    optional(() => fetchSongPage(api, region, { unit, pageSize: UNIT_SONG_COUNT }))
  ]);
  return {
    region,
    profile: toUnitProfile(profile, unit) ?? { unit, name: unit, sentence: null, color: null },
    members: toUnitMembers(members, unit),
    songs: songs?.items.slice(0, UNIT_SONG_COUNT) ?? [],
    songTotal: songs?.total ?? 0
  };
};

export type UnitData = Awaited<ReturnType<typeof loadUnit>>;
