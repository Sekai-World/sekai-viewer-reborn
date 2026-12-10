import { isThemeMode, isThemeName, type ThemeMode, type ThemeName } from "./theme-controls.types";

// Global settings shared by every site in the same browser. The names are identical on all sites
// so a cookie scoped to the parent domain (`PUBLIC_SHARED_COOKIE_DOMAIN`) carries each setting
// from one site to the next. Per-page preferences such as filters stay per site.
export const SHARED_UI_LOCALE_COOKIE_NAME = "sekai_ui_locale";
export const SHARED_THEME_NAME_COOKIE_NAME = "sekai_theme_name";
export const SHARED_THEME_MODE_COOKIE_NAME = "sekai_theme_mode";
export const SHARED_PREFERRED_REGION_COOKIE_NAME = "sekai_preferred_region";
export const SHARED_SETTING_COOKIE_MAX_AGE_SECONDS = 31_536_000;

const hostnameLabel = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const cookieDomainPattern = new RegExp(`^${hostnameLabel}(?:\\.${hostnameLabel})+$`);

/**
 * Returns the shared cookie domain as a bare lower-case hostname with at least two labels
 * (`sekai.best`), or `null` for an unset or invalid value. Only hostname characters reach a
 * cookie string, so a malformed value can never add cookie attributes.
 */
export const normalizeSharedCookieDomain = (value: string | null | undefined): string | null => {
  const domain = value?.trim().toLowerCase().replace(/^\./, "") ?? "";
  return domain.length <= 253 && cookieDomainPattern.test(domain) ? domain : null;
};

/**
 * `defineEnvVars` schema for `PUBLIC_SHARED_COOKIE_DOMAIN`: unset or blank stays `""` (host-only
 * cookies); a set value must be a hostname such as `example.com`, so a typo fails at startup.
 */
export const envCookieDomain = (input: string | undefined): string => {
  if (input === undefined || input.trim().length === 0) return input ?? "";
  if (normalizeSharedCookieDomain(input) === null) {
    throw new Error("Value must be a hostname such as example.com.");
  }
  return input;
};

export type SharedSettingCookieOptions = {
  /** Parent domain to share the cookie with; unset or invalid keeps a host-only cookie. */
  readonly domain?: string | null;
  /** Adds `Secure`; set it on https pages only, so plain-http local development keeps working. */
  readonly secure?: boolean;
};

/** Builds the site-wide, one-year, SameSite=Lax cookie string for one shared setting. */
export const buildSharedSettingCookie = (
  name: string,
  value: string,
  { domain, secure = false }: SharedSettingCookieOptions = {}
): string => {
  const sharedDomain = normalizeSharedCookieDomain(domain);
  return [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${SHARED_SETTING_COOKIE_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
    ...(sharedDomain ? [`Domain=${sharedDomain}`] : []),
    ...(secure ? ["Secure"] : [])
  ].join("; ");
};

/** Reads one cookie from a `document.cookie` string; `null` when absent or not decodable. */
export const readCookie = (cookieString: string, name: string): string | null => {
  const prefix = `${name}=`;
  const cookie = cookieString
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (cookie === undefined) return null;

  try {
    return decodeURIComponent(cookie.slice(prefix.length));
  } catch {
    return null;
  }
};

export type SharedSettingResolution<T> = {
  readonly value: T | null;
  /** True when only this site's legacy value was usable, so it should be copied to the shared cookie. */
  readonly migrate: boolean;
};

/**
 * Picks a setting: a valid shared value wins, then this site's valid legacy value (marked for
 * migration), then `null` so the caller applies its existing fallback.
 */
export const resolveSharedSetting = <T>(
  sharedValue: string | null | undefined,
  legacyValue: string | null | undefined,
  parse: (value: string) => T | null
): SharedSettingResolution<T> => {
  const shared = sharedValue == null ? null : parse(sharedValue);
  if (shared !== null) return { value: shared, migrate: false };

  const legacy = legacyValue == null ? null : parse(legacyValue);
  return { value: legacy, migrate: legacy !== null };
};

/** Writes a shared setting cookie from the browser; `Secure` follows the page protocol. */
export const writeSharedSettingCookie = (
  name: string,
  value: string,
  domain: string | null | undefined
): void => {
  document.cookie = buildSharedSettingCookie(name, value, {
    domain,
    secure: location.protocol === "https:"
  });
};

/**
 * Reads a shared setting in the browser and, when only the legacy value is usable, copies it to
 * the shared cookie once so existing visitors keep their setting on every site. Legacy values are
 * left in place on purpose: an older release that only knows them still works after a rollback.
 */
export const migrateSharedSettingCookie = <T extends string>(
  name: string,
  legacyValue: string | null | undefined,
  parse: (value: string) => T | null,
  domain: string | null | undefined
): T | null => {
  const { value, migrate } = resolveSharedSetting(
    readCookie(document.cookie, name),
    legacyValue,
    parse
  );
  if (value !== null && migrate) writeSharedSettingCookie(name, value, domain);
  return value;
};

const readLegacyStorage = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    // Storage can be unavailable in privacy-restricted browsing contexts.
    return null;
  }
};

const parseThemeName = (value: string): ThemeName | null => (isThemeName(value) ? value : null);
const parseThemeMode = (value: string): ThemeMode | null => (isThemeMode(value) ? value : null);

export type LegacyThemeStorageKeys = {
  readonly name: string;
  readonly mode: string;
};

/**
 * Reads the shared theme in the browser, falling back to the site's legacy `localStorage` keys
 * (migrated to the shared cookies once), then to the default theme in auto mode.
 */
export const loadSharedTheme = (
  legacyKeys: LegacyThemeStorageKeys,
  domain: string | null | undefined
): { name: ThemeName; mode: ThemeMode } => ({
  name:
    migrateSharedSettingCookie(
      SHARED_THEME_NAME_COOKIE_NAME,
      readLegacyStorage(legacyKeys.name),
      parseThemeName,
      domain
    ) ?? "default",
  mode:
    migrateSharedSettingCookie(
      SHARED_THEME_MODE_COOKIE_NAME,
      readLegacyStorage(legacyKeys.mode),
      parseThemeMode,
      domain
    ) ?? "auto"
});

/** Saves the theme to the shared cookies; the legacy `localStorage` keys are no longer written. */
export const saveSharedTheme = (
  name: ThemeName,
  mode: ThemeMode,
  domain: string | null | undefined
): void => {
  writeSharedSettingCookie(SHARED_THEME_NAME_COOKIE_NAME, name, domain);
  writeSharedSettingCookie(SHARED_THEME_MODE_COOKIE_NAME, mode, domain);
};
