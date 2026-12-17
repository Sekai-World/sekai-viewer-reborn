import { loadSupporters, supportersEnabled } from "#lib/server/patreon.js";
import type { PageServerLoad } from "./$types";

// The supporters stream in after the page: Patreon never holds it up.
export const load: PageServerLoad = () => ({
  supportersEnabled: supportersEnabled(),
  supporters: loadSupporters()
});
