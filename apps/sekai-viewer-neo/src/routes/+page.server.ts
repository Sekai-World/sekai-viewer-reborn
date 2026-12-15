import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import { loadNow } from "#lib/server/loaders/now.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ fetch, url, cookies }) =>
  withApi(() => loadNow(masterApi(fetch), pageRegion(url, cookies)));
