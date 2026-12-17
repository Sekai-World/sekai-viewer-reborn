import { building } from "$app/env";
import { defineEnvVars } from "@sveltejs/kit/env";
import { envUrl } from "@platform/ui-shell/env-url";
import { envCookieDomain } from "@platform/ui-shell/shared-settings";

// Unset values stay "" so image builds need no runtime configuration. Set URLs must be well
// formed so a typo fails at startup. Pages report an unset master API URL per request; asset URLs
// are built in the browser too, so their base is required when the server starts.
export const variables = defineEnvVars({
  SEKAI_MASTER_API_BASE_URL: { schema: envUrl() },
  // sekai-api (ranking borders of events); unset shows the ranking as unavailable
  SEKAI_API_BASE_URL: { schema: envUrl() },
  // Patreon API v2 creator access token and campaign id for the supporters on /support; unset
  // leaves the list out. Server-only: the token can read members' emails.
  PATREON_ACCESS_TOKEN: { schema: (input) => input ?? "" },
  PATREON_CAMPAIGN_ID: { schema: (input) => input ?? "" },
  PUBLIC_REMOTE_ASSET_BASE_URL: {
    public: true,
    schema: (input) => envUrl({ allowPath: true, required: !building })(input)
  },
  PUBLIC_SEKAI_I18N_BASE_URL: { public: true, schema: envUrl() },
  // parent domain shared by the sites (e.g. sekai.best); unset keeps settings cookies host-only
  PUBLIC_SHARED_COOKIE_DOMAIN: { public: true, schema: envCookieDomain },
  // donation links on /support; unset (or not the provider's own https link) hides them
  PUBLIC_PATREON_URL: { public: true, schema: (input) => input ?? "" },
  PUBLIC_KOFI_URL: { public: true, schema: (input) => input ?? "" }
});
