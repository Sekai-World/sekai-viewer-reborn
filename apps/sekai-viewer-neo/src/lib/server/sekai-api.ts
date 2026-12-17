// sekai-api (SEKAI_API_BASE_URL): event rankings and site data such as Ko-fi supporters.
import { SEKAI_API_BASE_URL } from "$app/env/private";

/** The API's origin and path without a trailing `/` or `/api`, or null when unset. */
export const sekaiApiBase = (): string | null => {
  let value = (SEKAI_API_BASE_URL ?? "").trim();
  while (value.endsWith("/")) value = value.slice(0, -1);
  if (value.endsWith("/api")) value = value.slice(0, -4);
  return value || null;
};
