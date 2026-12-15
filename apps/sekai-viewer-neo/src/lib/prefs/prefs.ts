import {
  readCookie,
  readDocumentCookie,
  SHARED_PREFERRED_REGION_COOKIE_NAME,
  SHARED_THEME_MODE_COOKIE_NAME,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";

// The visitor's settings. Theme mode and region use the cookies shared with the other sites;
// motion and the accent are this site's own and stay in localStorage. The inline script in
// src/app.html reads the same names before first paint: keep them in step.

export const themeModes = ["auto", "light", "dark"] as const;
export type ThemeMode = (typeof themeModes)[number];

export const motionModes = ["auto", "reduce", "full"] as const;
export type MotionMode = (typeof motionModes)[number];

export const accents = ["rose", "coral", "amber"] as const;
export type Accent = (typeof accents)[number];

export const regions = ["jp", "en", "tw", "kr", "cn"] as const;
export type Region = (typeof regions)[number];

export const MOTION_STORAGE_KEY = "neo_motion";
export const ACCENT_STORAGE_KEY = "neo_accent";

export type Prefs = {
  themeMode: ThemeMode;
  motion: MotionMode;
  accent: Accent;
  region: Region;
};

export const defaultPrefs: Readonly<Prefs> = {
  themeMode: "auto",
  motion: "auto",
  accent: "rose",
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

const writeStorage = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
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
    motion: pick(motionModes, readStorage(MOTION_STORAGE_KEY), defaultPrefs.motion),
    accent: pick(accents, readStorage(ACCENT_STORAGE_KEY), defaultPrefs.accent),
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
      writeSharedSettingCookie(SHARED_THEME_MODE_COOKIE_NAME, value, cookieDomain);
      break;
    case "region":
      writeSharedSettingCookie(SHARED_PREFERRED_REGION_COOKIE_NAME, value, cookieDomain);
      break;
    case "motion":
      writeStorage(MOTION_STORAGE_KEY, value);
      break;
    case "accent":
      writeStorage(ACCENT_STORAGE_KEY, value);
      break;
  }
};

/** Whether the page renders dark for `mode` and the system preference. */
export const resolveDark = (mode: ThemeMode, systemDark: boolean): boolean =>
  mode === "dark" || (mode === "auto" && systemDark);

/** Whether motion is reduced for `mode` and the system preference. */
export const resolveReducedMotion = (mode: MotionMode, systemReduce: boolean): boolean =>
  mode === "reduce" || (mode === "auto" && systemReduce);
