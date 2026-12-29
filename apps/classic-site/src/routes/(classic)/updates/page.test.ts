import { cleanup, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getSiteUpdateForVersion, siteUpdates } from "#classic/site-updates.js";
import { version } from "../../../../package.json";
import { getEnglishMessages } from "#classic/i18n/runtime.js";
import SiteVersionNotice from "#classic/components/site/SiteVersionNotice.svelte";
import { SEEN_SITE_VERSION_STORAGE_KEY } from "#content/lib/onboarding.js";

const overrides = vi.hoisted(() => ({ messages: {} as Record<string, string> }));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const messages = runtime.getEnglishMessages("/updates");
  const t = (key: string, fallback?: string): string =>
    overrides.messages[key] ?? messages[key] ?? fallback ?? key;
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import UpdatesPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  localStorage.removeItem(SEEN_SITE_VERSION_STORAGE_KEY);
  overrides.messages = {};
});

const renderPage = (siteVersion: string) =>
  render(UpdatesPage, { data: { siteVersion } as unknown as PageData });

const currentBadgeVersions = (): string[] =>
  screen
    .getAllByRole("article")
    .filter((article) => within(article).queryByText("Current") !== null)
    .map((article) => article.querySelector("p")?.textContent?.replace("Version", "").trim() ?? "");

describe("Update log page", () => {
  it("shows the matching Classic summary in the upgrade notice", async () => {
    localStorage.setItem(SEEN_SITE_VERSION_STORAGE_KEY, "0.4.1");
    render(SiteVersionNotice, { siteVersion: "0.4.2" });
    const notice = await screen.findByRole("alert");
    expect(notice.textContent).toContain("0.4.2");
    expect(notice.textContent).toContain("MP3, FLAC and WAV");
  });

  it("does not mark an unrelated release when a version is missing", () => {
    renderPage("99.99.99");
    expect(screen.getByText("Current version 99.99.99")).toBeTruthy();
    expect(currentBadgeVersions()).toEqual([]);
  });

  it("lists every release newest-first in one ordered list of cards", () => {
    renderPage(version);
    expect(siteUpdates[0]?.version).toBe(version);
    expect(currentBadgeVersions()).toEqual([version]);
    expect(getSiteUpdateForVersion("99.99.99")).toBeUndefined();
    expect(screen.getByText("Music downloads restored")).toBeTruthy();
    const messages = getEnglishMessages("/updates");

    const timeline = screen.getByRole("list", { name: "Update log" });
    expect(timeline.tagName).toBe("OL");
    const entries = Array.from(timeline.children);
    expect(entries).toHaveLength(siteUpdates.length);

    siteUpdates.forEach((update, index) => {
      const article = within(entries[index] as HTMLElement).getByRole("article");
      expect(article.classList.contains("cv-card")).toBe(true);
      expect(within(article).getByRole("heading", { level: 2 }).textContent).toContain(
        messages[update.titleKey] ?? messages["classicUpdates.title"]
      );
      expect(article.textContent).toContain(
        messages[update.summaryKey] ?? update.notes[0] ?? messages["classicUpdates.maintenance"]
      );
    });
  });

  it("has one h1 followed by an h2 per release", () => {
    const { container } = renderPage(version);

    const headings = Array.from(container.querySelectorAll("h1, h2, h3, h4, h5, h6"));
    expect(headings.map((heading) => heading.tagName)).toEqual([
      "H1",
      ...siteUpdates.map(() => "H2")
    ]);
    expect(headings[0]!.textContent?.trim()).toBe("Update log");
  });

  it("shows the running version under the title and marks only its notes as current", () => {
    const olderVersion = siteUpdates[1]!.version;
    renderPage(olderVersion);

    expect(screen.getByText(`Current version ${olderVersion}`)).toBeTruthy();
    expect(currentBadgeVersions()).toEqual([olderVersion]);
  });

  it("falls back to the newest entry when the running version is malformed", () => {
    renderPage("not-a-version");

    expect(screen.getByText(`Current version ${version}`)).toBeTruthy();
    expect(currentBadgeVersions()).toEqual([version]);
  });

  it("still shows the version when a translation drops the placeholder", () => {
    overrides.messages = { "updates.currentVersion": "Running version" };
    renderPage(version);

    expect(screen.getByText(`Running version ${version}`)).toBeTruthy();
  });
});
