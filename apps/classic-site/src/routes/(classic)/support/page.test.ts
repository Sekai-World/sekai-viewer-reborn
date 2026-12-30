import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

const providerEnv = vi.hoisted(() => ({ patreon: "", kofi: "", afdian: "" }));
vi.mock("#classic/account/account.svelte.js", () => ({ account: { enabled: true } }));

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  get PUBLIC_PATREON_URL() {
    return providerEnv.patreon;
  },
  get PUBLIC_KOFI_URL() {
    return providerEnv.kofi;
  },
  get PUBLIC_AFDIAN_URL() {
    return providerEnv.afdian;
  }
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/support"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import "#content/lib/icons/mdi.js";
import SupportPage from "./+page.svelte";

afterEach(() => {
  cleanup();
  providerEnv.patreon = "";
  providerEnv.kofi = "";
  providerEnv.afdian = "";
  vi.unstubAllGlobals();
});

const renderPage = () => render(SupportPage);

const headings = (): string[] =>
  screen
    .getAllByRole("heading")
    .map((heading) => heading.textContent?.replace(/\s+/g, " ").trim() ?? "");

const baseHeadings = [
  "Support",
  "Patreon",
  "What you get",
  "Translation",
  "Development",
  "Follow on X"
];

describe("Support page", () => {
  it("has classic's header, intro, translation and development sections, and Reborn's X link", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Support" })).toBeTruthy();
    expect(screen.getByText(/If you love Sekai Viewer/)).toBeTruthy();
    expect(headings()).toEqual(baseHeadings);
    const externalLinks = screen
      .getAllByRole("link")
      .filter((link) => /^https:\/\/(github|twitter)\.com\//.test(link.getAttribute("href") ?? ""))
      .map((link) => [
        link.getAttribute("href"),
        link.getAttribute("target"),
        link.getAttribute("rel")
      ]);
    expect(externalLinks).toEqual([
      ["https://github.com/Sekai-World/sekai-i18n-reborn", "_blank", "noopener noreferrer"],
      ["https://github.com/Sekai-World/sekai-viewer-reborn", "_blank", "noopener noreferrer"],
      ["https://twitter.com/SekaiViewer", "_blank", "noopener noreferrer"]
    ]);
  });

  it("always shows Patreon, with the home shortcut's link when none is configured", () => {
    renderPage();

    expect(screen.getByRole("link", { name: /Become a Patron!/ }).getAttribute("href")).toBe(
      "https://www.patreon.com/bePatron?u=6503151"
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows approved providers and drops unapproved ones", () => {
    providerEnv.patreon = "https://www.patreon.com/sekaiviewer";
    providerEnv.kofi = "https://example.com/not-kofi";
    renderPage();

    expect(headings()).toEqual(baseHeadings);
    const patron = screen.getByRole("link", { name: /Become a Patron!/ });
    expect(patron.getAttribute("href")).toBe("https://www.patreon.com/sekaiviewer");
    expect(patron.textContent).toContain("(Opens in a new window)");
  });

  it("lists Patreon then Ko-fi when both are approved", () => {
    providerEnv.patreon = "https://www.patreon.com/sekaiviewer";
    providerEnv.kofi = "https://ko-fi.com/sekaiviewer";
    renderPage();

    expect(headings()).toEqual([
      "Support",
      "Patreon",
      "Ko-fi",
      "What you get",
      "Translation",
      "Development",
      "Follow on X"
    ]);
    expect(screen.getByRole("link", { name: /Support on Ko-fi/ }).getAttribute("href")).toBe(
      "https://ko-fi.com/sekaiviewer"
    );
  });

  it("puts approved Afdian first in China and routes public avatars through Classic", async () => {
    providerEnv.afdian = "https://afdian.com/a/example";
    const avatar = "/api/supporters/avatars/0123456789abcdef";
    vi.stubGlobal("fetch", async (path: string) => {
      if (path === "/classic/api/visitor/country") return Response.json({ country: "CN" });
      if (path !== "/classic/api/supporters") return new Response(null, { status: 404 });
      return Response.json({
        members: [
          { name: "Top", sites: ["Patreon"], level: 4, avatar },
          { name: "Member", sites: ["Ko-fi"], level: 1, avatar: "https://example.com/image" }
        ],
        tips: [{ name: "Guest", sites: [] }]
      });
    });
    renderPage();
    await waitFor(() => expect(headings()[1]).toBe("爱发电"));
    expect(await screen.findByText("Top")).toBeTruthy();
    expect(screen.getByText("Member")).toBeTruthy();
    expect(screen.getByText("Guest")).toBeTruthy();
    expect([...document.querySelectorAll("img")].map((img) => img.getAttribute("src"))).toEqual([
      `/classic${avatar}`
    ]);
    const picture = document.querySelector("img")!;
    await fireEvent.error(picture);
    expect(picture.hidden).toBe(true);
    expect(screen.getByText("T")).toBeTruthy();
    expect(screen.getByText("Top").hidden).toBe(false);
    expect(screen.getByRole("link", { name: "My support" }).getAttribute("href")).toBe(
      "/classic/user#my-support"
    );
  });
});
