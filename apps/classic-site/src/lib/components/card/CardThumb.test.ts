import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

const publicEnv = vi.hoisted(() => ({ PUBLIC_COMPOSED_CARD_THUMBNAILS: "true" }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  get PUBLIC_COMPOSED_CARD_THUMBNAILS() {
    return publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS;
  }
}));

import CardThumb from "./CardThumb.svelte";

const card = { assetBundleName: "res001_no001", rarityType: "rarity_4", attr: "cool" };
const PICTURE = "/classic/img/card/thumbnail/jp/res001_no001";

afterEach(() => {
  cleanup();
  publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
});

const renderThumb = (props: Partial<Parameters<typeof CardThumb>[1]> = {}) =>
  render(CardThumb, { card, alt: "Card", class: "extra", ...props }).container;

describe("CardThumb", () => {
  it("draws the layers while composed pictures are off", () => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "false";
    const container = renderThumb({ level: 60 });
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg[aria-label='Card']")).not.toBeNull();
  });

  it("draws one composed picture with the level bar and master rank", () => {
    const image = renderThumb({ level: 60, masterRank: 5 }).querySelector("img");
    expect(image?.getAttribute("src")).toBe(
      `${PICTURE}_after_training.webp?r=4&a=cool&m=5&lv=60&v=3`
    );
    expect(image?.getAttribute("alt")).toBe("Card");
    expect(image?.getAttribute("loading")).toBe("lazy");
    expect(image?.classList.contains("extra")).toBe(true);
  });

  it("names neither a bar nor a diamond for no level and master rank 0", () => {
    const image = renderThumb({ masterRank: 0 }).querySelector("img");
    expect(image?.getAttribute("src")).toBe(`${PICTURE}_normal.webp?r=4&a=cool&v=3`);
  });

  it.each([
    ["a power band", { power: 300000 }],
    ["a level the picture cannot draw", { level: 61 }],
    ["a master rank the picture cannot draw", { masterRank: 6 }],
    ["a card the picture cannot name", { card: { ...card, attr: null } }]
  ])("draws the layers for %s", (_label, props) => {
    const container = renderThumb(props);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("falls back to the layers when the composed picture fails", async () => {
    const container = renderThumb();
    await fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg[aria-label='Card']")).not.toBeNull();
  });
});
