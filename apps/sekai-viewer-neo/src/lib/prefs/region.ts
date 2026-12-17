import { refreshAll } from "$app/navigation";
import { trackLoad } from "#lib/loading.svelte.js";
import type { Region } from "./prefs.js";
import { prefs } from "./prefs.svelte.js";

/**
 * Switches the visitor's server and reloads the page's data for it. `refreshAll` keeps the open
 * layers (unlike `invalidateAll`, it leaves `page.state` alone).
 */
export const setRegion = (region: Region): void => {
  if (prefs.current.region === region) return;
  prefs.set("region", region);
  void trackLoad(refreshAll);
};

/** Settings › Spoilers: lists include unreleased content or leave it out, so the data reloads. */
export const setShowUnreleased = (show: boolean): void => {
  if (prefs.current.showUnreleased === show) return;
  prefs.set("showUnreleased", show);
  void trackLoad(refreshAll);
};
