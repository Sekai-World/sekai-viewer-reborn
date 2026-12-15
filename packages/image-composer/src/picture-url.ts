import { getCardLandscapeLayout, isCardMasterRank, type CardLandscapeSpec } from "./card-landscape";
import {
  getCardThumbnailLayout,
  isCardAssetBundleName,
  isCardAttribute,
  isCardRarity,
  type CardThumbnailSpec
} from "./card-thumbnail";
import { isPictureRegion, type PictureLayout } from "./layout";

export type PictureSpec = CardThumbnailSpec | CardLandscapeSpec;

/**
 * The version of each kind's look. It is part of each URL, and a request naming another version
 * is answered 404: raise a kind's version whenever its layout or encoding changes, so cached
 * pictures of the old look are never served under a new URL and old URLs never cache the new
 * look. Each kind has its own, so changing one kind leaves the others' cached pictures alone.
 */
export const COMPOSITION_VERSIONS: Readonly<Record<PictureSpec["kind"], number>> = Object.freeze({
  "card-thumbnail": 1,
  "card-landscape": 1
});

export const getPictureLayout = (spec: PictureSpec): PictureLayout =>
  spec.kind === "card-landscape" ? getCardLandscapeLayout(spec) : getCardThumbnailLayout(spec);

const KIND_PATHS: Readonly<Record<PictureSpec["kind"], string>> = {
  "card-thumbnail": "card/thumbnail",
  "card-landscape": "card/landscape"
};
const TRAINED_SUFFIX = "_after_training.webp";
const NORMAL_SUFFIX = "_normal.webp";

/**
 * The canonical query of a picture, in its one fixed parameter order: `r`, `a`, then `m` for a
 * landscape card with a master rank, then `v`.
 */
const getPictureQuery = (spec: PictureSpec): string => {
  const masterRank =
    spec.kind === "card-landscape" && spec.masterRank !== null ? `&m=${spec.masterRank}` : "";
  return `?r=${spec.rarity}&a=${spec.attr}${masterRank}&v=${COMPOSITION_VERSIONS[spec.kind]}`;
};

/** `base` without its trailing slashes; a loop, so no input can make it slow. */
const trimTrailingSlashes = (base: string): string => {
  let end = base.length;
  while (end > 0 && base[end - 1] === "/") end -= 1;
  return base.slice(0, end);
};

/**
 * The one URL of a picture under `base` (the path the app mounts the endpoint at, such as
 * `/img`): `{base}/card/{thumbnail|landscape}/{region}/{assetBundleName}_{normal|after_training}.webp`
 * followed by `?r={rarity}&a={attr}&v={version}`, with `&m={masterRank}` before `v` for a
 * landscape card with a master rank. Every value comes from a closed set or a strict pattern, so
 * nothing needs escaping and the edge cache key is stable.
 */
export const buildPictureUrl = (spec: PictureSpec, base: string): string =>
  `${trimTrailingSlashes(base)}/${KIND_PATHS[spec.kind]}/${spec.region}/${spec.assetBundleName}${
    spec.trained ? TRAINED_SUFFIX : NORMAL_SUFFIX
  }${getPictureQuery(spec)}`;

export type PictureUrlParseResult =
  | { ok: true; spec: PictureSpec }
  /** 400 for a malformed request, 404 for a picture that does not exist (or another version). */
  | { ok: false; status: 400 | 404; reason: string };

const reject = (status: 400 | 404, reason: string): PictureUrlParseResult => ({
  ok: false,
  status,
  reason
});

const VERSION_PATTERN = /^[1-9]\d{0,8}$/;
const MASTER_RANK_PATTERN = /^[0-5]$/;

const parseKind = (path: string): PictureSpec["kind"] | null => {
  for (const [kind, kindPath] of Object.entries(KIND_PATHS)) {
    if (kindPath === path) return kind as PictureSpec["kind"];
  }
  return null;
};

const parseFileName = (file: string): { assetBundleName: string; trained: boolean } | null => {
  const suffix = [TRAINED_SUFFIX, NORMAL_SUFFIX].find((candidate) => file.endsWith(candidate));
  if (suffix === undefined) return null;
  const assetBundleName = file.slice(0, -suffix.length);
  return isCardAssetBundleName(assetBundleName)
    ? { assetBundleName, trained: suffix === TRAINED_SUFFIX }
    : null;
};

/**
 * The query's values, or null unless it names each of `required` once, and `optional` at most
 * once, and nothing else.
 */
const readQuery = (
  search: string,
  required: readonly string[],
  optional: readonly string[]
): Map<string, string> | null => {
  const params = new URLSearchParams(search);
  const keys = [...params.keys()];
  const known = [...required, ...optional];
  if (
    new Set(keys).size !== keys.length ||
    !required.every((key) => keys.includes(key)) ||
    !keys.every((key) => known.includes(key))
  ) {
    return null;
  }
  return new Map(params);
};

/**
 * Reads a request for a picture: `path` is the raw (still percent-encoded) URL path below the
 * mount point, without a leading slash, and `search` the raw query including its `?`. Only the
 * exact URL `buildPictureUrl` makes for a spec is accepted; anything else is rejected without
 * normalising it, so no second URL can reach the same picture.
 */
export const parsePictureUrl = (path: string, search: string): PictureUrlParseResult => {
  const segments = path.split("/");
  const kind = segments.length === 4 ? parseKind(`${segments[0]}/${segments[1]}`) : null;
  if (kind === null) return reject(404, "unknown picture");
  const [, , region = "", file = ""] = segments;
  if (!isPictureRegion(region)) return reject(400, "unknown region");
  const name = parseFileName(file);
  if (name === null) return reject(400, "malformed file name");

  const landscape = kind === "card-landscape";
  const query = readQuery(search, ["r", "a", "v"], landscape ? ["m"] : []);
  if (query === null) {
    return reject(
      400,
      landscape
        ? "the query must name r, a and v once each, and m at most once"
        : "the query must name r, a and v once each"
    );
  }
  const rarity = query.get("r") ?? "";
  const attr = query.get("a") ?? "";
  const version = query.get("v") ?? "";
  const masterRank = query.get("m");
  if (!isCardRarity(rarity)) return reject(400, "unknown rarity");
  if (!isCardAttribute(attr)) return reject(400, "unknown attribute");
  if (masterRank !== undefined && !MASTER_RANK_PATTERN.test(masterRank)) {
    return reject(400, "unknown master rank");
  }
  if (!VERSION_PATTERN.test(version)) return reject(400, "malformed version");
  if (Number(version) !== COMPOSITION_VERSIONS[kind]) {
    return reject(404, "another composition version");
  }

  const card = {
    region,
    assetBundleName: name.assetBundleName,
    trained: name.trained,
    rarity,
    attr
  };
  let spec: PictureSpec;
  if (landscape) {
    const rank = masterRank === undefined ? null : Number(masterRank);
    spec = {
      kind,
      ...card,
      masterRank: rank !== null && isCardMasterRank(rank) ? rank : null
    };
  } else {
    spec = { kind, ...card };
  }
  if (search !== getPictureQuery(spec)) {
    return reject(400, "the query is not in its canonical form");
  }
  return { ok: true, spec };
};
