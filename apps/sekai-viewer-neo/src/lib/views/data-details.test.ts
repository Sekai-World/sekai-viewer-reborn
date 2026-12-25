// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import DataDetails from "./DataDetails.svelte";

vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({
    t: (key: string) => key,
    f: (key: string, { field }: { field: string }) => `${key} ${field}`
  })
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function detail(value = "expert", key = "jp:music:7") {
  return {
    key,
    fields: [
      { name: "id", value: 7 },
      { name: "musicDifficulty", value }
    ],
    json: vi.fn(() => JSON.stringify({ id: 7, musicDifficulty: value }, null, 2))
  };
}

const button = (name: string) => screen.getByRole("button", { name: `content.data.${name}` });
const press = (name: string) => fireEvent.click(button(name));

it("discloses fields locally and only serializes JSON when requested", async () => {
  const model = detail("<b>expert</b>");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const push = vi.spyOn(history, "pushState");
  const replace = vi.spyOn(history, "replaceState");
  const { container } = render(DataDetails, { model });
  expect(button("title").getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("musicDifficulty")).toBeNull();
  expect(model.json).not.toHaveBeenCalled();
  await press("title");
  expect(screen.getByText("<b>expert</b>")).toBeTruthy();
  expect(model.json).not.toHaveBeenCalled();
  await press("json");
  expect(model.json).toHaveBeenCalledTimes(1);
  expect(screen.getByText("content.data.note")).toBeTruthy();
  expect(container.querySelector("b")).toBeNull();
  await press("json");
  expect(container.querySelector("pre")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
});

it("reports failed writes, retries numeric fields and copies the full displayed JSON", async () => {
  const writeText = vi.fn().mockRejectedValueOnce(new Error("denied")).mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const model = detail();
  const { container } = render(DataDetails, { model });
  await press("title");
  await press("copy id");
  expect(await screen.findByText("share.copyFailed")).toBeTruthy();
  await press("copy id");
  expect(writeText).toHaveBeenLastCalledWith("7");
  expect(await screen.findByText("share.copied")).toBeTruthy();
  expect(screen.queryByText("share.copyFailed")).toBeNull();
  expect(model.json).not.toHaveBeenCalled();
  await press("json");
  await press("copy JSON");
  expect(writeText).toHaveBeenLastCalledWith(container.querySelector("pre")?.textContent);
  expect(model.json).toHaveBeenCalledTimes(1);
});

it("keeps selections live, drops stale writes and resets both disclosures on entity change", async () => {
  const pending = Promise.withResolvers<void>();
  const writeText = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const { container, rerender } = render(DataDetails, { model: detail() });
  await press("title");
  await press("json");
  await press("copy musicDifficulty");
  await rerender({ model: detail("master") });
  pending.resolve();
  await tick();
  expect(screen.queryByText("share.copied")).toBeNull();
  expect(screen.getByText("master")).toBeTruthy();
  expect(container.querySelector("pre")?.textContent).toContain('"musicDifficulty": "master"');
  await press("copy musicDifficulty");
  expect(writeText).toHaveBeenLastCalledWith("master");
  expect(await screen.findByText("share.copied")).toBeTruthy();
  const next = detail("master", "tw:music:7");
  await rerender({ model: next });
  expect(button("title").getAttribute("aria-expanded")).toBe("false");
  await press("title");
  expect(button("json").getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("share.copied")).toBeNull();
  expect(next.json).not.toHaveBeenCalled();
});
