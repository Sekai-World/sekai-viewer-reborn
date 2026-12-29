import { afterEach, describe, expect, it, vi } from "vitest";
import { musicDownloadFile, queryForMusicFile } from "./music-download.js";
import {
  AudioDownload,
  audioDownloadStageText,
  fileNameFromDisposition,
  musicDownloadQuery
} from "./audio-download.svelte.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const labels = {
  preparing: "Preparing",
  fetchingAudio: "Audio",
  fetchingCover: "Cover",
  writingMetadata: "Tags",
  finalizing: "Finalizing",
  ready: "Ready",
  failed: "Failed",
  cancelled: "Cancelled"
};

describe("audioDownloadStageText", () => {
  it("names the known stages and passes others through", () => {
    expect(audioDownloadStageText("fetching-audio", labels)).toBe("Audio");
    expect(audioDownloadStageText("writing-metadata", labels)).toBe("Tags");
    expect(audioDownloadStageText("other", labels)).toBe("other");
  });
});

describe("fileNameFromDisposition", () => {
  it("prefers the encoded name", () => {
    expect(
      fileNameFromDisposition(
        "attachment; filename=\"a.mp3\"; filename*=UTF-8''%E6%9B%B2.mp3",
        "x.mp3"
      )
    ).toBe("曲.mp3");
  });

  it("reads the plain name or falls back", () => {
    expect(fileNameFromDisposition('attachment; filename="a.mp3"', "x.mp3")).toBe("a.mp3");
    expect(fileNameFromDisposition(null, "x.mp3")).toBe("x.mp3");
  });
});

describe("musicDownloadQuery", () => {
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
  it("asks for the spoiler vocal set when the page shows spoilers", () => {
    const query = { format: "mp3", vocalId: "17", mode: "long" as const, trim: true };
    expect(musicDownloadQuery({ ...query, spoiler: true })).toBe(
      "v=1&format=mp3&vocalId=17&mode=long&trim=1&spoiler=true"
    );
    expect(musicDownloadQuery({ ...query, spoiler: false })).toBe(
      "v=1&format=mp3&vocalId=17&mode=long&trim=1"
    );
    expect(musicDownloadQuery({ ...query, mode: "short", spoiler: false })).toBe(
      "v=1&format=mp3&vocalId=17&mode=short"
    );
    expect(musicDownloadQuery({ ...query, format: "flac", spoiler: false })).toBe(
      "v=1&format=flac&vocalId=17&mode=long"
    );
  });
});

describe("AudioDownload", () => {
  const stubStream = () => {
    const sources: { url: string; closed: boolean }[] = [];
    vi.stubGlobal(
      "EventSource",
      class {
        onmessage: unknown = null;
        onerror: unknown = null;
        readonly entry: { url: string; closed: boolean };
        constructor(url: string) {
          this.entry = { url, closed: false };
          sources.push(this.entry);
        }
        close() {
          this.entry.closed = true;
        }
      }
    );
    return sources;
  };

  it("reuses the URL without SSE and reports bytes even on a cache hit", async () => {
    const sources = stubStream();
    const href = "/music/jp/1/download/v1-2-long.mp3";
    const download = new AudioDownload();
    const stream = new TransformStream<Uint8Array, Uint8Array>();
    const writer = stream.writable.getWriter();
    const fetchFile = vi.fn(
      async () => new Response(stream.readable, { headers: { "content-length": "4" } })
    );
    vi.stubGlobal("fetch", fetchFile);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.stubGlobal(
      "URL",
      class extends URL {
        static createObjectURL() {
          return "blob:test";
        }
        static revokeObjectURL() {}
      }
    );
    const pending = download.run(href, null, "song.mp3");
    await writer.write(Uint8Array.of(1, 2));
    await vi.waitFor(() => expect(download.progress).toBe(50));
    await writer.write(Uint8Array.of(3, 4));
    await writer.close();
    await expect(pending).resolves.toBe(true);
    expect(fetchFile).toHaveBeenCalledWith(href, expect.anything());
    expect(sources).toHaveLength(0);
  });

  it("aborts the request and closes the progress stream when disposed", async () => {
    const sources = stubStream();
    let signal: AbortSignal | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            signal = init?.signal ?? undefined;
            signal?.addEventListener("abort", () => reject(signal?.reason));
          })
      )
    );
    const download = new AudioDownload();
    const result = download.run("/download", "/progress", "a.mp3");
    expect(download.active).toBe(true);

    download.dispose();

    expect(signal?.aborted).toBe(true);
    expect(sources).toEqual([expect.objectContaining({ closed: true })]);
    expect(download.active).toBe(false);
    // Leaving the page is not a failure the visitor is told about.
    await expect(result).resolves.toBe(true);
  });

  it("downloads without progress when the progress stream cannot be created", async () => {
    vi.stubGlobal(
      "EventSource",
      class {
        constructor() {
          throw new DOMException("blocked", "SecurityError");
        }
      }
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 500 }))
    );
    const download = new AudioDownload();

    await expect(download.run("/download", "/progress", "a.mp3")).resolves.toBe(false);
    expect(download.active).toBe(false);
  });
});
