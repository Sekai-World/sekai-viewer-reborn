import { SEKAI_MASTER_API_BASE_URL } from "$app/env/private";
import { getRequestEvent } from "$app/server";
import { error } from "@sveltejs/kit";
import {
  createMasterApi,
  isNotFound,
  isRegion,
  MasterApiError,
  type MasterApi,
  type Region
} from "@platform/sekai-domain";
import { SHARED_PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import { UNRELEASED_COOKIE_NAME } from "#lib/prefs/prefs.js";

/** The master API through a load's own `fetch`. */
export const masterApi = (fetch: typeof globalThis.fetch): MasterApi =>
  createMasterApi({ baseUrl: SEKAI_MASTER_API_BASE_URL ?? "", fetch });

/**
 * A list request's `spoiler`: true when the visitor chose to see unreleased content (settings ›
 * Spoilers, `neo_unreleased`); otherwise left out, and the API leaves unreleased items out.
 */
export const listSpoiler = (): true | undefined =>
  getRequestEvent().cookies.get(UNRELEASED_COOKIE_NAME) === "on" || undefined;

/** The region named by the route, or a 404. */
export const routeRegion = (value: string): Region => {
  if (!isRegion(value)) error(404, "Not found");
  return value;
};

/** A positive integer route ID, or a 404. */
export const routeId = (value: string): number => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) error(404, "Not found");
  return id;
};

/**
 * The region of a page without one in its path: `?region=`, then the region cookie shared with
 * the other sites, then JP.
 */
export const pageRegion = (url: URL, cookies: { get: (name: string) => string | undefined }) => {
  const query = url.searchParams.get("region");
  if (isRegion(query)) return query;
  const cookie = cookies.get(SHARED_PREFERRED_REGION_COOKIE_NAME);
  return isRegion(cookie) ? cookie : "jp";
};

/** Rethrows an API failure as the page's error: 404 for a missing entity, 503 otherwise. */
export const apiFailure = (caught: unknown): never => {
  if (isNotFound(caught)) error(404, "Not found");
  if (caught instanceof MasterApiError) error(503, "Data is unavailable right now");
  throw caught;
};

/** Runs `load`, turning API failures into page errors. */
export const withApi = async <T>(load: () => Promise<T>): Promise<T> => {
  try {
    return await load();
  } catch (caught) {
    return apiFailure(caught);
  }
};

/** A result that may fail on its own without failing the page: null on an API error. */
export const optional = async <T>(load: () => Promise<T>): Promise<T | null> => {
  try {
    return await load();
  } catch (caught) {
    if (caught instanceof MasterApiError) return null;
    throw caught;
  }
};
