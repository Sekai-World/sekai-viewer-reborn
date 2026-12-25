// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import TransitionProgress from "./TransitionProgress.svelte";

const prefs = vi.hoisted(() => ({
  level: "standard",
  desktopStandard: false,
  reducedMotion: false,
  scale: 1,
  fx: { page: "fade" }
}));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs }));
const { default: LayerLoading } = await import("#lib/layers/LayerLoading.svelte");

const bar = () => document.querySelector<HTMLElement>("[data-transition-bar]");

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("uses the delayed line inside a phone layer without taking the page snapshot name", async () => {
  vi.useFakeTimers();
  prefs.level = "standard";
  prefs.reducedMotion = false;
  prefs.fx.page = "fade";
  const { rerender } = render(LayerLoading, { loading: true, label: "Card" });
  await vi.advanceTimersByTimeAsync(179);
  expect(bar()).toBeNull();
  await vi.advanceTimersByTimeAsync(1);
  expect(bar()?.dataset.transitionBar).toBe("running");
  expect(bar()?.hasAttribute("data-page-bar")).toBe(false);
  await rerender({ loading: false });
  expect(bar()?.dataset.transitionBar).toBe("finishing");
});

it.each([
  ["custom", "wipe", ".wipe-layer"],
  ["custom", "fade", ".nav-progress"],
  ["off", "none", ".nav-progress"]
])("preserves %s / %s on phones", async (level, page, selector) => {
  vi.useFakeTimers();
  prefs.level = level;
  prefs.reducedMotion = level === "off";
  prefs.fx.page = page;
  const { container } = render(LayerLoading, { loading: true, label: "Card" });
  await vi.advanceTimersByTimeAsync(500);
  expect(container.querySelector(selector)).not.toBeNull();
  expect(bar()).toBeNull();
});

it("cancels the speed-scaled delay for a fast request", async () => {
  vi.useFakeTimers();
  const { rerender } = render(TransitionProgress, { loading: true, scale: 4 / 3 });
  await vi.advanceTimersByTimeAsync(239);
  expect(bar()).toBeNull();
  await rerender({ loading: false });
  await vi.runAllTimersAsync();
  expect(bar()).toBeNull();
});

it("fills and fades before a new load can start another line", async () => {
  vi.useFakeTimers();
  const { rerender } = render(TransitionProgress, { loading: true, scale: 1 });
  await vi.advanceTimersByTimeAsync(180);
  const first = bar();
  expect(first?.dataset.transitionBar).toBe("running");
  expect(first?.hasAttribute("data-page-bar")).toBe(true);
  await rerender({ loading: false });
  expect(first?.dataset.transitionBar).toBe("finishing");
  await rerender({ loading: true });
  await vi.advanceTimersByTimeAsync(200);
  expect(bar()).toBe(first);
  expect(first?.dataset.transitionBar).toBe("finishing");
  first?.dispatchEvent(Object.assign(new Event("animationend"), { animationName: "fade-out" }));
  await tick();
  expect(bar()).toBeNull();
  await vi.advanceTimersByTimeAsync(180);
  expect(bar()?.dataset.transitionBar).toBe("running");
  expect(bar()).not.toBe(first);
});
