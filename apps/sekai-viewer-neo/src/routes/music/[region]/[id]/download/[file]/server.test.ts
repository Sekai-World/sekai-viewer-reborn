import { expect, it, vi } from "vitest";
import { GET } from "./+server.js";

vi.mock("$app/env/private", () => ({
  PAGE_CACHE: "true",
  SEKAI_MASTER_API_BASE_URL: "https://master.test",
  SEKAI_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));
vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://public.test" }));

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);
const mp3 = new Uint8Array(417 * 5);
for (let offset = 0; offset < mp3.length; offset += 417) mp3.set([255, 251, 144, 100], offset);
const flac = new Uint8Array(46);
flac.set([0x66, 0x4c, 0x61, 0x43, 0x80, 0, 0, 34]);
flac.set([0xff, 0xf8, 0x12, 0x34], 42);
const wav = Buffer.alloc(16044);
wav.write("RIFF");
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(16000, 40);

const ask = async (file: string, missing = "") => {
  const url = new URL(`https://neo.test/music/en/1/download/${file}`);
  const fetch = vi.fn(async (path: string) => {
    if (path.endsWith("/detail"))
      return Response.json({
        music: {
          id: 1,
          title: "Example",
          fillerSec: 0.02,
          assetbundleName: "jacket",
          composer: "Composer"
        },
        vocals: [
          { id: 1, assetbundleName: "first" },
          { id: 2, assetbundleName: "second", characters: [{ characterId: 1, name: "Singer" }] }
        ]
      });
    if (path.endsWith("/availability"))
      return Response.json({ regions: missing === "regions" ? [] : ["jp", "en"] });
    if (path.endsWith(".webp"))
      return missing === "cover" ? new Response(null, { status: 404 }) : new Response(png);
    if (missing === "audio") return new Response("error", { status: 404 });
    return new Response(path.endsWith(".flac") ? flac : path.endsWith(".wav") ? wav : mp3);
  });
  const response = await GET({
    request: new Request(url),
    url,
    params: { region: "en", id: "1", file: url.pathname.split("/").at(-1) },
    fetch
  } as never);
  return { response, paths: fetch.mock.calls.map(([path]) => path) };
};

it.each([
  ["long-trim.mp3", "long/second/second.mp3", "audio/mpeg"],
  ["short.flac", "short/second/second_short.flac", "audio/flac"],
  ["long-trim.wav", "long/second/second.wav", "audio/wav"]
])("returns a tagged %s file for the selected vocal", async (variant, path, mime) => {
  const file = `v1-2-${variant}`;
  const { response, paths } = await ask(file);
  expect(paths).toContain(`https://assets.test/sekai-jp-assets/music/${path}`);
  expect(response.status).toBe(200);
  expect(Object.fromEntries(response.headers)).toMatchObject({
    "content-type": mime,
    "content-disposition": `attachment; filename="en-1-${file}"`,
    "cache-control": "public, max-age=3600",
    "cloudflare-cdn-cache-control": "max-age=7776000"
  });
  const body = Buffer.from(await response.arrayBuffer());
  expect(body.length).toBe(Number(response.headers.get("content-length")));
  // ID3 frames can begin at odd byte offsets, so search for raw UTF-16 bytes.
  expect(body.includes("Singer") || body.includes(Buffer.from("Singer", "utf16le"))).toBe(true);
  if (mime === "audio/mpeg") expect(body.length).toBeLessThan(mp3.length);
});

it.each(["cover", "regions"])("keeps files with missing %s private", async (missing) => {
  const { response } = await ask("v1-2-long.mp3", missing);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
});

it.each([
  "v1-3-long.mp3",
  "v1-2-long.mp3?format=wav",
  "v1-2-short-trim.mp3",
  "v1-2-long-spoiler.mp3",
  "abc.mp3"
])("rejects %s", async (file) => {
  await expect(ask(file)).rejects.toMatchObject({ status: 404 });
});

it("does not return an error page as audio", async () => {
  await expect(ask("v1-2-long.mp3", "audio")).rejects.toMatchObject({ status: 502 });
});
