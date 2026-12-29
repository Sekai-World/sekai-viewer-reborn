// With `trim=1` the long version's leading `fillerSec` is cut from the tagged MP3 or WAV ("Skip
// beginning silence"); FLAC is sent whole, as the page says.
import { imageDimensionsFromData } from "image-dimensions";
import { _downloadMusic } from "#content/routes/music/[region]/[id]/download/+server.js";
import { writeMusicTags } from "#classic/server/music-tags.js";
import { supportedRegions } from "#content/lib/domain/regions.js";
import {
  CDN_CACHE_CONTROL_HEADER,
  NO_STORE_CONTROL,
  isPageCacheEnabled
} from "#content/lib/server/page-cache.js";
import { musicDownloadQuery } from "#classic/music-download.js";
import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
import { trimTaggedAudioStart } from "#classic/music-audio-trim.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

function isPublicVariant({ request, url, params }: Parameters<RequestHandler>[0], format: string) {
  const query = url.searchParams;
  const vocalId = query.get("vocalId") ?? "";
  if (request.headers.has("authorization") || request.headers.has("range")) return false;
  const regions: readonly string[] = supportedRegions;
  if (!regions.includes(params.region)) return false;
  if (!/^[1-9]\d*$/.test(params.id) || !/^[1-9]\d*$/.test(vocalId)) return false;
  // Only the canonical URL can opt in. Legacy task IDs, duplicate keys and unknown
  // parameters must never turn a per-request response into a shared entry.
  return (
    url.search ===
    `?${musicDownloadQuery({
      format,
      vocalId,
      mode: query.get("mode") === "short" ? "short" : "long",
      trim: query.get("trim") === "1",
      spoiler: readSpoilerQuery(query)
    })}`
  );
}

export const GET: RequestHandler = async (event) => {
  const { url } = event;
  const format = (url.searchParams.get("format") ?? "mp3").trim().toLowerCase();
  const wantsTrim =
    url.searchParams.get("trim") === "1" &&
    url.searchParams.get("mode") !== "short" &&
    (format === "mp3" || format === "wav");
  const cacheable = isPublicVariant(event, format);
  return _downloadMusic(
    toRebornEvent(event),
    format === "wav" ? undefined : writeMusicTags,
    ({ bytes, music, cover, complete }) => {
      const seconds = music.fillerSec ?? 0;
      const result =
        wantsTrim && seconds > 0
          ? trimTaggedAudioStart(bytes, format, seconds)
          : { bytes, trimmed: true };
      const headers: Record<string, string> = { "cache-control": NO_STORE_CONTROL };
      if (
        cacheable &&
        complete &&
        result.trimmed &&
        result.bytes.length > 0 &&
        (!music.assetBundleName || (cover && imageDimensionsFromData(cover)))
      ) {
        headers["cache-control"] = "public, max-age=3600";
        if (isPageCacheEnabled()) headers[CDN_CACHE_CONTROL_HEADER] = "max-age=7776000";
      }
      return { bytes: result.bytes, headers };
    }
  );
};
