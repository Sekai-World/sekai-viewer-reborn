// With `trim=1` the long version's leading `fillerSec` is cut from the tagged MP3 or WAV ("Skip
// beginning silence"); FLAC is sent whole, as the page says.
import { imageDimensionsFromData } from "image-dimensions";
import { musicDownloadQuery, queryForMusicFile } from "./index.js";
import { trimTaggedAudioStart } from "./music-audio-trim.js";
export { writeMusicTags } from "./music-tags.js";

export type DownloadRequest = {
  request: Request;
  url: URL;
  params: { region: string; id: string; file?: string };
};

export type DownloadPolicy = { regions: readonly string[]; edgeCache: boolean };

export type TaggedFile = {
  bytes: Uint8Array;
  music: { fillerSec: number | null; assetBundleName: string | null };
  cover: Uint8Array | null;
  /** False if metadata or tag writing had to fall back. */
  complete: boolean;
};

function isPublicVariant(
  { request, url, params }: DownloadRequest,
  format: string,
  regions: readonly string[]
) {
  const query = url.searchParams;
  const vocalId = query.get("vocalId") ?? "";
  if (request.headers.has("authorization") || request.headers.has("range")) return false;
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
      spoiler: query.get("spoiler") === "true"
    })}`
  );
}

/** Resolve a file or legacy query without mutating the caller's URL. Invalid files return null. */
export function prepareMusicDownload(event: DownloadRequest, policy: DownloadPolicy) {
  const url = new URL(event.url);
  const { file } = event.params;
  if (file !== undefined) {
    const query = queryForMusicFile(file);
    if (!query || url.search || !url.pathname.endsWith(`/${file}`)) return null;
    url.search = query;
  }
  const format = (url.searchParams.get("format") ?? "mp3").trim().toLowerCase();
  const wantsTrim =
    url.searchParams.get("trim") === "1" &&
    url.searchParams.get("mode") !== "short" &&
    (format === "mp3" || format === "wav");
  const cacheable = isPublicVariant(
    { request: event.request, params: event.params, url },
    format,
    policy.regions
  );
  return {
    url,
    format,
    finalize({ bytes, music, cover, complete }: TaggedFile) {
      const seconds = music.fillerSec ?? 0;
      const result =
        wantsTrim && seconds > 0
          ? trimTaggedAudioStart(bytes, format, seconds)
          : { bytes, trimmed: true };
      const headers: Record<string, string> = { "cache-control": "private, no-store" };
      if (
        cacheable &&
        complete &&
        result.trimmed &&
        result.bytes.length > 0 &&
        (!music.assetBundleName || (cover && imageDimensionsFromData(cover)))
      ) {
        headers["cache-control"] = "public, max-age=3600";
        if (policy.edgeCache) headers["cloudflare-cdn-cache-control"] = "max-age=7776000";
      }
      return { bytes: result.bytes, headers };
    }
  };
}
