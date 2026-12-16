// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  current: { hideSpoilers: true, hideJpFirst: true, region: "tw" }
}));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: state }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({
    locale: "en",
    t: (key: string) => key,
    f: (key: string, values: Record<string, unknown>) => `${key} ${JSON.stringify(values)}`
  })
}));

const { default: CardRow } = await import("./library/CardRow.svelte");
const { default: JpFirstFold } = await import("./JpFirstFold.svelte");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const card = (releaseAt: number) => ({
  id: 1501,
  prefix: "Secret card",
  assetBundleName: "res001_no001",
  attr: "cool",
  rarity: "rarity_4",
  initialTrained: false,
  characterId: 17,
  releaseAt,
  skillKind: null,
  supportUnit: null
});

describe("spoiler placeholders", () => {
  it("shows an unreleased card as its date only", () => {
    render(CardRow, { card: card(Date.now() + 86_400_000), region: "jp" });
    expect(screen.getByText("spoilers.placeholder")).toBeTruthy();
    expect(screen.queryByText("Secret card")).toBeNull();
    expect(document.querySelector("img")).toBeNull();
    expect(document.querySelector("a")).toBeNull();
  });

  it("shows a released card in full", () => {
    render(CardRow, { card: card(Date.now() - 1000), region: "jp" });
    expect(screen.getByText("Secret card")).toBeTruthy();
    expect(screen.queryByText("spoilers.placeholder")).toBeNull();
  });
});

describe("JpFirstFold", () => {
  const children = createRawSnippet(() => ({ render: () => "<p>JP content</p>" }));

  it("folds a JP page that is not out on the chosen server, until tapped", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ at: null }), { status: 200 }))
    );
    render(JpFirstFold, { pathname: "/event/jp/228", children });
    expect(await screen.findByText("spoilers.jpFirst.title")).toBeTruthy();
    expect(screen.queryByText("JP content")).toBeNull();
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe("/api/available/tw/event/228");
    screen.getByRole("button", { name: "spoilers.jpFirst.show" }).click();
    expect(await screen.findByText("JP content")).toBeTruthy();
  });

  it("shows a JP page that is out on the chosen server", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ at: 1 }), { status: 200 }))
    );
    render(JpFirstFold, { pathname: "/event/jp/150", children });
    expect(await screen.findByText("JP content")).toBeTruthy();
  });

  it("leaves other pages alone", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(JpFirstFold, { pathname: "/event/tw/150", children });
    expect(screen.getByText("JP content")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
