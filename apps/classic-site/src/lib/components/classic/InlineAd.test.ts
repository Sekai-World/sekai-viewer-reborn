import { cleanup, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import { afterEach, expect, it, vi } from "vitest";
import InlineAd from "./InlineAd.svelte";

const allowed = new SvelteSet<string>();
vi.mock("#classic/account/account.svelte.js", () => ({
  account: {
    get enabled() {
      return allowed.has("account");
    },
    get adsAllowed() {
      return allowed.has("ads");
    }
  }
}));
vi.mock("#classic/i18n/text.svelte.js", () => ({
  getClassicText: () => ({ t: (key: string) => key })
}));
const config = vi.hoisted(() => ({
  PUBLIC_ADSENSE_CLIENT: " ca-pub-1234567890123456 ",
  PUBLIC_ADSENSE_SLOT_HOME: " 4567890123 ",
  PUBLIC_ADSENSE_SLOT_DETAIL: "7890123456"
}));
vi.mock("$app/env/public", () => config);

const script = () => document.querySelector<HTMLScriptElement>('script[src*="adsbygoogle.js"]');

afterEach(() => {
  cleanup();
  allowed.clear();
  script()?.remove();
  vi.unstubAllGlobals();
});

it.each([
  ["PUBLIC_ADSENSE_CLIENT", " "],
  ["PUBLIC_ADSENSE_CLIENT", "ca-pub-123456789"],
  ["PUBLIC_ADSENSE_CLIENT", "ca-pub-123456789012345678901"],
  ["PUBLIC_ADSENSE_CLIENT", "ca-pub-1234567890<script>"],
  ["PUBLIC_ADSENSE_SLOT_HOME", " "],
  ["PUBLIC_ADSENSE_SLOT_HOME", "12345"],
  ["PUBLIC_ADSENSE_SLOT_HOME", "1234567890123"],
  ["PUBLIC_ADSENSE_SLOT_HOME", "123456x"]
] as const)("leaves no space or script for invalid %s: %s", (key, value) => {
  const saved = config[key];
  try {
    config[key] = value;
    allowed.add("ads");
    render(InlineAd, { placement: "home", pageKey: "jp" });
    expect(document.querySelector("aside")).toBeNull();
    expect(script()).toBeNull();
  } finally {
    config[key] = saved;
  }
});

it("waits for permission and proximity, then ignores stale requests and collapses empty units", async () => {
  const push = vi.fn();
  vi.stubGlobal("adsbygoogle", { push });
  let intersect: (visible: boolean) => void = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(
        callback: (entries: { isIntersecting: boolean }[]) => void,
        options: IntersectionObserverInit
      ) {
        expect(options.rootMargin).toBe("200px");
        intersect = (isIntersecting) => callback([{ isIntersecting }]);
      }
      observe = vi.fn();
      disconnect = vi.fn();
    }
  );

  const { rerender } = render(InlineAd, { placement: "home", pageKey: "jp" });
  expect(screen.queryByRole("complementary")).toBeNull();
  allowed.add("ads");
  await tick();
  expect(document.querySelector("ins")?.dataset.adSlot).toBe("4567890123");
  expect(screen.queryByRole("link", { name: "removeAds" })).toBeNull();
  allowed.add("account");
  await tick();
  expect(screen.getByRole("link", { name: "removeAds" }).getAttribute("href")).toBe(
    "/classic/support"
  );
  intersect(false);
  expect(script()).toBeNull();
  intersect(true);
  const loader = script();
  expect(loader?.src).toContain("client=ca-pub-1234567890123456");
  allowed.clear();
  await tick();
  loader?.dispatchEvent(new Event("load"));
  await tick();
  expect(push).not.toHaveBeenCalled();
  expect(document.querySelector("ins")).toBeNull();

  allowed.add("ads");
  await tick();
  const stale = intersect;
  await rerender({ placement: "detail", pageKey: "jp:1" });
  stale(true);
  intersect(true);
  intersect(true);
  await tick();
  expect(script()).toBe(loader);
  expect(push).toHaveBeenCalledTimes(1);
  const unit = document.querySelector("ins");
  expect(unit?.dataset.adSlot).toBe("7890123456");
  unit?.setAttribute("data-ad-status", "unfilled");
  await tick();
  expect(screen.queryByRole("complementary")).toBeNull();

  await rerender({ placement: "detail", pageKey: "jp:2" });
  expect(screen.getByRole("complementary", { name: "advertisement" })).toBeTruthy();
  push.mockImplementationOnce(() => {
    throw new Error("Blocked");
  });
  intersect(true);
  await tick();
  expect(push).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("complementary")).toBeNull();
});
