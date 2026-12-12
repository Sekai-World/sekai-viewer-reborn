import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
import { DEFAULT_REGION, SIDEBAR_COLLAPSED_COOKIE_NAME } from "#lib/i18n/region.js";
import packageJson from "../../package.json";

const UI_LOCALE_COOKIE_NAME = "sekai_ui_locale";
const PREFERRED_REGION_COOKIE_NAME = "sekai_preferred_region";

const { loadI18nMessageBundle } = vi.hoisted(() => ({ loadI18nMessageBundle: vi.fn() }));

vi.mock("#lib/i18n/runtime.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#lib/i18n/runtime.js")>()),
  loadI18nMessageBundle
}));

const { fetchGlobalNotices } = vi.hoisted(() => ({
  fetchGlobalNotices: vi.fn()
}));

vi.mock("#lib/server/notifications.js", () => ({
  fetchGlobalNotices
}));

import { load } from "../routes/+layout.server";

const createLoadEvent = (cookies: Record<string, string> = {}) =>
  ({
    cookies: { get: vi.fn((name: string) => cookies[name]) },
    fetch: vi.fn(),
    request: new Request("https://viewer.test/", {
      headers: { "accept-language": "ko-KR,ko;q=0.9" }
    }),
    url: new URL("https://viewer.test/cards/jp")
  }) as unknown as Parameters<typeof load>[0];

describe("content-site layout server load", () => {
  beforeEach(() => {
    fetchGlobalNotices.mockResolvedValue([]);
  });

  it("renders the same UI text for every visitor: no locale, no dictionary", async () => {
    const event = createLoadEvent({ [UI_LOCALE_COOKIE_NAME]: "ja-JP" });

    await expect(load(event)).resolves.toEqual({
      preferredRegion: DEFAULT_REGION,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      globalNotices: [],
      siteVersion: packageJson.version
    });
    expect(loadI18nMessageBundle).not.toHaveBeenCalled();
    expect(event.cookies.get).not.toHaveBeenCalledWith(UI_LOCALE_COOKIE_NAME);
  });

  it("reads the saved collapsed sidebar rail from its cookie", async () => {
    await expect(
      load(createLoadEvent({ [SIDEBAR_COLLAPSED_COOKIE_NAME]: "1" }))
    ).resolves.toMatchObject({ sidebarCollapsed: true });
    expect(SIDEBAR_COLLAPSED_COOKIE_NAME).toBe("content_site_sidebar_collapsed");
  });

  it("reads the shared date and time format cookies", async () => {
    await expect(
      load(createLoadEvent({ sekai_time_format: "24", sekai_date_format: "ymd" }))
    ).resolves.toMatchObject({
      dateTimeFormat: { timeFormat: "24", dateFormat: "ymd" }
    });
  });

  it("returns the normalized preferred region from its cookie", async () => {
    await expect(
      load(createLoadEvent({ [PREFERRED_REGION_COOKIE_NAME]: "kr" }))
    ).resolves.toMatchObject({ preferredRegion: "kr" });
  });

  it("includes global notices fetched from the notifications feed", async () => {
    const notices = [
      { id: "maintenance", version: 1, severity: "info" as const, title: "Watch", message: "Here" }
    ];
    fetchGlobalNotices.mockResolvedValueOnce(notices);

    const event = createLoadEvent();
    await expect(load(event)).resolves.toMatchObject({ globalNotices: notices });
    expect(fetchGlobalNotices).toHaveBeenCalledWith(event.fetch);
  });
});

afterEach(() => {
  vi.clearAllMocks();
});
