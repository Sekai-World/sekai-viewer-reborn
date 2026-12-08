import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlaceholderImage from "./placeholder-image.svelte";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const getImage = (container: HTMLElement): HTMLImageElement => container.querySelector("img")!;

const mockImageState = (complete: boolean, naturalWidth: number): void => {
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(complete);
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(naturalWidth);
};

describe("PlaceholderImage", () => {
  it("draws the skeleton on the image until it loads, then fades it in", async () => {
    const { container } = render(PlaceholderImage, {
      src: "/icon.png",
      alt: "",
      class: "size-10"
    });
    await tick();

    const image = getImage(container);
    expect(image.classList.contains("skeleton")).toBe(true);
    expect(image.classList.contains("size-10")).toBe(true);

    await fireEvent.load(image);

    expect(image.classList.contains("skeleton")).toBe(false);
    expect(image.classList.contains("placeholder-image-fade-in")).toBe(true);
  });

  it("draws the skeleton on the parent frame when asked", async () => {
    const frame = document.createElement("span");
    document.body.append(frame);
    const { container } = render(PlaceholderImage, {
      target: frame,
      props: { src: "/avatar.png", alt: "", placeholder: "parent" }
    });
    await tick();

    const image = getImage(container);
    expect(frame.classList.contains("skeleton")).toBe(true);
    expect(image.classList.contains("skeleton")).toBe(false);

    await fireEvent.load(image);

    expect(frame.classList.contains("skeleton")).toBe(false);
    frame.remove();
  });

  it("drops the placeholder and keeps the caller's handler when the image fails", async () => {
    const onerror = vi.fn();
    const { container } = render(PlaceholderImage, { src: "/missing.png", alt: "", onerror });
    await tick();

    await fireEvent.error(getImage(container));

    expect(onerror).toHaveBeenCalledOnce();
    expect(getImage(container).classList.contains("skeleton")).toBe(false);
  });

  it("calls the caller's load handler", async () => {
    const onload = vi.fn();
    const { container } = render(PlaceholderImage, { src: "/icon.png", alt: "", onload });
    await tick();

    await fireEvent.load(getImage(container));

    expect(onload).toHaveBeenCalledOnce();
  });

  it("shows an image that already loaded before mount at once, without placeholder or fade", async () => {
    mockImageState(true, 64);
    const { container } = render(PlaceholderImage, { src: "/cached.png", alt: "" });
    await tick();

    const image = getImage(container);
    expect(image.classList.contains("skeleton")).toBe(false);

    await fireEvent.load(image);
    expect(image.classList.contains("placeholder-image-fade-in")).toBe(false);
  });

  it("shows no placeholder for an image that failed before mount", async () => {
    mockImageState(true, 0);
    const { container } = render(PlaceholderImage, { src: "/broken.png", alt: "" });
    await tick();

    expect(getImage(container).classList.contains("skeleton")).toBe(false);
  });

  it("shows the placeholder again for a new source", async () => {
    const { container, rerender } = render(PlaceholderImage, { src: "/first.png", alt: "" });
    await tick();
    await fireEvent.load(getImage(container));
    expect(getImage(container).classList.contains("skeleton")).toBe(false);

    await rerender({ src: "/second.png", alt: "" });
    await tick();

    expect(getImage(container).classList.contains("skeleton")).toBe(true);
  });
});
