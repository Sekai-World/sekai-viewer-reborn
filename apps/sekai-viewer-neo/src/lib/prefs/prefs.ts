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
import { regionTimeZones } from "@platform/sekai-domain";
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

/** Times show in the visitor's own time zone, or in the chosen server's (settings › Time). */
export const timeZoneModes = ["local", "server"] as const;
export type TimeZoneMode = (typeof timeZoneModes)[number];

/** The story reader's text size (settings › Appearance). */
export const storyFontSizes = ["s", "m", "l"] as const;
export type StoryFontSize = (typeof storyFontSizes)[number];

/** The browser reminders of settings › Time and reminders (src/lib/reminders). */
export const reminderKinds = ["eventEnd", "birthday", "oshiCard", "live"] as const;
export type ReminderKind = (typeof reminderKinds)[number];
export type ReminderPrefs = Readonly<Record<ReminderKind, boolean>>;

export const MOTION_STORAGE_KEY = "neo_motion";
export const CUSTOM_FX_STORAGE_KEY = "neo_fx";
export const SPEED_STORAGE_KEY = "neo_speed";
export const ACCENT_STORAGE_KEY = "neo_accent";
export const SHORTCUTS_STORAGE_KEY = "neo_shortcuts";
export const THEME_STORAGE_KEY = "neo_theme";
export const SPOILERS_STORAGE_KEY = "neo_spoilers";
export const TIME_ZONE_STORAGE_KEY = "neo_time_zone";
export const STORY_FONT_STORAGE_KEY = "neo_story_font";
export const JP_FIRST_STORAGE_KEY = "neo_jp_first";
export const REMINDERS_STORAGE_KEY = "neo_reminders";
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
  /** Content not public yet (cards, stories, events early in the data) shows only its date. */
  hideSpoilers: boolean;
  /** On a server other than JP, JP content not out there yet folds until tapped. */
  hideJpFirst: boolean;
  timeZone: TimeZoneMode;
  storyFontSize: StoryFontSize;
  reminders: ReminderPrefs;
};

export const defaultPrefs: Readonly<Prefs> = {
  themeMode: "auto",
  theme: defaultThemeChoice,
  motion: "auto",
  customFx: levelFx.standard,
  speed: "normal",
  accent: "auto",
  shortcuts: true,
  region: "jp",
  hideSpoilers: true,
  hideJpFirst: true,
  timeZone: "local",
  storyFontSize: "m",
  reminders: { eventEnd: true, birthday: true, oshiCard: false, live: false }
};

const pick = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
  value !== null && (values as readonly string[]).includes(value) ? (value as T) : fallback;

/** The stored reminder switches; a missing or unknown one keeps its default. */
const parseReminders = (raw: string | null): ReminderPrefs => {
  let stored: unknown;
  try {
    stored = raw === null ? null : JSON.parse(raw);
  } catch {
    stored = null;
  }
  const record = typeof stored === "object" && stored !== null ? stored : {};
  return Object.fromEntries(
    reminderKinds.map((kind) => {
      const value = (record as Record<string, unknown>)[kind];
      return [kind, typeof value === "boolean" ? value : defaultPrefs.reminders[kind]];
    })
  ) as ReminderPrefs;
};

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
    ),
    hideSpoilers: readStorage(SPOILERS_STORAGE_KEY) !== "off",
    hideJpFirst: readStorage(JP_FIRST_STORAGE_KEY) !== "off",
    timeZone: pick(timeZoneModes, readStorage(TIME_ZONE_STORAGE_KEY), defaultPrefs.timeZone),
    storyFontSize: pick(
      storyFontSizes,
      readStorage(STORY_FONT_STORAGE_KEY),
      defaultPrefs.storyFontSize
    ),
    reminders: parseReminders(readStorage(REMINDERS_STORAGE_KEY))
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
    case "hideSpoilers":
      writeStorage(SPOILERS_STORAGE_KEY, value === false ? "off" : null);
      break;
    case "timeZone":
      writeStorage(TIME_ZONE_STORAGE_KEY, value === "local" ? null : (value as string));
      break;
    case "storyFontSize":
      writeStorage(STORY_FONT_STORAGE_KEY, value === "m" ? null : (value as string));
      break;
    case "hideJpFirst":
      writeStorage(JP_FIRST_STORAGE_KEY, value === false ? "off" : null);
      break;
    case "reminders":
      writeStorage(
        REMINDERS_STORAGE_KEY,
        samePref(value, defaultPrefs.reminders) ? null : JSON.stringify(value)
      );
      break;
  }
};

/** Whether two values of a setting are the same (settings that are objects compare by value). */
export const samePref = (left: unknown, right: unknown): boolean =>
  left === right || JSON.stringify(left) === JSON.stringify(right);

/**
 * How many settings differ from the defaults, as settings › Restore defaults counts them. Each
 * reminder counts on its own; the custom effects count only while the level is Custom (they do
 * nothing otherwise).
 */
export const changedPrefCount = (prefs: Prefs): number =>
  (Object.keys(defaultPrefs) as (keyof Prefs)[]).reduce((count, key) => {
    if (key === "reminders") {
      return (
        count +
        reminderKinds.filter((kind) => prefs.reminders[kind] !== defaultPrefs.reminders[kind])
          .length
      );
    }
    if (key === "customFx" && prefs.motion !== "custom") return count;
    return count + (samePref(prefs[key], defaultPrefs[key]) ? 0 : 1);
  }, 0);

/**
 * The IANA time zone times are shown in: undefined for the visitor's own (Intl's default), or the
 * chosen server's (settings › Time). Pass it as `timeZone` to `Intl.DateTimeFormat`.
 */
export const timeZoneFor = (prefs: Pick<Prefs, "timeZone" | "region">): string | undefined =>
  prefs.timeZone === "server" ? regionTimeZones[prefs.region] : undefined;

/** The reader's text size in pixels for each setting. */
export const storyFontPx: Readonly<Record<StoryFontSize, number>> = { s: 14, m: 16, l: 19 };

/** The settings that differ from the defaults, as their storage keys and values (backups). */
export const settingStorageKeys = [
  MOTION_STORAGE_KEY,
  CUSTOM_FX_STORAGE_KEY,
  SPEED_STORAGE_KEY,
  ACCENT_STORAGE_KEY,
  SHORTCUTS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  SPOILERS_STORAGE_KEY,
  TIME_ZONE_STORAGE_KEY,
  STORY_FONT_STORAGE_KEY,
  JP_FIRST_STORAGE_KEY,
  REMINDERS_STORAGE_KEY
] as const;

/** Whether the page renders dark for `mode` and the system preference. */
export const resolveDark = (mode: ThemeMode, systemDark: boolean): boolean =>
  mode === "dark" || (mode === "auto" && systemDark);
