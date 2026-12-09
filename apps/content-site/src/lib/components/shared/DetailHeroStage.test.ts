import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet, tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import DetailHeroStage from "./DetailHeroStage.svelte";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const children = createRawSnippet(() => ({ render: () => "<h1 id='stage-title'>Title</h1>" }));
const art = { backdrop: "https://assets.example.test/bg.webp" };

const renderStage = (props: Record<string, unknown> = {}) =>
  render(DetailHeroStage, { titleId: "stage-title", testId: "stage", children, ...props });

describe("DetailHeroStage", () => {
  it("is a plain stage card without art", () => {
    renderStage({ contentClass: "custom-layout" });

    const stage = screen.getByTestId("stage");
    expect(stage.getAttribute("aria-labelledby")).toBe("stage-title");
    expect(screen.queryByTestId("detail-hero-backdrop")).toBeNull();
    expect(screen.getByRole("heading").parentElement?.className).toBe("custom-layout");
  });

  it("makes the backdrop a labelled button when it has an action", async () => {
    const onclick = vi.fn();
    renderStage({ art, backdropAction: { label: "Open art", onclick } });

    const backdrop = screen.getByRole("button", { name: "Open art" });
    expect(backdrop.getAttribute("data-testid")).toBe("detail-hero-backdrop");
    await fireEvent.click(backdrop);
    expect(onclick).toHaveBeenCalledTimes(1);
  });

  it("drops the art and reports it once the backdrop has finally failed", async () => {
    vi.useFakeTimers();
    const gallery = { label: "Gallery", onclick: vi.fn() };
    renderStage({ art, gallery, contentClass: "fallback-layout" });

    for (const delay of [0, 400, 1100]) {
      await vi.advanceTimersByTimeAsync(delay);
      await fireEvent.error(screen.getByTestId("detail-hero-backdrop").querySelector("img")!);
    }
    await tick();

    expect(screen.queryByTestId("detail-hero-backdrop")).toBeNull();
    expect(screen.getByRole("heading").parentElement?.className).toBe("fallback-layout");
    // The gallery stays reachable below the text.
    expect(screen.getByRole("button", { name: "Gallery" })).toBeTruthy();
  });

  it("treats art that is already complete on mount as loaded", () => {
    const complete = vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    const width = vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(2048);
    try {
      renderStage({ art: { ...art, logo: "https://assets.example.test/logo.webp" } });

      const backdrop = screen.getByTestId("detail-hero-backdrop");
      expect(backdrop.querySelector(".skeleton")).toBeNull();
      expect(backdrop.querySelector("img")?.classList).toContain("opacity-100");
      expect(screen.getByTestId("detail-hero-logo").classList).not.toContain("skeleton");
    } finally {
      complete.mockRestore();
      width.mockRestore();
    }
  });
});
