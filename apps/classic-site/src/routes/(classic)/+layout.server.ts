import { getStoryAssetBase } from "#media-lab/lib/story/story-resolver.server.js";
import { enabled } from "#classic/server/push.js";
import packageJson from "../../../package.json";
import type { LayoutServerLoad } from "./$types";

// The same for every visitor: no cookie is read. Saved settings apply in the browser.
export const load: LayoutServerLoad = () => ({
  pushEnabled: enabled(),
  siteVersion: packageJson.version,
  // The media lab pages' asset origin; the story asset cache's allowlist follows it.
  assetBase: getStoryAssetBase()
});
