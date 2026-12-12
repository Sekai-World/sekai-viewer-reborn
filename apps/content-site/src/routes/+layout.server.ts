import type { LayoutServerLoad } from "./$types";
import {
  DEFAULT_REGION,
  readRequestPreferredRegion,
  SIDEBAR_COLLAPSED_COOKIE_NAME
} from "#lib/i18n/region.js";
import { readDateTimeFormatPreferences } from "@platform/ui-shell/date-time-format";
import { readSidebarCollapsedCookie } from "@platform/ui-shell/sidebar-rail";
import { fetchGlobalNotices } from "#lib/server/notifications.js";
import packageJson from "../../package.json";

// UI text is not rendered from here: `+layout.ts` supplies the locale and the dictionary.
export const load: LayoutServerLoad = async ({ cookies, fetch }) => ({
  preferredRegion: readRequestPreferredRegion(cookies) ?? DEFAULT_REGION,
  sidebarCollapsed: readSidebarCollapsedCookie(cookies, SIDEBAR_COLLAPSED_COOKIE_NAME),
  dateTimeFormat: readDateTimeFormatPreferences((name) => cookies.get(name)),
  globalNotices: await fetchGlobalNotices(fetch),
  siteVersion: packageJson.version
});
