import { expect, it, vi } from "vitest";
import {
  musicDownloadFile,
  musicDownloadQuery,
  queryForMusicFile,
  readMusicDownload
} from "./index.js";
import { prepareMusicDownload } from "./server.js";

it.each(["mp3", "flac", "wav"])("encodes every %s variant in the filename", (format) => {
  for (const mode of ["long", "short"] as const) {
    for (const spoiler of [true, false]) {
      const options = { format, mode, spoiler, vocalId: "17", trim: true };
      const file = musicDownloadFile(options);
      expect(file.endsWith(`.${format}`)).toBe(true);
      expect(queryForMusicFile(file)).toBe(musicDownloadQuery(options));
    }
  }
});

it("keeps the existing file and query contracts", () => {
  const query = { format: "mp3", vocalId: "17", mode: "long" as const, trim: true, spoiler: false };
  expect(musicDownloadFile({ ...query, spoiler: true })).toBe("v1-17-long-trim-spoiler.mp3");
  expect(musicDownloadQuery({ ...query, spoiler: true })).toBe(
    "v=1&format=mp3&vocalId=17&mode=long&trim=1&spoiler=true"
  );
  expect(musicDownloadQuery(query)).toBe("v=1&format=mp3&vocalId=17&mode=long&trim=1");
  expect(musicDownloadQuery({ ...query, mode: "short" })).toBe(
    "v=1&format=mp3&vocalId=17&mode=short"
  );
  expect(musicDownloadQuery({ ...query, format: "flac" })).toBe(
    "v=1&format=flac&vocalId=17&mode=long"
  );
});

it.each(["invalid.mp3", "v1-2-short-trim.wav", "v3-2-long.mp3"])("rejects %s", (file) => {
  expect(queryForMusicFile(file)).toBeNull();
});

it("prepares a file on another host without changing the public URL", () => {
  const params = { region: "jp", id: "1", file: "v1-2-long-trim.mp3" };
  const url = new URL(`https://example.test/files/${params.file}`);
  const request = new Request(url);
  const policy = { regions: ["jp"], edgeCache: true };
  const plan = prepareMusicDownload({ request, url, params }, policy);
  expect(url.search).toBe("");
  expect(plan?.url.searchParams.get("vocalId")).toBe("2");
  const input = {
    bytes: Uint8Array.of(1),
    music: { fillerSec: 0, assetBundleName: null },
    cover: null,
    complete: true
  };
  expect(plan?.finalize(input).headers).toEqual({
    "cache-control": "public, max-age=3600",
    "cloudflare-cdn-cache-control": "max-age=7776000"
  });
  for (const degraded of [
    { complete: false },
    { music: { fillerSec: 2, assetBundleName: null } },
    { music: { fillerSec: 0, assetBundleName: "cover" } }
  ]) {
    expect(plan?.finalize({ ...input, ...degraded }).headers).toEqual({
      "cache-control": "private, no-store"
    });
  }
  url.search = "?format=wav";
  expect(prepareMusicDownload({ request, url, params }, policy)).toBeNull();
});

it("reports transfer progress only for known sizes", async () => {
  const progress = vi.fn();
  const bytes = Uint8Array.of(1, 2);
  const unknown = await readMusicDownload(new Response(bytes), progress);
  expect(unknown.size).toBe(2);
  expect(progress).not.toHaveBeenCalled();
  const blob = await readMusicDownload(
    new Response(bytes, { headers: { "content-length": "2" } }),
    progress
  );
  expect(blob.size).toBe(2);
  expect(progress).toHaveBeenCalledWith(100);
});
