import { SEKAI_REMOTE_ASSET_BASE_URL } from "$app/env/private";
import { PUBLIC_REMOTE_ASSET_BASE_URL } from "$app/env/public";
import { prepareMusicDownload, writeMusicTags } from "@platform/music-download/server";
import { createAssetUrls, regions, type Music, type MusicVocal } from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import { serverAssetBase } from "#lib/server/asset-base.js";
import { loadMusicDetail } from "#lib/server/loaders/musics.js";
import { isEdgeCacheEnabled } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

const mime = { mp3: "audio/mpeg", flac: "audio/flac", wav: "audio/wav" } as const;

const initTagLib = async () => (await import("taglib-wasm")).TagLib.initialize();
let tagLib: ReturnType<typeof initTagLib> | undefined;

async function tagWav(
  bytes: Uint8Array,
  music: Music,
  vocal: MusicVocal,
  cover: Uint8Array | null
) {
  tagLib ??= initTagLib().catch((cause) => {
    tagLib = undefined;
    throw cause;
  });
  const lib = await tagLib;
  return lib.edit(bytes, (file) => {
    const tag = file.tag();
    tag.setTitle(music.title);
    const artists = vocal.singers
      .map((singer) => singer.name)
      .filter(Boolean)
      .join(", ");
    if (artists) tag.setArtist(artists);
    if (music.composer) file.setProperty("COMPOSER", music.composer);
    if (music.arranger) file.setProperty("ARRANGER", music.arranger);
    if (music.lyricist) file.setProperty("LYRICIST", music.lyricist);
    if (cover)
      file.setPictures([
        { data: cover, mimeType: "image/webp", type: "FrontCover", description: music.title }
      ]);
    file.save();
  });
}

async function readAsset(fetch: typeof globalThis.fetch, url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, credentials: "omit" });
  if (response.status !== 200 || response.headers.get("content-type")?.startsWith("text/"))
    return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  return bytes.length ? bytes : null;
}

export const GET: RequestHandler = async (event) => {
  const { params, request, fetch } = event;
  const region = routeRegion(params.region);
  const id = routeId(params.id);
  const plan = prepareMusicDownload(event, { regions, edgeCache: isEdgeCacheEnabled() });
  if (!plan || String(id) !== params.id) error(404, "Not found");
  const { format, url } = plan;
  const query = url.searchParams;
  // The song view reads the standard detail, without a spoiler override.
  if (query.has("spoiler") || (format !== "mp3" && format !== "flac" && format !== "wav"))
    error(404, "Not found");
  const base = serverAssetBase(SEKAI_REMOTE_ASSET_BASE_URL, PUBLIC_REMOTE_ASSET_BASE_URL);
  if (!base) error(503, "Asset service unavailable");
  const { music, vocals, assetServer, availableRegions } = await withApi(() =>
    loadMusicDetail(masterApi(fetch), region, id)
  );
  const vocal = vocals.find((item) => String(item.id) === query.get("vocalId"));
  const assets = createAssetUrls(base);
  const short = query.get("mode") === "short";
  const source = (short ? assets.musicPreview : assets.musicLong)(
    vocal?.assetBundleName,
    assetServer
  );
  if (!vocal || !source || music.id !== id) error(404, "Not found");
  const jacket = assets.musicJacket(music.assetBundleName, assetServer);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(90_000)]);
  const [audio, cover] = await Promise.all([
    readAsset(fetch, source.replace(/\.mp3$/, `.${format}`), signal).catch(() => null),
    jacket
      ? readAsset(fetch, jacket, AbortSignal.any([signal, AbortSignal.timeout(10_000)])).catch(
          () => null
        )
      : null
  ]);
  if (!audio || signal.aborted) error(502, "Audio unavailable");
  const tagged = await (
    format === "wav"
      ? tagWav(audio, music, vocal, cover)
      : writeMusicTags(audio, music, { characters: vocal.singers }, cover, format)
  ).catch(() => null);
  const { bytes, headers } = plan.finalize({
    bytes: tagged ?? audio,
    music,
    cover,
    complete: tagged !== null && !!availableRegions?.length
  });
  return new Response(Uint8Array.from(bytes), {
    headers: {
      ...headers,
      "content-type": mime[format],
      "x-content-type-options": "nosniff",
      "content-length": String(bytes.length),
      "content-disposition": `attachment; filename="${region}-${id}-${params.file}"`
    }
  });
};
