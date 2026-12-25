// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { ENTITLEMENTS_KEY } from "./ads/ads.js";
import { SUPPORT_HIDDEN_KEY } from "./support-links.js";
import { THEME_CSS_STORAGE_KEY } from "./prefs/prefs.js";
import {
  PALETTE_VERSION,
  chromeColor,
  defaultThemeChoice,
  derivePalette,
  paletteCss,
  seedOf
} from "./theme/palette.js";
import { runFirstPaint } from "./test/first-paint.js";

const now = Date.parse("2026-12-22T00:00:00Z");

const makeDocument = (): Document => {
  const result = document.implementation.createHTMLDocument();
  const themeColor = result.createElement("meta");
  themeColor.name = "theme-color";
  themeColor.content = "#000000";
  result.head.append(themeColor);
  return result;
};

const makeStorage = (values: Readonly<Record<string, string>>) => ({
  getItem: (key: string) => values[key] ?? null
});

describe("app.html first-paint bootstrap", () => {
  it("matches the dark header before hydration, including when a cached palette is obsolete", () => {
    const doc = makeDocument();
    const dark = { matchMedia: (query: string) => query === "(prefers-color-scheme: dark)" };
    const palette = derivePalette(seedOf(defaultThemeChoice));
    const meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const cached = { css: paletteCss(palette), dark: "#123456" };
    const storage = (v: number) =>
      makeStorage({
        [THEME_CSS_STORAGE_KEY]: JSON.stringify({ ...cached, v })
      });
    runFirstPaint(doc, storage(PALETTE_VERSION - 1), dark);
    expect(meta?.content).toBe(chromeColor(palette, true));
    expect(doc.head.querySelector("style#neo-theme")).toBeNull();
    runFirstPaint(doc, storage(PALETTE_VERSION), dark);
    expect(meta?.content).toBe(cached.dark);
  });

  it("applies active supporter flags and injects the saved palette before paint", () => {
    const css = paletteCss(derivePalette("#ff0000"));
    const storage = makeStorage({
      [ENTITLEMENTS_KEY]: JSON.stringify({ adFree: { until: now + 1 } }),
      [SUPPORT_HIDDEN_KEY]: String(now + 1),
      [THEME_CSS_STORAGE_KEY]: JSON.stringify({
        v: PALETTE_VERSION,
        css,
        light: "#112233",
        dark: "#445566",
        accent: "coral"
      })
    });
    const doc = makeDocument();

    runFirstPaint(doc, storage, { now });

    expect(doc.documentElement.hasAttribute("data-ad-free")).toBe(true);
    expect(doc.documentElement.hasAttribute("data-support-hidden")).toBe(true);
    expect(doc.head.querySelector("style#neo-theme")?.textContent).toBe(css);
    expect(doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content).toBe("#112233");
    expect(doc.documentElement.dataset.accent).toBe("coral");
  });

  it("expires supporter flags exactly at their saved time", () => {
    const storage = makeStorage({
      [ENTITLEMENTS_KEY]: JSON.stringify({ adFree: { until: now } }),
      [SUPPORT_HIDDEN_KEY]: String(now)
    });
    const doc = makeDocument();

    runFirstPaint(doc, storage, { now });

    expect(doc.documentElement.hasAttribute("data-ad-free")).toBe(false);
    expect(doc.documentElement.hasAttribute("data-support-hidden")).toBe(false);
  });

  it("leaves defaults for damaged stored values", () => {
    const storage = makeStorage({
      [ENTITLEMENTS_KEY]: "{",
      [SUPPORT_HIDDEN_KEY]: "soon",
      [THEME_CSS_STORAGE_KEY]: "{"
    });
    const doc = makeDocument();

    runFirstPaint(doc, storage, { now });

    expect(doc.documentElement.hasAttribute("data-ad-free")).toBe(false);
    expect(doc.documentElement.hasAttribute("data-support-hidden")).toBe(false);
    expect(doc.head.querySelector("style#neo-theme")).toBeNull();
  });

  it("does not inject a palette from an older derivation", () => {
    const storage = makeStorage({
      [THEME_CSS_STORAGE_KEY]: JSON.stringify({
        v: PALETTE_VERSION - 1,
        css: ":root:root{--bg:#ff0000;}",
        light: "#ff0000",
        dark: "#000000",
        accent: "coral"
      })
    });
    const doc = makeDocument();

    runFirstPaint(doc, storage, { now });

    expect(doc.head.querySelector("style#neo-theme")).toBeNull();
    expect(doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content).toBe("#000000");
  });
});
