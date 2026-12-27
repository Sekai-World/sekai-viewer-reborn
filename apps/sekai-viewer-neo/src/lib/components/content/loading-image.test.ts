// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import KeyArt from "./KeyArt.svelte";
import LoadingImage from "./LoadingImage.svelte";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("reveals a cached image even if the load event preceded hydration", async () => {
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(940);
  const onload = vi.fn();
  const { container } = render(LoadingImage, {
    src: "/card",
    alt: "Art",
    class: "size-full",
    onload
  });
  const img = screen.getByRole("img", { name: "Art" });
  expect(img.classList.contains("opacity-0")).toBe(false);
  expect(container.querySelector(".char-busy")).toBeNull();
  await fireEvent.load(img);
  expect(onload).toHaveBeenCalledOnce();
});

it("shows one placeholder across banner layers and retries, then clears it on failure", async () => {
  const { container } = render(KeyArt, {
    art: ["/first", "/second"],
    logo: "/logo",
    name: "Event"
  });
  const rings = () => container.querySelectorAll(".char-busy");
  const logo = screen.getByRole("img", { name: "Event" });
  expect(logo.classList.contains("opacity-0")).toBe(true);
  expect(rings()).toHaveLength(1);
  await fireEvent.error(screen.getByAltText(""));
  expect(screen.getByAltText("").getAttribute("src")).toBe("/second");
  expect(rings()).toHaveLength(1);
  await fireEvent.load(screen.getByAltText(""));
  expect(rings()).toHaveLength(1);
  await fireEvent.error(logo);
  expect(rings()).toHaveLength(0);
  expect(logo.isConnected).toBe(false);
});
