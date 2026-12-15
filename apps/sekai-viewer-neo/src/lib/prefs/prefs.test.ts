// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  ACCENT_STORAGE_KEY,
  defaultPrefs,
  MOTION_STORAGE_KEY,
  readPrefs,
  resolveDark,
  savePref,
  SPOILERS_STORAGE_KEY,
  timeZoneFor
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
    savePref("motion", "custom", "");
    savePref("customFx", { ...defaultPrefs.customFx, notes: false, page: "slide" }, "");
    savePref("speed", "fast", "");
    savePref("theme", { kind: "custom", hex: "#123456" }, "");
    savePref("accent", "amber", "");
    savePref("shortcuts", false, "");
    savePref("hideSpoilers", false, "");
    savePref("timeZone", "server", "");
    savePref("storyFontSize", "l", "");
    expect(readPrefs()).toEqual({
      themeMode: "dark",
      region: "tw",
      theme: { kind: "custom", hex: "#123456" },
      motion: "custom",
      customFx: { ...defaultPrefs.customFx, notes: false, page: "slide" },
      speed: "fast",
      accent: "amber",
      shortcuts: false,
      hideSpoilers: false,
      timeZone: "server",
      storyFontSize: "l"
    });
  });

  it("ignores values it does not know", () => {
    document.cookie = "sekai_theme_mode=sepia; Path=/";
    localStorage.setItem(MOTION_STORAGE_KEY, "fast");
    localStorage.setItem("neo_speed", "warp");
    localStorage.setItem("neo_theme", "99");
    localStorage.setItem(ACCENT_STORAGE_KEY, "teal");
    localStorage.setItem("neo_time_zone", "mars");
    localStorage.setItem("neo_story_font", "xl");
    expect(readPrefs()).toEqual(defaultPrefs);
  });

  it("forgets the accent when set back to Auto", () => {
    savePref("accent", "coral", "");
    savePref("accent", "auto", "");
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBeNull();
  });

  it("forgets the motion level when set back to the system's", () => {
    savePref("motion", "max", "");
    savePref("motion", "auto", "");
    expect(localStorage.getItem(MOTION_STORAGE_KEY)).toBeNull();
  });

  it("stores only settings that differ from the defaults", () => {
    savePref("hideSpoilers", false, "");
    expect(localStorage.getItem(SPOILERS_STORAGE_KEY)).toBe("off");
    savePref("hideSpoilers", true, "");
    savePref("timeZone", "local", "");
    savePref("storyFontSize", "m", "");
    expect(localStorage.length).toBe(0);
  });

  it("shows times in the visitor's zone or the server's", () => {
    expect(timeZoneFor({ timeZone: "local", region: "kr" })).toBeUndefined();
    expect(timeZoneFor({ timeZone: "server", region: "jp" })).toBe("Asia/Tokyo");
    expect(timeZoneFor({ timeZone: "server", region: "en" })).toBe("America/Los_Angeles");
  });

  it("resolves auto from the system", () => {
    expect(resolveDark("auto", true)).toBe(true);
    expect(resolveDark("light", true)).toBe(false);
  });
});
