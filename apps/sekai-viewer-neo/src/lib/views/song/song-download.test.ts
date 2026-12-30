// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import SongDownload from "./SongDownload.svelte";

vi.mock("#lib/i18n/context.js", () => ({ useText: () => () => ({ t: (key: string) => key }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const props = { region: "jp" as const, id: 1, vocalId: 2, full: true, hasSilence: true };

it("saves the selected WAV after receiving the response", async () => {
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(Uint8Array.of(1, 2), {
        headers: { "content-type": "audio/wav", "content-length": "2" }
      })
  );
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL() {
        return "blob:download";
      }
      static revokeObjectURL() {}
    }
  );
  const saved = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(SongDownload, props);
  await fireEvent.click(screen.getByText("song.download"));
  await fireEvent.click(screen.getByRole("radio", { name: "WAV" }));
  await fireEvent.click(screen.getByRole("button", { name: /WAV/ }));
  await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(saved.mock.contexts[0]).toMatchObject({ download: "jp-1-v1-2-long-trim.wav" });
});

it("follows the vocal and preview, and never saves an HTML login response", async () => {
  const fetch = vi.fn(
    async () => new Response("login", { headers: { "content-type": "text/html" } })
  );
  vi.stubGlobal("fetch", fetch);
  const { rerender } = render(SongDownload, props);
  await fireEvent.click(screen.getByText("song.download"));
  expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
  await fireEvent.click(screen.getByRole("button", { name: /MP3/ }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith("/music/jp/1/download/v1-2-long-trim.mp3", expect.anything());
  await fireEvent.click(screen.getByRole("radio", { name: "FLAC" }));
  expect(screen.queryByRole("switch")).toBeNull();
  await rerender({ ...props, full: false, vocalId: 3 });
  await fireEvent.click(screen.getByRole("button", { name: /FLAC/ }));
  expect(fetch).toHaveBeenLastCalledWith("/music/jp/1/download/v1-3-short.flac", expect.anything());
});

it("cancels the transfer without reporting an error", async () => {
  const fetch = vi.fn(
    (_path: string, init: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init.signal?.addEventListener("abort", () => reject(new Error("cancelled")))
      )
  );
  vi.stubGlobal("fetch", fetch);
  render(SongDownload, props);
  await fireEvent.click(screen.getByText("song.download"));
  await fireEvent.click(screen.getByRole("switch"));
  await fireEvent.click(screen.getByRole("button", { name: /MP3/ }));
  await fireEvent.click(screen.getByRole("button", { name: /song.download.cancel/ }));
  expect(fetch.mock.calls[0][0]).toBe("/music/jp/1/download/v1-2-long.mp3");
  expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
  expect(screen.queryByRole("alert")).toBeNull();
});
