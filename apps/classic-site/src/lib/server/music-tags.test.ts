import { parseBuffer, updateBuffer } from "music-metadata";
import { describe, expect, it } from "vitest";
import { writeMusicTags } from "./music-tags.js";

const song = { title: "Test", composer: "A / B", arranger: "C", lyricist: "D" };
const vocal = {
  characters: [
    { characterId: 1, unit: "", name: " One " },
    { characterId: 2, unit: "", name: null },
    { characterId: 3, unit: "", name: "Two" }
  ]
};
const png = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
  )
);
const invalid = new TextEncoder().encode("<html>Unavailable</html>");
const flac = new Uint8Array(46);
flac.set([0x66, 0x4c, 0x61, 0x43, 0x80, 0, 0, 34]);
flac.set([0xff, 0xf8, 0x12, 0x34], 42);

describe("Classic music tags", () => {
  it.each([null, invalid, png])(
    "writes ID3v2.3 credits and only recognized artwork (%#)",
    async (cover) => {
      const audio = new Uint8Array(417 * 3);
      for (let offset = 0; offset < audio.length; offset += 417)
        audio.set([0xff, 0xfb, 0x90, 0x64], offset);
      const result = await writeMusicTags(audio, song, vocal, cover, "mp3");
      expect(result[3]).toBe(3);
      expect(result.slice(-audio.length)).toEqual(audio);
      // The parser splits ID3v2.3 credits on every slash, including ones inside a name.
      const bytes = Buffer.from(result);
      const frameText = (id: string) => {
        const start = bytes.indexOf(id);
        expect(start).toBeGreaterThanOrEqual(10);
        const end = start + 10 + bytes.readUInt32BE(start + 4);
        return new TextDecoder("utf-16le").decode(bytes.subarray(start + 11, end));
      };
      expect(frameText("TPE1")).toBe("One/Two");
      expect(frameText("TCOM")).toBe("A / B/C");
      expect(frameText("TEXT")).toBe("D");
      const { common } = await parseBuffer(result);
      expect(common.title).toBe(song.title);
      expect(common.picture?.[0]?.format).toBe(cover === png ? "image/png" : undefined);
    }
  );

  it.each([invalid, png])("preserves FLAC audio and unrelated pictures (%#)", async (cover) => {
    const picture = { data: png, format: "image/png" };
    const source = await updateBuffer(flac, {
      picture: [
        { ...picture, type: "Cover (front)", description: "old" },
        { ...picture, type: "Cover (back)", description: "back" }
      ]
    });
    const result = await writeMusicTags(source, song, vocal, cover, "flac");
    expect(result.slice(-4)).toEqual(flac.slice(-4));
    const { common } = await parseBuffer(result);
    expect(common).toMatchObject({
      title: song.title,
      artists: ["One", "Two"],
      composers: [song.composer],
      arrangers: ["C"],
      lyricists: ["D"]
    });
    expect(common.picture).toMatchObject([
      cover === png ? { description: "cover", width: 1, height: 1 } : { description: "old" },
      { type: "Cover (back)", description: "back" }
    ]);
  });
});
