// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import { openGallery } from "#lib/layers/controller.js";
import CardArt from "./CardArt.svelte";

vi.mock("#lib/layers/controller.js", () => ({ openGallery: vi.fn() }));
vi.mock("#lib/i18n/context.js", () => ({ useText: () => () => ({ t: (key: string) => key }) }));

const props = {
  title: "Card",
  trained: false,
  trainable: true,
  picture: "/img/normal",
  gallery: [
    { key: "normal", kind: "full", trained: false, sources: ["/jp/normal", "/tw/normal"] },
    { key: "trained", kind: "full", trained: true, sources: ["/jp/trained", "/tw/trained"] }
  ]
} as const;
const image = () => screen.getByAltText("card.artLabel");
afterEach(cleanup);

it("keeps the accessible name but shows a loading ring instead of alt text until each image loads", async () => {
  const { rerender } = render(CardArt, props);
  const button = screen.getByRole("button");
  const expectPending = () => {
    expect(image().classList.contains("opacity-0")).toBe(true);
    expect(button.querySelectorAll(".char-busy")).toHaveLength(1);
  };
  expectPending();
  await fireEvent.load(image());
  expect(image().classList.contains("opacity-0")).toBe(false);
  expect(button.querySelector(".char-busy")).toBeNull();
  await rerender({ trained: true, picture: "/img/trained" });
  expectPending();
  await fireEvent.error(image());
  expect(image().getAttribute("src")).toBe("/jp/trained");
  expectPending();
  await fireEvent.load(image());
  expect(button.querySelector(".char-busy")).toBeNull();
});

it("keeps zoom on original artwork through frame failure and training changes", async () => {
  const { rerender } = render(CardArt, props);
  expect(image().getAttribute("src")).toBe("/img/normal");
  await fireEvent.error(image());
  expect(image().getAttribute("src")).toBe("/jp/normal");
  await fireEvent.error(image());
  expect(image().getAttribute("src")).toBe("/tw/normal");
  await fireEvent.click(image());
  expect(vi.mocked(openGallery).mock.lastCall?.[0].items[0].sources).toEqual(["/tw/normal"]);
  await rerender({ trained: true, picture: "/img/trained" });
  expect(image().getAttribute("src")).toBe("/img/trained");
  await fireEvent.click(image());
  const viewer = vi.mocked(openGallery).mock.lastCall?.[0];
  expect(viewer?.index).toBe(1);
  expect(viewer?.items.map((item) => item.sources)).toEqual(
    props.gallery.map((item) => item.sources)
  );
});

it("starts with the original when composition is off and removes exhausted artwork", async () => {
  render(CardArt, { ...props, picture: null });
  expect(image().getAttribute("src")).toBe("/jp/normal");
  await fireEvent.error(image());
  await fireEvent.error(image());
  expect(screen.queryByRole("button")).toBeNull();
});
