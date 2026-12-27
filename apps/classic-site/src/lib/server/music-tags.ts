import type { MusicDetail, MusicVocal } from "#content/lib/domain/music-detail.js";
import { imageDimensionsFromData } from "image-dimensions";
import { parseBuffer, updateBuffer } from "music-metadata";

function frontCover(data: Uint8Array | null) {
  if (!data) return undefined;
  const image = imageDimensionsFromData(data);
  if (!image) return undefined;
  return {
    data,
    type: "Cover (front)",
    description: "cover",
    format: `image/${image.type}`,
    width: image.width,
    height: image.height
  };
}

export async function writeMusicTags(
  audio: Uint8Array,
  music: Pick<MusicDetail, "title" | "composer" | "arranger" | "lyricist">,
  vocal: Pick<MusicVocal, "characters">,
  jacket: Uint8Array | null,
  format: string
) {
  const artists = (vocal.characters ?? [])
    .map(({ name }) => name?.trim())
    .filter((name): name is string => !!name);
  const cover = frontCover(jacket);
  const tags = { title: music.title, lyricists: music.lyricist || null };
  if (format === "mp3") {
    // ID3v2.3 uses slashes as separators; preserve slashes within individual credits.
    return updateBuffer(
      audio,
      {
        ...tags,
        artist: artists.join("/") || null,
        composers: [music.composer, music.arranger].filter(Boolean).join("/") || null,
        picture: cover && [cover]
      },
      { id3Version: 3, replaceId3: true }
    );
  }

  const existing = cover ? ((await parseBuffer(audio)).common.picture ?? []) : [];
  return updateBuffer(audio, {
    ...tags,
    artist: artists.join(", ") || null,
    artists: artists.length ? artists : null,
    composers: music.composer || null,
    arrangers: music.arranger || null,
    picture: cover && [cover, ...existing.filter(({ type }) => type !== "Cover (front)")]
  });
}
