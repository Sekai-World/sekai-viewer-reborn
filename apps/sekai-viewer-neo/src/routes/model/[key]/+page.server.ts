import { loadModel } from "#lib/server/loaders/models.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch, url, cookies }) =>
  withApi(() => loadModel(masterApi(fetch), pageRegion(url, cookies), params.key));
