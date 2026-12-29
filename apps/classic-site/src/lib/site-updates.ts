import { isValidSiteVersion } from "#content/lib/site-updates.js";
import changelog from "../../CHANGELOG.md?raw";
import { version } from "../../package.json";

// Changesets adds a section at release time. Keep the English release text as a
// fallback so a new version is visible before its localized notes are available.
export const siteUpdates = changelog
  .split(/^## /m)
  .slice(1)
  .flatMap((section) => {
    const [release, ...lines] = section.split(/\r?\n/);
    if (!isValidSiteVersion(release)) return [];
    const notes = lines
      .filter((line) => line.startsWith("- ") && !line.startsWith("- Updated dependencies"))
      .map((line) => line.replace(/^- (?:[a-f0-9]{7,40}: )?/, "").replaceAll("`", ""));
    const key = `classicUpdates.${release}`;
    return {
      version: release,
      titleKey: `${key}.title`,
      summaryKey: `${key}.summary`,
      notes
    };
  });

export const resolveSiteVersion = (value: unknown): string =>
  isValidSiteVersion(value) ? value : version;

export const getSiteUpdateForVersion = (value: string) =>
  siteUpdates.find((update) => update.version === value);
