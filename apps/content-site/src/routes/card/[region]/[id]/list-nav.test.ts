import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CardDetail } from "#lib/domain/card-detail.js";
import {
  armDetailListNav,
  writeDetailListContext,
  type DetailListContext
} from "#lib/detail-list-nav.js";
import { navigationHarness } from "#lib/test/navigation-harness.js";
import cardMessages from "../../../../../../../packages/i18n-source/content-site/card.json";
import commonMessages from "../../../../../../../packages/i18n-source/content-site/common.json";

const kit = vi.hoisted(() => ({
  url: new URL("http://localhost/card/jp/1501"),
  goto: vi.fn(async () => {})
}));
vi.mock("$app/navigation", async () => {
  const harness = await import("#lib/test/navigation-harness.js");
  return {
    goto: kit.goto,
    beforeNavigate: harness.beforeNavigate,
    afterNavigate: harness.afterNavigate
  };
});
vi.mock("$app/state", async () => {
  const harness = await import("#lib/test/navigation-harness.js");
  return {
    navigating: harness.navigating,
    page: {
      get url() {
        return kit.url;
      },
      data: {},
      state: {},
      shallow: null
    }
  };
});
vi.mock("$app/env/public", () => ({
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  PUBLIC_SEKAI_I18N_BASE_URL: "",
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: "",
  PUBLIC_TOOLS_SITE_BASE_URL: ""
}));

import CardPage from "./+page.svelte";
import type { PageData } from "./$types";

const card: CardDetail = {
  id: "1501",
  title: "Holding the Heat",
  assetBundleName: "res012_no058",
  attr: "cool",
  rarityType: "rarity_4",
  maxLevel: 50,
  trainingMaxLevel: 60,
  maxSkillLevel: 4,
  character: { id: 12, firstName: "Aoyagi", givenName: "Toya", unit: "street" },
  supportUnit: "none",
  cardSupplyType: "term_limited",
  cardSupplyAssetBundleName: null,
  initialSpecialTrainingStatus: null,
  releaseAt: Date.UTC(2026, 10, 30, 2),
  archivePublishedAt: null,
  seq: null,
  flavorText: null,
  gachaPhrase: null,
  skill: null
};

const pageData = {
  cardId: "1501",
  region: "jp",
  regionLabel: "JP",
  trained: true,
  seo: null,
  cardUnavailableInCurrentRegionMessage: "Card unavailable in this region.",
  failedToLoadCardDataMessage: "Failed to load card.",
  availableRegions: Promise.resolve(["jp"]),
  cardPayload: Promise.resolve({ card, debugCardJson: null, error: null }),
  params: Promise.resolve({
    parameters: [],
    specialTrainingBonus: { performance: 0, technique: 0, stamina: 0, total: 0 }
  }),
  episodes: Promise.resolve([]),
  relatedEvents: Promise.resolve([]),
  gachas: Promise.resolve([]),
  unitProfiles: Promise.resolve({}),
  i18nMessages: { ...commonMessages, ...cardMessages },
  uiLocale: "en",
  preferredRegion: "jp",
  globalNotices: [],
  siteVersion: "test",
  sidebarCollapsed: false
} as unknown as PageData;

const context: DetailListContext = {
  kind: "card",
  listKey: "/cards/jp?attr=cool",
  listHref: "/cards/jp?attr=cool&view=agenda",
  dataHref: "/cards/jp/data?page=1&attr=cool",
  page: 1,
  hasNext: false,
  spoiler: false,
  ongoingFirst: false,
  detailPrefix: "/card/jp/",
  entries: [
    { id: "1500", title: "Before" },
    { id: "1501", title: "Holding the Heat" },
    { id: "1502", title: "After" }
  ],
  currentPath: "/card/jp/1501"
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigationHarness.reset();
  sessionStorage.clear();
  armDetailListNav("", "");
  kit.goto.mockClear();
});

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
});

describe("card detail previous/next", () => {
  it("carries the list view to the neighbour, but not the trained art", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    kit.url = new URL("http://localhost/card/jp/1501?view=agenda&trained=true");
    writeDetailListContext(context);
    armDetailListNav("/cards/jp", "/card/jp/1501");
    navigationHarness.begin("link", "/card/jp/1501", "/cards/jp");
    render(CardPage, { data: pageData });
    await tick();
    navigationHarness.finish();
    await screen.findByRole("tablist", { name: card.title });

    // Both headers (loading and loaded) show the buttons; the loaded one remains.
    expect(screen.getAllByRole("button", { name: "Next in list: After" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Cards" }).getAttribute("href")).toBe(
      "/cards/jp?attr=cool&view=agenda"
    );

    await fireEvent.click(screen.getByRole("button", { name: "Next in list: After" }));
    expect(kit.goto).toHaveBeenCalledWith("/card/jp/1502?view=agenda", {
      replace: true,
      reset: false
    });
  });

  it("gives focus back to the button when the step's loading header replaces it", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    kit.url = new URL("http://localhost/card/jp/1501");
    writeDetailListContext(context);
    armDetailListNav("/cards/jp", "/card/jp/1501");
    navigationHarness.begin("link", "/card/jp/1501", "/cards/jp");
    const { rerender } = render(CardPage, { data: pageData });
    await tick();
    navigationHarness.finish();
    await screen.findByRole("tablist", { name: card.title });

    const next = screen.getByRole("button", { name: "Next in list: After" });
    next.focus();
    await fireEvent.click(next);

    // The neighbour's data is still loading, so its header is a new one.
    kit.url = new URL("http://localhost/card/jp/1502");
    navigationHarness.begin("goto", "/card/jp/1502", "/card/jp/1501");
    await rerender({ data: { ...pageData, cardId: "1502", cardPayload: new Promise(() => {}) } });
    navigationHarness.finish();
    await tick();

    const moved = screen.getByRole("button", { name: /^Next in list$/ });
    expect(moved).not.toBe(next);
    expect(document.activeElement).toBe(moved);
    // At the end of the list, so it is unavailable but still focused.
    expect(moved.getAttribute("aria-disabled")).toBe("true");
  });

  describe("taking focus back after a step", () => {
    /** Opens card 1501 from the list, focuses Next, and steps to card 1502. */
    const step = async () => {
      vi.stubGlobal("IntersectionObserver", undefined);
      kit.url = new URL("http://localhost/card/jp/1501");
      writeDetailListContext(context);
      armDetailListNav("/cards/jp", "/card/jp/1501");
      navigationHarness.begin("link", "/card/jp/1501", "/cards/jp");
      const view = render(CardPage, { data: pageData });
      await tick();
      navigationHarness.finish();
      await screen.findByRole("tablist", { name: card.title });
      const next = screen.getByRole("button", { name: "Next in list: After" });
      next.focus();
      await fireEvent.click(next);
      return view;
    };
    /** Shows card 1502 still loading, after the navigation `type` from 1501 to `to`. */
    const arrive = async (view: Awaited<ReturnType<typeof step>>, type: string, to: string) => {
      kit.url = new URL(`http://localhost${to}`);
      navigationHarness.begin(type, to, "/card/jp/1501");
      navigationHarness.finish();
      await view.rerender({
        data: { ...pageData, cardId: "1502", cardPayload: new Promise(() => {}) }
      });
      await tick();
    };

    it("does so without scrolling, for the step's own navigation", async () => {
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      const view = await step();
      await arrive(view, "goto", "/card/jp/1502");

      expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Next in list$/ }));
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
      focus.mockRestore();
    });

    it("not after another navigation", async () => {
      const view = await step();
      await arrive(view, "link", "/card/jp/1502");

      expect(document.activeElement).toBe(document.body);
    });

    it("not after the user pressed a key or the pointer", async () => {
      for (const event of ["keydown", "pointerdown"] as const) {
        const view = await step();
        window.dispatchEvent(new Event(event));
        await tick();
        await arrive(view, "goto", "/card/jp/1502");

        expect(document.activeElement).toBe(document.body);
        cleanup();
        navigationHarness.reset();
        kit.goto.mockClear();
      }
    });
  });
});
