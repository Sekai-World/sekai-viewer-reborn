import { parseBuffer } from "music-metadata";
import { expect, it, vi } from "vitest";
import { GET } from "./+server.js";

vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master.test",
  getInternalRemoteAssetBaseUrl: () => "https://assets.test"
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getMusicsRegionsByIdAvailability: async () => ({ data: ["jp"] }),
  getMusicsByRegionByIdDetail: async () => ({
    data: {
      music: { id: 1, title: "Test", assetbundleName: "jacket", fillerSec: 0.02 },
      vocals: ["First", "Second"].map((name, id) => ({
        id: id + 1,
        musicId: 1,
        assetbundleName: name,
        characters: [{ characterId: id + 1, name }]
      }))
    }
  })
}));

it("keeps the selected vocal's tags after trimming even when the jacket returns HTML", async () => {
  const url = new URL("https://classic.test/music/jp/1/download?format=mp3&vocalId=2&trim=1");
  const audio = new Uint8Array(417 * 5);
  for (let offset = 0; offset < audio.length; offset += 417)
    audio.set([0xff, 0xfb, 0x90, 0x64], offset);
  const response = await GET({
    params: { region: "jp", id: "1" },
    url,
    request: new Request(url),
    fetch: async (input: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null);
      return new Response(input.endsWith(".mp3") ? audio : "<html>Unavailable</html>");
    }
  } as unknown as Parameters<typeof GET>[0]);
  const bytes = new Uint8Array(await response.arrayBuffer());
  expect(response.headers.get("content-length")).toBe(String(bytes.length));
  expect(bytes.length).toBeLessThan(audio.length);
  const { common } = await parseBuffer(bytes);
  expect(common.artist).toBe("Second");
  expect(common.picture).toBeUndefined();
});
