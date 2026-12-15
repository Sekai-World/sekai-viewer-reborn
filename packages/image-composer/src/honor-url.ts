import {
  HONOR_MAX_CLEAR_COUNT,
  HONOR_MAX_LEVEL,
  HONOR_SLOTS,
  isHonorBundleName,
  isHonorColor,
  isHonorRankMatchBundleName,
  type HonorPictureSpec,
  type HonorRarity,
  type HonorSlot
} from "./honor";
import type { HonorMedalTier } from "./honor-geometry";
import { isPictureRegion } from "./layout";

/**
 * The URLs of composed honors: `honor/{variant}/{region}/{main|sub}.webp?{query}`, where the
 * query names each layer's source in one fixed order per variant and ends in `v`. Bundle names
 * match a strict pattern, numbers have no leading zeros and colours are six lower-case hex
 * digits, so nothing needs escaping and every picture has exactly one URL.
 */

type HonorKind = HonorPictureSpec["kind"];

export const HONOR_KIND_PATHS: Readonly<Record<HonorKind, string>> = {
  "honor-regular": "honor/regular",
  "honor-event": "honor/event",
  "honor-birthday": "honor/birthday",
  "honor-live-master": "honor/live-master",
  "honor-rank-match": "honor/rank-match",
  "honor-bonds": "honor/bonds"
};

type Params = readonly (readonly [string, string])[];

const optional = (key: string, value: string | number | null): Params =>
  value === null ? [] : [[key, String(value)]];

/** The query parameters of a spec, in their canonical order, without `v`. */
const getHonorParams = (spec: HonorPictureSpec): Params => {
  switch (spec.kind) {
    case "honor-regular":
      return [
        [spec.styled ? "bg" : "b", spec.body],
        ["r", String(spec.rarity)],
        ...optional("lv", spec.level),
        ...optional("w", spec.word),
        ...optional("md", spec.medal)
      ];
    case "honor-event":
      return [
        ["b", spec.body],
        ["rk", spec.rank],
        ...optional("f", spec.frame),
        ["r", String(spec.rarity)]
      ];
    case "honor-birthday":
      return [
        ["b", spec.body],
        ["f", spec.frame],
        ["r", String(spec.rarity)],
        ...optional("lv", spec.level)
      ];
    case "honor-live-master":
      return [
        ["b", spec.body],
        ["r", String(spec.rarity)],
        ...optional("lv", spec.level),
        ...optional("cc", spec.clearCount)
      ];
    case "honor-rank-match":
      return [["b", spec.body], ["t", spec.tier], ...optional("r", spec.rarity)];
    case "honor-bonds":
      return [
        ["c1", spec.left.color],
        ["ch1", spec.left.character],
        ["c2", spec.right.color],
        ["ch2", spec.right.character],
        ...optional("w", spec.word),
        ...optional("r", spec.rarity),
        ...optional("lv", spec.level),
        ...optional("md", spec.medal)
      ];
  }
};

export const getHonorQuery = (spec: HonorPictureSpec, version: number): string =>
  `?${[...getHonorParams(spec), ["v", String(version)]]
    .map(([key, value]) => `${key}=${value}`)
    .join("&")}`;

export const getHonorPath = (spec: HonorPictureSpec): string =>
  `${HONOR_KIND_PATHS[spec.kind]}/${spec.region}/${spec.slot}.webp`;

/** Parameters each variant takes; anything else is refused. */
const HONOR_KIND_PARAMETERS: Readonly<Record<HonorKind, readonly string[]>> = {
  "honor-regular": ["b", "bg", "r", "lv", "w", "md", "v"],
  "honor-event": ["b", "rk", "f", "r", "v"],
  "honor-birthday": ["b", "f", "r", "lv", "v"],
  "honor-live-master": ["b", "r", "lv", "cc", "v"],
  "honor-rank-match": ["b", "t", "r", "v"],
  "honor-bonds": ["c1", "ch1", "c2", "ch2", "w", "r", "lv", "md", "v"]
};

const RARITY_PATTERN = /^[1-4]$/;
const MEDAL_PATTERN = /^[1-9]$/;
const COUNT_PATTERN = /^(?:0|[1-9]\d{0,8})$/;

/** One parameter's value, or null when it is malformed. */
type Reader<T> = (value: string) => T | null;

const readRarity: Reader<HonorRarity> = (value) =>
  RARITY_PATTERN.test(value) ? (Number(value) as HonorRarity) : null;
const readMedal: Reader<HonorMedalTier> = (value) =>
  MEDAL_PATTERN.test(value) ? (Number(value) as HonorMedalTier) : null;
const readLevel: Reader<number> = (value) =>
  COUNT_PATTERN.test(value) && Number(value) >= 1 && Number(value) <= HONOR_MAX_LEVEL
    ? Number(value)
    : null;
const readClearCount: Reader<number> = (value) =>
  COUNT_PATTERN.test(value) && Number(value) <= HONOR_MAX_CLEAR_COUNT ? Number(value) : null;
const readName: Reader<string> = (value) => (isHonorBundleName(value) ? value : null);
const readRankMatchName: Reader<string> = (value) =>
  isHonorRankMatchBundleName(value) ? value : null;
const readColor: Reader<string> = (value) => (isHonorColor(value) ? value : null);

class HonorQueryError extends Error {}

const createQueryReader = (params: Map<string, string>) => {
  const read = <T>(key: string, reader: Reader<T>): T | null => {
    const value = params.get(key);
    if (value === undefined) return null;
    const parsed = reader(value);
    if (parsed === null) throw new HonorQueryError(`malformed ${key}`);
    return parsed;
  };
  const require = <T>(key: string, reader: Reader<T>): T => {
    const value = read(key, reader);
    if (value === null) throw new HonorQueryError(`missing ${key}`);
    return value;
  };
  return { read, require };
};

const parseHonorSpec = (
  kind: HonorKind,
  base: { region: HonorPictureSpec["region"]; slot: HonorSlot },
  params: Map<string, string>
): HonorPictureSpec => {
  const { read, require } = createQueryReader(params);
  const main = base.slot === "main";
  const mainOnly = <T>(key: string, reader: Reader<T>): T | null => {
    const value = read(key, reader);
    if (value !== null && !main) throw new HonorQueryError(`${key} is drawn in the main slot only`);
    return value;
  };
  switch (kind) {
    case "honor-regular": {
      const body = read("b", readName);
      const styledBody = read("bg", readName);
      if ((body === null) === (styledBody === null)) {
        throw new HonorQueryError("name exactly one of b and bg");
      }
      return {
        kind,
        ...base,
        body: body ?? styledBody ?? "",
        styled: styledBody !== null,
        rarity: require("r", readRarity),
        level: read("lv", readLevel),
        word: mainOnly("w", readName),
        medal: read("md", readMedal)
      };
    }
    case "honor-event":
      return {
        kind,
        ...base,
        body: require("b", readName),
        rank: require("rk", readName),
        frame: read("f", readName),
        rarity: require("r", readRarity)
      };
    case "honor-birthday":
      return {
        kind,
        ...base,
        body: require("b", readName),
        frame: require("f", readName),
        rarity: require("r", readRarity),
        level: read("lv", readLevel)
      };
    case "honor-live-master":
      return {
        kind,
        ...base,
        body: require("b", readName),
        rarity: require("r", readRarity),
        level: mainOnly("lv", readLevel),
        clearCount: read("cc", readClearCount)
      };
    case "honor-rank-match":
      return {
        kind,
        ...base,
        body: require("b", readRankMatchName),
        tier: require("t", readRankMatchName),
        rarity: read("r", readRarity)
      };
    case "honor-bonds":
      return {
        kind,
        ...base,
        left: { color: require("c1", readColor), character: require("ch1", readName) },
        right: { color: require("c2", readColor), character: require("ch2", readName) },
        word: mainOnly("w", readName),
        rarity: read("r", readRarity),
        level: read("lv", readLevel),
        medal: read("md", readMedal)
      };
  }
};

export type HonorUrlParseResult =
  | { ok: true; spec: HonorPictureSpec; version: number }
  | { ok: false; status: 400 | 404; reason: string };

const VERSION_PATTERN = /^[1-9]\d{0,8}$/;

/**
 * Reads `honor/{variant}/{region}/{slot}.webp` and its raw query. The version is returned for the
 * caller to check; the query must be exactly the canonical one for the spec it names.
 */
export const parseHonorUrl = (path: string, search: string): HonorUrlParseResult => {
  const segments = path.split("/");
  const kind =
    segments.length === 4
      ? (Object.entries(HONOR_KIND_PATHS).find(
          ([, kindPath]) => kindPath === `${segments[0]}/${segments[1]}`
        )?.[0] as HonorKind | undefined)
      : undefined;
  if (kind === undefined) return { ok: false, status: 404, reason: "unknown picture" };
  const [, , region = "", file = ""] = segments;
  if (!isPictureRegion(region)) return { ok: false, status: 400, reason: "unknown region" };
  const slot = HONOR_SLOTS.find((candidate) => file === `${candidate}.webp`);
  if (slot === undefined) return { ok: false, status: 400, reason: "malformed file name" };

  const params = new URLSearchParams(search);
  const keys = [...params.keys()];
  const known = HONOR_KIND_PARAMETERS[kind];
  if (new Set(keys).size !== keys.length || !keys.every((key) => known.includes(key))) {
    return {
      ok: false,
      status: 400,
      reason: `the query may name only ${known.join(", ")}, once each`
    };
  }
  const version = params.get("v") ?? "";
  if (!VERSION_PATTERN.test(version))
    return { ok: false, status: 400, reason: "malformed version" };

  let spec: HonorPictureSpec;
  try {
    spec = parseHonorSpec(kind, { region, slot }, new Map(params));
  } catch (error) {
    if (error instanceof HonorQueryError) return { ok: false, status: 400, reason: error.message };
    throw error;
  }
  if (search !== getHonorQuery(spec, Number(version))) {
    return { ok: false, status: 400, reason: "the query is not in its canonical form" };
  }
  return { ok: true, spec, version: Number(version) };
};
