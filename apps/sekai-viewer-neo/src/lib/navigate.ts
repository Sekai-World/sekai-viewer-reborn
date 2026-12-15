import { goto } from "$app/navigation";

/**
 * `goto` for navigations the visitor starts (keys, search, links in code). A newer navigation
 * aborts an older one; that is expected, so the abort is not reported as an error.
 */
export const navigate = (href: string, options?: Parameters<typeof goto>[1]): void => {
  // Callers pass this app's own paths; the app has no base path to resolve.
  // eslint-disable-next-line svelte/no-navigation-without-resolve
  goto(href, options).catch((error: unknown) => {
    if (!(error instanceof Error && /navigation aborted/i.test(error.message))) throw error;
  });
};
