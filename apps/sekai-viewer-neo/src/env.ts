import { defineEnvVars } from "@sveltejs/kit/env";
import { envUrl } from "@platform/ui-shell/env-url";
import { envCookieDomain } from "@platform/ui-shell/shared-settings";

// Unset values stay "" so image builds need no runtime configuration. Set URLs must be well
// formed so a typo fails at startup.
export const variables = defineEnvVars({
  PUBLIC_SEKAI_I18N_BASE_URL: { public: true, schema: envUrl() },
  // parent domain shared by the sites (e.g. sekai.best); unset keeps settings cookies host-only
  PUBLIC_SHARED_COOKIE_DOMAIN: { public: true, schema: envCookieDomain }
});
