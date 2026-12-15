import {
  readCookie,
  readDocumentCookie,
  SHARED_PREFERRED_REGION_COOKIE_NAME,
  SHARED_THEME_MODE_COOKIE_NAME,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";
import {
  parseCustomFx,
  parseStoredLevel,
  levelFx,
  speeds,
  type MotionFx,
  type Speed,
  type StoredMotionLevel
} from "#lib/motion/fx.js";
import {
  defaultThemeChoice,
  type Accent,
  parseThemeChoice,
  serializeThemeChoice,
  type ThemeChoice
} from "#lib/theme/palette.js";

// The visitor's settings. Theme mode and region use the cookies shared with the other sites;
// the theme color, motion and the accent are this site's own and stay in localStorage. The inline script in
// src/app.html reads the same names before first paint: keep them in step.

export const themeModes = ["auto", "light", "dark"] as const;
export type ThemeMode = (typeof themeModes)[number];

export const accents = ["rose", "coral", "amber"] as const satisfies readonly Accent[];
/** "auto" picks the accent farthest from the theme color (`autoAccent`). */
export const accentChoices = ["auto", ...accents] as const;
export type AccentChoice = (typeof accentChoices)[number];

export const regions = ["jp", "en", "tw", "kr", "cn"] as const;
export type Region = (typeof regions)[number];

export const MOTION_STORAGE_KEY = "neo_motion";
export const CUSTOM_FX_STORAGE_KEY = "neo_fx";
export const SPEED_STORAGE_KEY = "neo_speed";
export const ACCENT_STORAGE_KEY = "neo_accent";
export const SHORTCUTS_STORAGE_KEY = "neo_shortcuts";
export const THEME_STORAGE_KEY = "neo_theme";
/** The derived palette as CSS, so the head script can apply it before first paint. */
export const THEME_CSS_STORAGE_KEY = "neo_theme_css";

export type Prefs = {
  themeMode: ThemeMode;
  theme: ThemeChoice;
  motion: StoredMotionLevel;
  customFx: MotionFx;
  speed: Speed;
  accent: AccentChoice;
  /** Single-key shortcuts (settings › Keyboard); Ctrl K / ⌘K and Esc work either way. */
  shortcuts: boolean;
  region: Region;
};

export const defaultPrefs: Readonly<Prefs> = {
  themeMode: "auto",
  theme: defaultThemeChoice,
  motion: "auto",
  customFx: levelFx.standard,
  speed: "normal",
  accent: "auto",
  shortcuts: true,
  region: "jp"
};

const pick = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
  value !== null && (values as readonly string[]).includes(value) ? (value as T) : fallback;

const readStorage = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const writeStorage = (key: string, value: string | null): void => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in privacy-restricted contexts; the setting then lasts the visit.
  }
};

/** The saved settings in the browser, each falling back to its default. */
export const readPrefs = (): Prefs => {
  const cookie = readDocumentCookie();
  return {
    themeMode: pick(
      themeModes,
      readCookie(cookie, SHARED_THEME_MODE_COOKIE_NAME),
      defaultPrefs.themeMode
    ),
    theme: parseThemeChoice(readStorage(THEME_STORAGE_KEY)),
    motion: parseStoredLevel(readStorage(MOTION_STORAGE_KEY)),
    customFx: parseCustomFx(readStorage(CUSTOM_FX_STORAGE_KEY)),
    speed: pick(speeds, readStorage(SPEED_STORAGE_KEY), defaultPrefs.speed),
    accent: pick(accentChoices, readStorage(ACCENT_STORAGE_KEY), defaultPrefs.accent),
    shortcuts: readStorage(SHORTCUTS_STORAGE_KEY) !== "off",
    region: pick(
      regions,
      readCookie(cookie, SHARED_PREFERRED_REGION_COOKIE_NAME),
      defaultPrefs.region
    )
  };
};

export const savePref = <K extends keyof Prefs>(
  key: K,
  value: Prefs[K],
  cookieDomain: string
): void => {
  switch (key) {
    case "themeMode":
      writeSharedSettingCookie(SHARED_THEME_MODE_COOKIE_NAME, value as string, cookieDomain);
      break;
    case "region":
      writeSharedSettingCookie(SHARED_PREFERRED_REGION_COOKIE_NAME, value as string, cookieDomain);
      break;
    case "theme":
      writeStorage(THEME_STORAGE_KEY, serializeThemeChoice(value as ThemeChoice));
      break;
    case "motion":
      writeStorage(MOTION_STORAGE_KEY, value === "auto" ? null : (value as string));
      break;
    case "customFx":
      writeStorage(CUSTOM_FX_STORAGE_KEY, JSON.stringify(value));
      break;
    case "speed":
      writeStorage(SPEED_STORAGE_KEY, value as string);
      break;
    case "shortcuts":
      writeStorage(SHORTCUTS_STORAGE_KEY, value === false ? "off" : null);
      break;
    case "accent":
      writeStorage(ACCENT_STORAGE_KEY, value === "auto" ? null : (value as string));
      break;
  }
};

/** Whether the page renders dark for `mode` and the system preference. */
export const resolveDark = (mode: ThemeMode, systemDark: boolean): boolean =>
  mode === "dark" || (mode === "auto" && systemDark);
