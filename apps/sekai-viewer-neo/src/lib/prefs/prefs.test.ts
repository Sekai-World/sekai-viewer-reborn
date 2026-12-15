// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  ACCENT_STORAGE_KEY,
  defaultPrefs,
  MOTION_STORAGE_KEY,
  readPrefs,
  resolveDark,
  resolveReducedMotion,
  savePref
} from "./prefs.js";

const clearCookies = (): void => {
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; Path=/; Max-Age=0`;
  }
};

afterEach(() => {
  clearCookies();
  localStorage.clear();
});

describe("prefs", () => {
  it("falls back to the defaults", () => {
    expect(readPrefs()).toEqual(defaultPrefs);
  });

  it("round-trips every setting", () => {
    savePref("themeMode", "dark", "");
    savePref("region", "tw", "");
    savePref("motion", "reduce", "");
    savePref("accent", "amber", "");
    expect(readPrefs()).toEqual({
      themeMode: "dark",
      region: "tw",
      motion: "reduce",
      accent: "amber"
    });
  });

  it("ignores values it does not know", () => {
    document.cookie = "sekai_theme_mode=sepia; Path=/";
    localStorage.setItem(MOTION_STORAGE_KEY, "fast");
    localStorage.setItem(ACCENT_STORAGE_KEY, "teal");
    expect(readPrefs()).toEqual(defaultPrefs);
  });

  it("resolves auto from the system", () => {
    expect(resolveDark("auto", true)).toBe(true);
    expect(resolveDark("light", true)).toBe(false);
    expect(resolveReducedMotion("auto", true)).toBe(true);
    expect(resolveReducedMotion("full", true)).toBe(false);
    expect(resolveReducedMotion("reduce", false)).toBe(true);
  });
});
